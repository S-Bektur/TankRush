import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {Arena,forViewer} from '../server/arena.mjs';
import {createGameServer} from '../server/server.mjs';
import {initialSettings,TANKS,MAPS,center} from '../shared/rules.mjs';
import {applySettings} from '../shared/modes.mjs';

test('Hunt spawns exactly one boss and awards all teammates',()=>{
  const r=new Arena('BOSS1',0,false,{mode:'survival',hunt:true});
  const a=r.add('A',0,0),b=r.add('B',1,0);
  r.tick(1,.01);
  const boss=r.players.find(q=>q.bot);
  assert.equal(r.players.length,3);
  assert.ok(boss.boss&&boss.hp>TANKS[boss.kind].hp*3);
  r.hurt(boss,a,10000,5000);
  r.match.after(5000,.01);
  assert.deepEqual(r.match.result.winners,[a.id,b.id]);
  assert.deepEqual(r.match.result.ranked,[]);
  assert.equal(a.byTank[0][0],1);
});
test('Commander armor and reload are authoritative and bounded',()=>{
  const r=new Arena('COM01',0);
  const a=r.add('A',0,0,false,{commander:1,skin:9});
  const b=r.add('B',0,0,false,{commander:2});
  assert.equal(a.maxHp,TANKS[0].hp+10);assert.equal(a.skin,0);
  r.fire(b,500);assert.equal(b.reload,500+TANKS[0].reload*.95);
});
test('Destruction updates navigation without changing other rooms',()=>{
  const r=new Arena('CRATE',0,false,{destructible:true});
  const i=r.map.cells.indexOf(2),p=center(i);
  assert.ok(i>=0);
  for(let j=0;j<3;j++)r.match.hitCover(p.x,p.y,1,0);
  assert.equal(MAPS[0].cells[i],2);assert.equal(r.map.cells[i],0);
  assert.deepEqual(r.snapshot(1).match.broken,[i]);assert.ok(r.map.open.includes(i));
});
test('Fog hides distant enemies and meteors strike after warning',()=>{
  const r=new Arena('FOGGY',0,false,{modifier:'fog'});
  const a=r.add('A',0,0),b=r.add('B',1,0);
  r.tick(10,.01);Object.assign(a,{x:40,y:40});Object.assign(b,{x:1200,y:40});
  assert.ok(forViewer(r.snapshot(10),a.id).players[1].hidden);
  const s=new Arena('STORM',0,false,{modifier:'meteor'});
  const c=s.add('C',0,0);s.tick(5000,.01);assert.ok(s.match.meteor);
  s.tick(6799,.01);assert.equal(c.hp,c.maxHp);
  s.tick(6800,.01);assert.equal(c.hp,c.maxHp-55);assert.equal(s.match.meteor,null);
});
async function server(t){
  const game=createGameServer();
  t.after(()=>game.stop());
  game.server.listen(0,'127.0.0.1');await once(game.server,'listening');
  const address='127.0.0.1:'+game.server.address().port;
  const connect=async()=>{
    const ws=new WebSocket('ws://'+address+'/ws');
    await once(ws,'open');
    return {ws,ask(packet,type){
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('no '+type)),1500);
        ws.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.type===type){clearTimeout(timer);resolve(msg)}};
        ws.send(JSON.stringify(packet));
      });
    }};
  };
  return {game,connect,post:(token,action,data={})=>fetch('http://'+address+'/admin/api',{method:'POST',headers:{authorization:'Bearer '+token},body:JSON.stringify({action,...data})})};
}
test('Quick play fills public rooms and replaces bots, excludes private matches',async t=>{
  const {connect,game}=await server(t);
  const a=await connect(),b=await connect(),c=await connect();
  const spec={type:'quick',name:'Игрок',kind:0};
  const locked=await a.ask({...spec,type:'create',private:true,map:0,bots:0},'joined');
  const first=await b.ask(spec,'joined'),second=await c.ask(spec,'joined');
  assert.notEqual(first.code,locked.code);assert.equal(first.code,second.code);
  const room=game.rooms.get(first.code);
  assert.equal(room.humans,2);assert.equal(room.players.length,8);assert.equal(room.opt.minutes,3);
});
test('Admin API disabled without a key',async t=>{
  const old=process.env.ADMIN_TOKEN;delete process.env.ADMIN_TOKEN;
  t.after(()=>{if(old)process.env.ADMIN_TOKEN=old});
  const {post}=await server(t);
  assert.equal((await post('','state')).status,404);
});
test('Authenticated admin applies validated updates and device bans',async t=>{
  const key=randomUUID(),old=process.env.ADMIN_TOKEN;
  process.env.ADMIN_TOKEN=key;
  t.after(()=>{applySettings(initialSettings);if(old)process.env.ADMIN_TOKEN=old;else delete process.env.ADMIN_TOKEN});
  const {connect,post,game}=await server(t);
  assert.equal((await post('wrong','state')).status,401);
  const config=structuredClone(initialSettings);
  config.Танки.Шторм.Броня+=5;
  assert.equal((await post(key,'balance',{revision:0,config:{}})).status,400);
  assert.equal((await post(key,'balance',{revision:0,config})).status,200);
  assert.equal(TANKS[0].hp,config.Танки.Шторм.Броня);
  const a=await connect(),device=randomUUID();
  assert.deepEqual((await a.ask({type:'settings',device,mirageV1:1},'settings')).config,config);
  await post(key,'event',{name:'Бонус',factor:2,minutes:15});
  const m=await a.ask({type:'quick',name:'Тест',kind:0},'joined');
  assert.equal(game.rooms.get(m.code).opt.rewardFactor,2);
  assert.equal((await post(key,'balance',{revision:1,config})).status,400);
  const state=await (await post(key,'state')).json();
  await post(key,'ban',{session:state.rooms[0].players[0].session});
  const b=await connect();
  assert.match((await b.ask({type:'settings',device},'error')).message,/заблокировано/);
});
