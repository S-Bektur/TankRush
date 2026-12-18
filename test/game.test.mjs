import {enableAllMaps} from './map-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { MAPS,mapIds,TANKS,ULTS,MAX_PLAYERS,RESPAWN,SHIELD,center,cellOf,distance,touches,turnTurret } from '../shared/rules.mjs';
import { Arena, forViewer } from '../server/arena.mjs';
import { createGameServer } from '../server/server.mjs';

for(const [index,map] of MAPS.entries())if(!map.points)test(map.name+' has no sealed spawns or unreachable pickups',t=>{
  enableAllMaps(t);
  const reached=new Set([map.open[0]]);
  for(const i of reached)for(const j of map.exits[i])reached.add(j);
  assert.equal(reached.size,map.open.length);
  for(const point of map.heals)assert.ok(reached.has(cellOf(point.x,point.y)));
  const room=new Arena('TEST0',index);
  for(let n=0;n<8;n++)room.add('p'+n,n%TANKS.length,0);
  for(const p of room.players){
    assert.ok(!touches(map,p.x,p.y,TANKS[p.kind].radius));
    assert.ok(room.players.every(q=>p===q||distance(p,q)>=150));
  }
  for(const [i,tile] of map.cells.entries())if(tile){
    const {x,y}=center(i);
    assert.ok(touches(map,x,y,25));
    assert.equal(touches(map,x,y,5,true),tile!==3);
  }
});

const rad=degrees=>degrees*Math.PI/180;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
test('Each turret reaches 90 degrees at its own rate, independent of tick size',()=>{
  assert.equal(new Set(TANKS.map(t=>t.turretSpeed)).size,TANKS.length);
  for(const [kind,spec] of TANKS.entries()){
    for(const fps of [30,60,120]){
      let a=0;
      for(let frame=1;frame<=fps;frame++){
        a=turnTurret(a,Math.PI/2,kind,1/fps);
        near(a,rad(Math.min(90,spec.turretSpeed*frame/fps)));
      }
    }
  }
});
test('Turrets cross the angle boundary on the short arc and stop at the target',()=>{
  for(const sign of [-1,1]){
    let a=turnTurret(sign*rad(179),-sign*rad(177),1,0.025);
    near(a,-sign*rad(178));
    near(turnTurret(a,-sign*rad(177),1,.025),-sign*rad(177));
  }
});
test('Rapid input cannot snap a barrel. A shot follows the partly turned turret',()=>{
  const room=new Arena('TURN1',0),p=room.add('one',0,0);
  Object.assign(p,{a:0,x:180,y:60});
  for(let i=0;i<50;i++)room.control(p,{x:0,y:0,a:Math.PI/2,fire:true},50);
  room.tick(50,.05);
  near(p.a,rad(12));
  const [shot]=room.bullets;
  near(Math.atan2(shot.vy,shot.vx),p.a);
  room.tick(100,.05);
  near(p.a,rad(24));
});

test('A bot turns at its tank rate and waits for alignment before firing',()=>{
  const room=new Arena('TURN2',0),p=room.add('bot',1,0,true);
  Object.assign(p,{x:180,y:60,a:0,rethink:1000,input:{x:0,y:0,a:rad(30),fire:true}});
  room.tick(50,.05);
  near(p.a,rad(6));
  assert.equal(p.reload,0);
  for(let t=100;t<=250;t+=50)room.tick(t,.05);
  near(p.a,rad(30));
  assert.ok(p.reload>250);
});

test('Volcano fires three independent pellets, with a single shared cooldown',()=>{
  const room=new Arena('VULC1',0);
  const p=room.add('Volcano',4,0);
  Object.assign(p,{a:0,x:200,y:55});
  room.control(p,{x:0,y:0,a:0,fire:true},5);
  room.tick(5,.005);
  assert.equal(p.hp,155);
  assert.equal(p.reload,765);
  assert.equal(room.bullets.length,3);
  const [a,b,c]=room.bullets;
  assert.ok(a.vy<0&&b.vy===0&&c.vy>0);
  assert.equal(-a.vy,c.vy);
  assert.ok(room.bullets.every(v=>v.damage===30&&v.kind===4));
  room.control(p,{x:0,y:0,a:0,fire:true},750);
  room.tick(750,.01);
  assert.equal(room.bullets.length,3);
  room.tick(765,.015);
  assert.equal(room.bullets.length,6);
});
test('Volcano volley deals 90 up close and 30 at a distance on the same line',()=>{
  for(const [range,total] of [[115,90],[310,30]]){
    const room=new Arena('VULC2',0);
    const p=room.add('Volcano',4,0),q=room.add('Target',0,0);
    Object.assign(p,{a:0,x:180,y:66});
    Object.assign(q,{x:p.x+range,y:66,shield:0});
    room.control(p,{x:0,y:0,a:0,fire:true},100);
    for(let t=100;t<760;t+=10)room.tick(t,.01);
    assert.equal(q.hp,TANKS[0].hp-total);
    assert.equal(room.events.filter(e=>e[0]==='hit').length,total/30);
  }
});
test('A fourth bot uses Volcano and it can be chosen during the respawn interval',()=>{
  const room=new Arena('VULC3',2),p=room.add('Start',0,0);
  room.addBots(4,0);
  assert.ok(room.players.some(q=>q.kind===4&&q.bot));
  assert.equal(room.select(p,4,0),false);
  Object.assign(p,{hp:0,deadUntil:5000});
  assert.equal(room.select(p,4,4999),true);
  room.tick(5000,.01);
  assert.equal(p.kind,4);
  assert.equal(p.hp,155);
});

test('Each tank accelerates and coasts to a stop over the configured times',()=>{
  for(const [kind,spec] of TANKS.entries())for(const fps of [30,60,120]){
    const room=new Arena('DRIVE',0),p=room.add('one',kind,0);
    Object.assign(p,{x:100,y:45,body:0});
    const frames=Math.ceil(spec.accelTime*fps);
    for(let i=1;i<=frames;i++){
      room.control(p,{x:1,y:0,a:0},i*1000/fps);
      room.tick(i*1000/fps,1/fps);
      near(p.driveSpeed,spec.speed*Math.min(1,i/fps/spec.accelTime));
    }
    near(p.x,100+spec.speed*(frames/fps-spec.accelTime/2));
    const start=p.x;
    room.control(p,{x:0,y:0,a:0},frames*1000/fps);
    for(let i=1;i<=Math.ceil(spec.brakeTime*fps)+1;i++){
      room.tick((frames+i)*1000/fps,1/fps);
      near(p.driveSpeed,spec.speed*Math.max(0,1-i/fps/spec.brakeTime));
    }
    near(p.x-start,spec.speed*spec.brakeTime/2);
    near(p.y,45);
  }
});
test('Hull turns independently of the gun, including across the angle boundary',()=>{
  for(const [kind,spec] of TANKS.entries()){
    const room=new Arena('TURN3',0),p=room.add('one',kind,0);
    Object.assign(p,{x:100,y:55,body:rad(179),a:0});
    room.control(p,{x:-1,y:-1,a:0},0);
    room.tick(20,.02);
    near(p.body,rad(-181+spec.hullRate*.02));
    near(p.a,0);
    p.hp=0;p.deadUntil=100;
    room.tick(100,.01);
    assert.equal(p.driveSpeed,0);
  }
});
test('Direction reversal brakes before driving back. Wall contact cancels momentum',()=>{
  const room=new Arena('STOP1',0),p=room.add('one',0,0);
  Object.assign(p,{x:240,y:55,body:0,driveSpeed:TANKS[0].speed});
  room.control(p,{x:-1,y:0,a:0},0);
  room.tick(20,.02);
  assert.ok(p.x>240&&p.driveSpeed>0&&p.driveSpeed<TANKS[0].speed);
  near(p.body,rad(3.6));
  Object.assign(p,{x:125,y:200,body:0});
  for(let t=500;t<1800;t+=16){
    room.control(p,{x:1,y:0,a:0},t);
    room.tick(t,.016);
  }
  assert.ok(p.x<=160-TANKS[0].radius&&p.x>130);
  assert.equal(p.driveSpeed,0);
});
test('Diagonal movement is normalized and stale input brakes to a stop',()=>{
  const room=new Arena('TEST1',0),p=room.add('one',0,0);
  Object.assign(p,{x:45,y:45,body:Math.PI/4});
  room.control(p,{x:500,y:500,a:0},0);
  for(let i=1;i<=42;i++)room.tick(i*10,.01);
  near(distance(p,{x:45,y:45}),TANKS[0].speed*.42**2/(2*TANKS[0].accelTime));
  const oldX=p.x;
  for(let i=43;i<=82;i++)room.tick(i*10,.01);
  assert.ok(p.x>oldX);
  assert.equal(p.driveSpeed,0);
  const stopped=p.x;
  room.tick(830,.01);
  assert.equal(p.x,stopped);
});

test('Only dead players can choose a new tank, and only for exactly five seconds',()=>{
  const room=new Arena('TEST2',0),p=room.add('one',1,0),q=room.add('two',0,0);
  Object.assign(p,{a:0,x:100,y:60});
  Object.assign(q,{x:210,y:60,hp:15});
  assert.equal(room.select(q,3,1),false);
  room.control(p,{x:0,y:0,a:0,fire:true},50);
  for(let t=50;t<350;t+=10)room.tick(t,.01);
  assert.equal(q.hp,15,'spawn protection');
  room.control(p,{x:0,y:0,a:0,fire:true},2100);
  let death;
  for(let t=2100;t<2500;t+=10){
    room.tick(t,.01);
    if(!q.hp){death=t;break}
  }
  assert.ok(death);
  assert.equal(RESPAWN,5000);
  assert.equal(q.deadUntil,death+5000);
  assert.equal(room.select(q,-1,death+500),false);
  assert.equal(room.select(q,1,death+500),true);
  assert.equal(room.select(q,3,death+4999),true);
  room.tick(death+4999,.016);
  assert.equal(q.hp,0);
  assert.equal(room.select(q,2,death+5000),false);
  room.tick(death+5000,.001);
  assert.equal(q.kind,3);
  assert.equal(q.hp,TANKS[3].hp);
  assert.equal(q.shield,death+5000+SHIELD);
  assert.equal(q.deaths,1);
  assert.equal(p.kills,1);
  assert.equal(room.select(q,0,death+5050),false);
});

test('Pickups have a cooldown, bots yield their places to human players',()=>{
  const room=new Arena('TEST3',1,false,{cap:MAX_PLAYERS});
  const p=room.add('one',1,0);
  Object.assign(p,room.map.heals[0],{hp:30});
  room.tick(100,.016);
  assert.equal(p.hp,75);
  room.tick(1000,.016);
  assert.equal(p.hp,75);
  room.tick(12600,.016);
  assert.equal(p.hp,120);
  room.addBots(5,12700);
  for(let i=1;i<MAX_PLAYERS;i++)assert.ok(room.add('user'+i,0,12700));
  assert.equal(room.humans,MAX_PLAYERS);
  assert.equal(room.players.length,MAX_PLAYERS);
  assert.equal(room.add('nine',0,12700),null);
});

async function client(url){
  const socket=new WebSocket(url);
  const queue=[];
  const waiters=new Set();
  socket.onmessage=ev=>{
    const m=JSON.parse(ev.data);
    for(const f of waiters)if(f(m))return;
    queue.push(m);
    if(queue.length>240)queue.shift();
  };
  await once(socket,'open');
  return {
    send:m=>socket.send(JSON.stringify(m)),close:()=>socket.close(),
    next:(type,pred=()=>true,timeout=2200)=>new Promise((resolve,reject)=>{
      const match=m=>m.type===type&&pred(m);
      const idx=queue.findIndex(match);
      if(idx>=0){resolve(queue.splice(idx,1)[0]);return}
      const listener=m=>{
        if(!match(m))return false;
        waiters.delete(listener);clearTimeout(timer);resolve(m);return true;
      };
      const timer=setTimeout(()=>{waiters.delete(listener);reject(new Error('Missing '+type))},timeout);
      waiters.add(listener);
    })
  };
}

async function gameFor(t){
  const game=createGameServer();
  t.after(()=>game.stop());
  game.server.listen(0,'127.0.0.1');
  await once(game.server,'listening');
  const origin='127.0.0.1:'+game.server.address().port;
  return {...game,http:'http://'+origin,ws:'ws://'+origin+'/ws'};
}

test('HTTP serves client and shared assets, never server code',async t=>{
  const {http}=await gameFor(t);
  for(const path of ['/','/art/canyon.webp','/main.mjs','/shared/rules.mjs','/health']){
    const r=await fetch(http+path);
    assert.equal(r.status,200);
    assert.ok((await r.arrayBuffer()).byteLength>20);
  }
  for(const path of ['/server/server.mjs','/server/arena.mjs','/package.json','/test/game.test.mjs']){
    const r=await fetch(http+path);
    assert.equal(r.status,404);
  }
});

test('Public and private rooms are isolated. The last disconnect removes an arena',async t=>{
  const {rooms,ws}=await gameFor(t);
  const a=await client(ws),b=await client(ws),c=await client(ws);
  a.send({type:'create',map:0,kind:0,bots:3,name:'Один',private:true});
  const first=await a.next('joined');
  b.send({type:'create',map:2,kind:0,bots:0,name:'Два'});
  const second=await b.next('joined');
  assert.notEqual(first.code,second.code);
  c.send({type:'list'});
  const lobby=await c.next('list');
  assert.deepEqual(lobby.rooms.map(r=>r.code),[second.code]);
  c.send({type:'join',code:'XXXXX!',name:'Три',kind:1});
  await c.next('error');
  c.send({type:'join',code:first.code.toLowerCase(),name:'Три',kind:1});
  const joined=await c.next('joined');
  assert.equal(joined.map,0);
  assert.equal((await c.next('state')).players.length,5);
  assert.equal((await b.next('state')).players.length,1);
  a.close();
  await c.next('state',s=>s.players.length===4);
  c.send({type:'leave'});
  await c.next('left');
  assert.ok(!rooms.has(first.code));
  assert.ok(rooms.has(second.code));
  b.close();c.close();
});

test('Two WebSocket clients see the same three projectiles from tank number five',async t=>{
  const {ws,rooms}=await gameFor(t);
  const a=await client(ws),b=await client(ws);
  a.send({type:'create',name:'Orange',kind:4,bots:0,map:0});
  const {code,id}=await a.next('joined');
  b.send({type:'join',name:'Blue',code,kind:0});
  await b.next('joined');
  const [p,q]=rooms.get(code).players;
  Object.assign(p,{a:0,x:140,y:70});
  Object.assign(q,{x:750,y:70});
  a.send({type:'input',x:0,y:0,a:0,fire:true});
  const volley=s=>s.bullets.length===3;
  const shot=await a.next('state',volley);
  const synced=await b.next('state',volley);
  assert.equal(shot.players.find(tank=>tank.id===id).kind,4);
  assert.deepEqual(shot.bullets,synced.bullets);
  assert.ok(shot.bullets.every(b=>b[3]===4));
  a.close();b.close();
});

test('Two actual WebSockets see the same hit, death, live countdown and new vehicle',{timeout:12000},async t=>{
  const {ws,rooms}=await gameFor(t);
  const a=await client(ws),b=await client(ws);
  a.send({type:'create',map:0,name:'A',kind:3,bots:0});
  const {code,id}=await a.next('joined');
  b.send({type:'join',code,name:'B',kind:2});
  const {id:other}=await b.next('joined');
  // Fixed initial positions avoid a random wall between the two players.
  const [p,q]=rooms.get(code).players;
  Object.assign(p,{a:0,body:0,x:110,y:50,shield:0});
  Object.assign(q,{x:310,y:50,shield:0,hp:58});
  const target=s=>s.players.find(p=>p.id===other);
  a.send({type:'input',x:1,y:0,a:0,fire:true});
  const death=await b.next('state',s=>target(s)?.hp===0);
  const killed=await a.next('state',s=>s.players.find(p=>p.id===id).kills===1);
  assert.equal(death.t,killed.t);
  assert.ok(killed.players.find(p=>p.id===id).x>110);
  assert.ok(target(death).wait>=4900&&target(death).wait<=5000);
  b.send({type:'select',kind:1});
  await b.next('state',s=>target(s)?.next===1);
  const alive=await b.next('state',s=>target(s)?.hp===205,6400);
  const elapsed=alive.t-death.t;
  assert.ok(elapsed>=4900&&elapsed<=5150,'actual observed wait '+elapsed);
  assert.equal(target(alive).kind,1);
  assert.equal(target(alive).wait,0);
  const sync=await a.next('state',s=>target(s)?.kind===1);
  assert.equal(alive.t,sync.t);
  t.diagnostic('Observed respawn interval '+elapsed+' ms');
  a.close();b.close();
});

test('Server-only mode works without serving the website and accepts a separate client origin',async t=>{
  const oldMode=process.env.SERVE_CLIENT, oldOrigins=process.env.ALLOWED_ORIGINS;
  process.env.SERVE_CLIENT='0';
  process.env.ALLOWED_ORIGINS='https://game.example';
  t.after(()=>{
    if(oldMode===undefined)delete process.env.SERVE_CLIENT;else process.env.SERVE_CLIENT=oldMode;
    if(oldOrigins===undefined)delete process.env.ALLOWED_ORIGINS;else process.env.ALLOWED_ORIGINS=oldOrigins;
  });
  const {http,ws}=await gameFor(t);
  assert.equal((await fetch(http+'/')).status,404);
  assert.equal((await fetch(http+'/health')).status,200);
  const s=new WebSocket(ws,{headers:{origin:'https://game.example'}});
  await once(s,'open');
  const response=once(s,'message');
  s.send(JSON.stringify({type:'create',kind:1,name:'Guest',map:1,bots:0}));
  assert.equal(JSON.parse((await response)[0].data).type,'joined');
  s.close();
});

import { Tracks } from '../client/tracks.mjs';

test('Track pairs follow distance and hull size on every map, then fade and expire',t=>{
  class Path {
    points=[];
    rect(...args){this.points.push(args)}
    moveTo(...args){this.points.push(args)}
    lineTo(...args){this.points.push(args)}
    closePath(){}
  }
  const original=globalThis.Path2D;
  globalThis.Path2D=Path;
  t.after(()=>{if(original)globalThis.Path2D=original;else delete globalThis.Path2D});
  for(const map of MAPS)for(const [kind,spec] of TANKS.entries()){
    const tracks=new Tracks(map),q={x:0,y:0,kind,tread:0};
    const scale=spec.radius/25;
    assert.equal(tracks.ground.points.length,map.open.length);
    tracks.move(q,0,0,0);
    assert.equal(tracks.batches.length,0);
    for(let i=1;i<=4;i++){
      q.x=i*6;
      tracks.move(q,q.x-6,0,100);
    }
    const marks=tracks.batches[0].links.points;
    assert.equal(marks.length,8*Math.floor(24/(6.62*scale)));
    near(marks[4][1]-marks[0][1],40*scale);
    q.y=24;
    tracks.move(q,24,0,300);
    const turn=tracks.batches[1].links.points;
    near(turn[0][0]-turn[4][0],40*scale);
    q.x=350;
    tracks.move(q,24,24,500);
    assert.equal(tracks.batches.length,2);
    const ctx={save(){},restore(){},clip(p){assert.equal(p,tracks.ground)},fill(){}};
    tracks.draw(ctx,400);
    const first=ctx.globalAlpha;
    tracks.draw(ctx,4100);
    assert.ok(ctx.globalAlpha<first);
    tracks.draw(ctx,6300);
    assert.equal(tracks.batches.length,0);
  }
});

test('Hornet fires three aimed rounds per tap and enforces the burst cooldown',()=>{
  const room=new Arena('HORNT',0),p=room.add('Hornet',5,0);
  Object.assign(p,{x:130,y:40,a:0});
  const input=(a,fire,t)=>room.control(p,{x:0,y:0,a,fire},t);
  input(0,true,0);
  room.tick(0,.01);
  input(.18,false,1);
  for(let t=10;t<=230;t+=10){
    if(t===130)input(0,false,t);
    room.tick(t,.01);
    assert.equal(room.bullets.length,1+Math.floor(t/110));
  }
  assert.deepEqual(room.bullets.map(b=>b.damage),[14,14,14]);
  const [a,b,c]=room.bullets;
  near(a.vy,0);near(Math.atan2(b.vy,b.vx),.18);near(c.vy,0);
  assert.equal(p.reload,840);
  input(0,true,830);room.tick(830,.01);
  assert.equal(room.events.filter(e=>e[0]==='fire').length,3);
  room.tick(840,.01);
  assert.equal(room.events.filter(e=>e[0]==='fire').length,4);
  Object.assign(p,{hp:0,deadUntil:5840});
  room.tick(5840,.01);
  assert.equal(p.remaining,0);
  room.tick(5850,.01);
  assert.equal(room.events.filter(e=>e[0]==='fire').length,4);
});

test('Fifth bot and respawn selection can use Hornet',()=>{
  const room=new Arena('HORNB',0),p=room.add('one',0,0);
  room.addBots(5,0);
  assert.ok(room.players.some(q=>q.bot&&q.kind===5));
  Object.assign(p,{hp:0,deadUntil:5000});
  assert.ok(room.select(p,5,4500));
  room.tick(5000,.01);
  assert.equal(p.kind,5);assert.equal(p.hp,115);
});

test('Two clients see the same Hornet burst from a single tap',async t=>{
  const {ws,rooms}=await gameFor(t);
  const a=await client(ws),b=await client(ws);
  a.send({type:'create',name:'Yellow',kind:5,bots:0,map:0});
  const {code}=await a.next('joined');
  b.send({type:'join',name:'Blue',code,kind:0});
  await b.next('joined');
  const [p,q]=rooms.get(code).players;
  Object.assign(p,{x:120,y:45,a:0});
  Object.assign(q,{x:850,y:45});
  for(const fire of [true,false])a.send({type:'input',x:0,y:0,a:0,fire});
  const triple=s=>s.bullets.length===3;
  const s=await a.next('state',triple),other=await b.next('state',triple);
  assert.deepEqual(s.bullets,other.bullets);
  assert.ok(s.bullets.every(v=>v[3]===5));
  assert.ok(s.bullets[0][1]>s.bullets[1][1]&&s.bullets[1][1]>s.bullets[2][1]);
  a.close();b.close();
});

function duel(kind){
  const room=new Arena('ULT',0),p=room.add('A',kind,0),q=room.add('B',1,0);
  for(const [t,x] of [[p,100],[q,600]])Object.assign(t,{x,y:40,a:0,body:0,shield:0});
  const use=(energy=100,input={})=>{
    p.energy=energy;
    room.control(p,{x:0,y:0,a:0,ult:true,...input},100);
    room.tick(100,.01);
  };
  return {room,p,q,use};
}
test('charge is server-owned, halved on death and retained on tank change',()=>{
  const {room,p,q,use}=duel(0);
  assert.equal(p.energy,0);
  use(20,{energy:100});
  assert.equal(p.activeUntil,0);
  assert.equal(p.energy,20.005);
  p.hp=10;p.energy=59;
  room.hurt(p,q,90,200);
  assert.equal(q.energy,17.005);assert.equal(p.energy,30);
  room.select(p,5,201);room.tick(5200,.01);
  assert.equal(p.kind,5);assert.equal(p.energy,30);
});
test('storm doubles fire and increases turret speed for fifteen seconds',()=>{
  const {room,p,use}=duel(0);
  use(100,{a:1,fire:true});
  assert.equal(p.energy,0);
  assert.equal(p.reload,362.5);
  assert.ok(Math.abs(p.a-Math.PI*.02)<1e-6);
  assert.equal(room.snapshot(15100).players[0].active,0);
});
test('fortress restores health and limits damage until expiration',()=>{
  const {room,p,q,use}=duel(1);
  const u=ULTS[1],healed=Math.min(p.maxHp,140+u.heal);
  p.hp=140;use();assert.equal(p.hp,healed);
  const expected=healed-Math.round(50*(100-u.resist)/100);
  room.hurt(p,q,50,101);assert.equal(p.hp,expected);
  room.hurt(p,q,50,100+u.ms);assert.equal(p.hp,expected-50);
});
test('turbo rams each opponent once',()=>{
  const {room,p,q,use}=duel(2);
  q.x=151;use(100,{x:1});room.tick(120,.02);
  assert.equal(q.hp,170);
  assert.equal(p.rammed.size,1);
});
test('cloak hides coordinates and events from opponents until ambush',()=>{
  const {room,p,q,use}=duel(3);
  use();const state=room.snapshot(100);
  assert.equal(forViewer(state,q.id).players[0].x,undefined);
  assert.equal(forViewer(state,q.id).events.length,0);
  assert.equal(forViewer(state,p.id).players[0].x,100);
  room.fire(p,200);assert.equal(room.bullets[0].damage,116);
  assert.equal(forViewer(room.snapshot(200),q.id).players[0].x,100);
  room.fire(p,1400);assert.equal(room.bullets[1].damage,58);
});
test('volcano launches 12 fireballs, overlapping zones burn for 40 total',()=>{
  const {room,p,q,use}=duel(4);
  use();assert.equal(room.bullets.length,12);
  for(const b of room.bullets)Object.assign(b,{x:q.x,y:q.y,until:150});
  room.tick(150,.01);assert.equal(room.zones.length,12);
  for(let i=1;i<=8;i++)room.tick(150+500*i,.01);
  assert.equal(q.hp,165);assert.equal(p.hp,155);assert.equal(room.zones.length,0);
});
test('hornet keeps charge without a target, then launches six guided missiles',()=>{
  const {room,p,q,use}=duel(5);
  q.shield=0;room.remove(q);use();assert.equal(p.energy,100);
  const t=room.add('target',0,100);Object.assign(t,{x:720,y:40});
  use();assert.equal(room.bullets.length,1);
  for(let i=1;i<=5;i++)room.tick(100+i*150,.01);
  assert.equal(room.bullets.length,6);
  assert.ok(room.bullets.every(b=>b.damage===18&&b.target===t.id));
  assert.equal(p.rockets,0);
});

test('Glacier slow, freeze, thaw and spawn immunity',()=>{
  const {room,p,q,use}=duel(6);
  q.x=190;room.fire(p,1);room.tick(90,.10);
  assert.equal(q.hp,174);assert.equal(q.slow,2090);
  use();assert.equal(q.frozen,3100);
  room.control(q,{x:1,y:0,a:0,fire:true},300);room.tick(300,.02);
  assert.equal(q.x,190);assert.equal(q.reload,0);
  room.control(q,{x:1,y:0,a:0,fire:true},3101);room.tick(3101,.02);
  assert.ok(q.x>190&&q.reload>3101);
  room.spawn(q,4000);assert.equal(q.slow,0);assert.equal(q.frozen,0);
  q.x=190;q.y=40;p.energy=100;room.activate(p,4100);assert.equal(q.frozen,0);
});
test('Zeus chains to three, then storm selects nearest',()=>{
  const {room,p,q,use}=duel(7);q.x=210;
  for(const x of [320,430,540])Object.assign(room.add('extra',0,0),{x,y:40,shield:0});
  room.fire(p,1);assert.equal(room.events.filter(e=>e[0]==='arc').length,3);
  assert.equal(room.players[4].hp,135);use();assert.equal(q.hp,162);
  room.tick(1100,.01);assert.equal(q.hp,145);
});
test('Reaper drains actual damage with and without ultimate',()=>{
  const {room,p,q,use}=duel(8);q.x=180;p.hp=50;
  room.fire(p,0);room.tick(75,.075);assert.equal(p.hp,56);assert.equal(q.hp,181);
  use();room.fire(p,101);room.tick(180,.079);assert.equal(q.hp,147);assert.equal(p.hp,82);
});
test('Sapper splash hits multiple players, mines arm and expire',()=>{
  const {room,p,q,use}=duel(9);
  Object.assign(p,{x:900,y:600});Object.assign(q,{x:1000,y:600});
  const t=room.add('third',0,0);Object.assign(t,{x:1020,y:640,shield:0});
  room.fire(p,0);room.tick(99,.18);assert.equal(q.hp,159);assert.equal(t.hp,89);
  use();assert.equal(room.fields.length,12);
  const m=room.fields[0];q.x=m.x;q.y=m.y;
  room.tick(700,.01);assert.equal(q.hp,159);
  room.tick(810,.01);assert.equal(q.hp,114);
  room.tick(25200,.01);assert.equal(room.fields.length,0);
});
test('Mirror bounces twice and transfers projectile ownership',()=>{
  const {room,p,q,use}=duel(10);p.a=-Math.PI/2;room.fire(p,0);
  const b=room.bullets[0];room.advance(b,80,.08);assert.ok(b.vy>0);assert.equal(b.bounces,1);
  b.vy=-650;b.y=8;room.advance(b,100,.01);assert.equal(b.bounces,0);
  b.vy=-650;b.y=8;assert.equal(room.advance(b,110,.01),false);
  room.bullets=[];q.x=200;q.a=Math.PI;use();room.fire(q,101);room.tick(180,.079);
  assert.ok(room.bullets.every(s=>s.owner===p&&s.vx>0));
  room.tick(240,.06);assert.equal(q.hp,125);assert.equal(p.hp,165);
});
test('Chimera poison ticks four times and gas does not stack',()=>{
  const {room,p,q,use}=duel(11);q.x=180;
  room.fire(p,1);room.tick(100,.1);
  for(let i=1;i<=4;i++)room.tick(100+i*1000,.01);
  assert.equal(q.hp,166);assert.equal(q.venom,null);
  q.x=157;p.energy=100;room.activate(p,5000);room.tick(5000,.01);room.tick(5250,.01);
  assert.equal(q.hp,158);assert.equal(p.hp,145);
});
test('Goliath fires past obstacles, clamps range and drops fifteen shells',()=>{
  const {room,p,q}=duel(12);p.y=q.y=200;q.x=470;
  room.control(p,{a:0,x:0,y:0,range:370,fire:true},10);room.tick(10,.01);
  assert.equal(room.fields[0].x,470);assert.equal(room.bullets.length,0);
  room.tick(809,.01);assert.equal(q.hp,205);room.tick(810,.01);assert.equal(q.hp,130);
  p.energy=100;room.control(p,{x:0,y:0,a:0,range:99999,ult:true},900);room.tick(900,.01);
  assert.equal(room.fields.length,15);assert.equal(room.fields[0].x,900);
  room.remove(p);assert.equal(room.fields.length,0);
});

function match(mode,settings={},map=0){
  const r=new Arena('TR20',map,false,{mode,...settings});
  const a=r.add('A',0,0),b=r.add('B',2,0);
  r.tick(5,.005);
  for(const q of r.players)q.shield=0;
  return {r,a,b,m:r.match};
}
test('Team score, no friendly fire, configurable respawn and victory',()=>{
  const {r,a,b,m}=match('team',{respawn:3});
  const c=r.add('C',0,0);c.shield=0;
  assert.equal(a.team,c.team);assert.notEqual(a.team,b.team);
  r.hurt(c,a,100,10);assert.equal(c.hp,135);
  m.score[0]=29;r.hurt(b,a,999,10);
  assert.equal(m.result.winner,'Синие');assert.equal(b.deadUntil,3010);
  assert.equal(m.result.rows[0][3],95);
});
test('Flag pickup, drop, recovery and third capture',()=>{
  const {r,a,b,m}=match('flag');
  Object.assign(a,m.homes[1]);Object.assign(b,{x:750,y:650});
  m.after(20,.01);assert.equal(m.flags[1].carrier,a.id);
  r.hurt(a,b,200,25);assert.ok(m.flags[1].drop);
  Object.assign(b,m.homes[1]);m.after(35,.01);assert.equal(m.flags[1].drop,0);
  r.spawn(a,50);Object.assign(a,m.homes[1]);m.after(55,.01);
  m.score[0]=2;Object.assign(a,m.homes[0]);m.after(60,.01);
  assert.equal(m.result.winner,'Синие');
});
test('Contested hill pauses, moves at 45 s and scores to 150',()=>{
  const {a,b,m}=match('hill');Object.assign(a,m.zone);Object.assign(b,m.zone);
  m.after(300,1);assert.equal(a.points,0);
  const x=m.zone.x;m.before(45006);assert.notEqual(m.zone.x,x);
  Object.assign(a,m.zone);a.points=149;m.after(45007,1);assert.equal(m.result.winner,'A');
});
test('Royale shrinks, upgrades and gives just one life',()=>{
  const {r,a,b,m}=match('royale');m.before(30006);const initial=m.zone.r;
  m.before(50005);assert.ok(m.zone.r<initial);
  m.up(a,'armor');assert.equal(a.maxHp,160);
  r.hurt(b,a,200,50006);m.after(50007,.01);
  assert.ok(b.out);assert.equal(m.result.winner,'A');assert.equal(r.select(b,1,50008),false);
});
test('HQ fires and can be destroyed by opposing projectiles',()=>{
  const {r,a,m}=match('siege');const h=m.bases[1];
  Object.assign(a,{x:h.x-140,y:h.y});m.after(50,.01);
  assert.ok(r.bullets.some(b=>b.owner===h));
  m.contact({x:h.x,y:h.y,owner:a,damage:3000},80);m.after(81,.01);
  assert.equal(m.result.winner,'Синие');
});
test('Duel resets both after a round and finishes at five wins',()=>{
  const {r,a,b,m}=match('duel');
  assert.ok(r.map.small);r.hurt(b,a,150,20);
  assert.equal(a.hp,0);assert.equal(a.points,1);assert.ok(r.select(a,6,200));
  r.tick(5030,.01);assert.equal(a.kind,6);
  a.points=4;r.hurt(b,a,300,8000);assert.equal(m.result.winner,'A');
});
test('Survival upgrades, wave bosses and final victory',()=>{
  const {r,a,m}=match('survival');
  for(let wave=1;wave<=10;wave++){
    assert.equal(m.wave,wave);
    assert.equal(r.players.some(q=>q.boss),wave%5===0);
    for(const q of r.players)if(q.bot){q.hp=0;q.out=true}
    m.after(10000*wave,.01);
    if(wave===1){
      m.action(a,{type:'upgrade',stat:'speed'},10001);
      m.action(a,{type:'upgrade',stat:'power'},10002);
      assert.equal(a.boost.speed,1);assert.equal(a.boost.power,0);
    }
    if(wave<10)m.before(m.nextWave);
  }
  assert.equal(m.result.winner,'Все волны пройдены');
});
test('Chaos doubles fire rate and accelerates energy gain',()=>{
  const {r,a}=match('chaos');
  const e=a.energy;r.tick(100,.02);near(a.energy-e,.05*ULTS[a.kind].charge);
  r.fire(a,101);near(a.reload-101,TANKS[a.kind].reload/2);
  assert.equal(r.select(a,7,105),false);
});
test('Arms race advances exactly once per weapon and completes with the last tank',()=>{
  const {r,a,b,m}=match('race');assert.equal(b.kind,0);
  for(let i=0;i<TANKS.length;i++){
    assert.equal(a.kind,i);r.spawn(b,0);b.shield=0;r.hurt(b,a,1000,4000+i);
  }
  assert.equal(m.result.winner,'A');assert.equal(a.points,TANKS.length);
});
test('Timeout, single vote per human, next arena resets scores',()=>{
  const {r,a,b,m}=match('solo',{minutes:3,ults:false,heals:false});
  a.energy=100;r.activate(a,4);assert.equal(a.activeUntil,0);
  assert.ok(!r.snapshot(4).heals.some(Boolean));
  a.kills=3;r.tick(180006,.01);assert.equal(m.result.winner,'A');
  const id=m.result.maps[1];
  for(const p of [a,a,b])m.action(p,{type:'vote',map:id},180007);
  assert.equal(m.tally()[1],2);
  r.tick(195007,.01);assert.equal(r.mapId,id);assert.equal(r.match.round,2);
  assert.equal(a.kills,0);assert.equal(a.energy,0);
});
test('Bridge damage is private to one room, restores after 12 seconds',()=>{
  const {r,a,m}=match('solo',{},5);const bridge=m.stage.bridges[0];
  Object.assign(a,{x:40,y:40});const i=cellOf(bridge.x,bridge.y);
  for(let n=0;n<4;n++)m.contact({...bridge,owner:a,kind:0},50);
  assert.equal(r.map.cells[i],3);assert.equal(MAPS[5].cells[i],0);
  m.before(12051);assert.equal(r.map.cells[i],0);
});
test('Lava, barrels and night visibility respect server positions',()=>{
  const {a,m}=match('solo',{},3);Object.assign(a,m.stage.lava[0]);m.after(505,.01);
  assert.equal(a.hp,127);
  const factory=match('solo',{},6);const v=factory.m.stage.barrels[0];
  Object.assign(factory.b,v);factory.m.contact({...v,owner:factory.a,kind:0},70);
  assert.equal(factory.b.hp,30);
  const night=match('solo',{},7);Object.assign(night.a,{x:70,y:80});Object.assign(night.b,{x:1200,y:80});
  assert.equal(forViewer(night.r.snapshot(100),night.a.id).players[1].x,undefined);
});
test('Password rooms check credentials and never send password to clients',async t=>{
  const {ws}=await gameFor(t),a=await client(ws),b=await client(ws);
  a.send({type:'create',mode:'team',map:8,cap:4,bots:3,name:'A',kind:4,password:'lock-test'});
  const {code}=await a.next('joined');
  b.send({type:'join',code,kind:4,name:'B',password:'bad'});
  assert.match((await b.next('error')).message,/пароль/);
  b.send({type:'join',code,kind:4,name:'B',password:'lock-test'});
  await b.next('joined');const s=await b.next('state');
  assert.equal(s.players.length,4);assert.equal(s.match.mode,'team');
  assert.ok(!JSON.stringify(s).includes('lock-test'));a.close();b.close();
});

test('Twenty WebSocket players replace nineteen bots and receive the same arena',async t=>{
  const {ws}=await gameFor(t);
  const all=await Promise.all(Array.from({length:21},()=>client(ws)));
  t.after(()=>all.forEach(c=>c.close()));
  const [host,...guests]=all;
  const map=mapIds.filter(i=>!MAPS[i].atlasMode).at(-1);
  host.send({type:'create',name:'Host',kind:2,mode:'solo',cap:20,bots:19,map});
  const {code}=await host.next('joined');
  for(const [i,c] of guests.entries()){
    c.send({type:'join',name:'Guest'+i,kind:i%TANKS.length,code});
    if(i<19)await c.next('joined');else await c.next('error');
  }
  const snapshots=await Promise.all(all.slice(0,20).map(c=>c.next('state',s=>s.players.length===20&&s.players.every(q=>!q.bot))));
  assert.ok(snapshots.every(s=>s.match.map===map&&s.match.opt.cap===20&&s.match.round===1));
});

test('Vortex fires two parallel rounds and Cyclone diverts incoming missiles for six seconds',()=>{
  const r=new Arena('TWIST',0),a=r.add('A',13,0),b=r.add('B',5,0);
  Object.assign(a,{x:400,y:40,a:0,energy:100});
  Object.assign(b,{x:640,y:40});
  r.fire(a,100);
  assert.deepEqual(r.bullets.map(q=>[q.y,q.damage,q.vx]),[[33,16,760],[47,16,760]]);
  r.activate(a,200);
  assert.equal(a.energy,0);assert.equal(a.activeUntil,6200);
  const rocket=()=>({x:520,y:40,vx:-420,vy:0,owner:b,kind:5,special:true,target:a.id,until:9999});
  const q=rocket();
  assert.ok(r.advance(q,201,.025));
  assert.equal(q.target,null);assert.equal(q.owner,b);assert.ok(Math.abs(q.vy)>419);
  const after=rocket();r.advance(after,6200,.025);assert.ok(after.vx< -419);
});
test('Cyclone lets allied rounds pass and cannot reach through walls',()=>{
  const r=new Arena('WIND',0),a=r.add('A',13,0),b=r.add('B',0,0);
  Object.assign(a,{x:400,y:40,team:1,activeUntil:5000});
  Object.assign(b,{x:640,y:40,team:1});
  const shot={x:520,y:40,vx:-655,vy:0,owner:b,kind:0,until:5000};
  r.advance(shot,100,.02);assert.equal(shot.vx,-655);
  b.team=2;
  r.map={...r.map,cells:r.map.cells.slice()};r.map.cells[cellOf(440,40)]=1;
  a.x=390;shot.x=503;
  r.advance(shot,200,.01);assert.equal(shot.vx,-655);
});
