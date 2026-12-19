import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createGameServer} from '../server/server.mjs';
import {initialSettings} from '../shared/rules.mjs';
import {applySettings} from '../shared/modes.mjs';

import {stageSeconds} from '../server/staging.mjs';

test('Countdown clamps sub-millisecond floating-point rounding to three',()=>{
 const almost=256.00000000000006;
 assert.equal(stageSeconds(almost+3000,almost),3);
 assert.equal(stageSeconds(4000,2000),2);
 assert.equal(stageSeconds(4000,3010),1);
});

async function fixture(t){
  const game=createGameServer({dual:true});game.server.listen(0,'127.0.0.1');
  t.after(async()=>{await game.stop();applySettings(initialSettings)});
  await once(game.server,'listening');
  const base='ws://127.0.0.1:'+game.server.address().port;
  return {game,client:async(ready=true)=>{
    const ws=new WebSocket(base+'/ws/atlas');t.after(()=>ws.close());const inbox=[];
    ws.addEventListener('message',e=>inbox.push(JSON.parse(e.data)));
    await once(ws,'open');
    const send=m=>ws.send(JSON.stringify(m));
    const next=async(type,query=()=>true)=>{
      const end=Date.now()+6200;
      while(Date.now()<end){
        const i=inbox.findIndex(m=>m.type===type&&query(m));
        if(i!==-1)return inbox.splice(i,1)[0];
        await new Promise(r=>setTimeout(r,11));
      }
      throw Error('Timed out '+type+': '+JSON.stringify(inbox.map(x=>x.type).slice(-12)));
    };
    send({type:'settings',roomsV2:ready?1:0});await next('settings');
    return {send,next,inbox,ws};
  }};
}
const join={type:'join',name:'Гость',kind:0};
const create={type:'create',name:'Создатель',kind:0,map:10,mode:'flag',bots:2,cap:4,preMatch:true};
test('Manual rooms collect players, enforce sides and host, then start together after 3 seconds',async t=>{
  const {game,client}=await fixture(t);
  const [host,guest,extra,cached,quick]=await Promise.all([client(),client(),client(),client(false),client()]);
  host.send(create);
  const lobby=await host.next('preMatch');const code=lobby.code,r=game.rooms.get(code);
  assert.equal(lobby.host,lobby.you);assert.equal(lobby.seconds,0);assert.equal(r.match.start,null);
  assert.equal(r.players.filter(p=>p.bot).length,0);assert(!host.inbox.some(x=>x.type==='state'||x.type==='joined'));
  guest.send({type:'list'});
  assert((await guest.next('list')).rooms.some(o=>o.code===code&&o.staging===true));
  cached.send({type:'list'});assert(!(await cached.next('list')).rooms.some(o=>o.code===code));
  cached.send({...join,code});assert.match((await cached.next('error')).message,/Обновите/);
  quick.send({type:'quick',name:'Быстрый',kind:0,lobby:1});
  assert.equal((await quick.next('quickEmpty')).rooms[0].code,code);
  guest.send({...join,code});const member=await guest.next('preMatch');
  await host.next('preMatch',x=>x.people.length===2);
  assert.notEqual(member.host,member.you);
  guest.send({type:'preMatchStart'});assert.match((await guest.next('error')).message,/только создатель/);
  guest.send({type:'preMatchTeam',team:1});
  await guest.next('preMatch',x=>x.people.find(p=>p.id===member.you)?.team===1);
  extra.send({...join,name:'Игрок 3',code});await extra.next('preMatch');
  extra.send({type:'preMatchTeam',team:1});assert.match((await extra.next('error')).message,/нет свободных/);
  extra.send({type:'leave'});await extra.next('left');
  await host.next('preMatch',x=>x.people.length===2);
  const begin=performance.now();
  host.send({type:'preMatchStart'});
  await Promise.all([host.next('preMatch',x=>x.seconds===3),guest.next('preMatch',x=>x.seconds===3)]);
  guest.send({type:'preMatchTeam',team:2});assert.match((await guest.next('error')).message,/запускается/);
  for(const second of [2,1])await Promise.all([host.next('preMatch',x=>x.seconds===second),guest.next('preMatch',x=>x.seconds===second)]);
  const [a,b]=await Promise.all([host.next('joined'),guest.next('joined')]);
  assert(performance.now()-begin>=2950);assert.equal(a.code,b.code);
  const frame=await host.next('state');
  assert.equal(frame.players.length,4);
  assert.equal(frame.players.find(p=>p.id===b.id).team,1);
  assert.equal(frame.players.filter(p=>p.bot&&p.team===2).length,2);
  assert.equal(r.preGame,null);
  r.match.finish('Синие',performance.now());r.match.restart(performance.now());
  assert.equal(r.players.find(p=>p.id===a.id).team,1);
  assert.equal(r.players.find(p=>p.id===b.id).team,1);
});
test('Host departure during countdown cancels it, promotes guest and keeps roster waiting',async t=>{
  const {client,game}=await fixture(t);const h=await client(),g=await client();
  h.send({...create,mode:'solo',map:18,bots:0});
  const {code}=await h.next('preMatch');
  g.send({...join,code});
  const guest=await g.next('preMatch');assert(!guest.teamBased);
  h.send({type:'preMatchStart'});await g.next('preMatch',x=>x.seconds===3);
  h.send({type:'leave'});await h.next('left');
  const promoted=await g.next('preMatch',x=>x.people.length===1);
  assert.equal(promoted.host,guest.you);assert.equal(promoted.seconds,0);
  assert.equal(game.rooms.get(code).match.start,null);
  assert(!g.inbox.some(x=>x.type==='state'||x.type==='joined'));
  g.send({type:'preMatchTeam',team:2});assert.match((await g.next('error')).message,/доступную команду/);
  g.send({type:'leave'});await g.next('left');assert(!game.rooms.has(code));
});
test('Teams need opposing participants; cached manual and normal quick starts are unchanged',async t=>{
  const {client}=await fixture(t);const h=await client(),old=await client(false),quick=await client();
  h.send({...create,bots:0,private:true});const stage=await h.next('preMatch');assert.match(stage.startBlock,/каждой команде/);
  h.send({type:'preMatchStart'});assert.match((await h.next('error')).message,/каждой команде/);
  old.send({...create,name:'Старый клиент',preMatch:true});
  const active=await old.next('joined');assert.notEqual(active.code,stage.code);
  quick.send({type:'quick',kind:0,name:'Тестер',lobby:1,preMatch:true});
  assert.equal((await quick.next('joined')).code,active.code);
  await quick.next('state');
});
