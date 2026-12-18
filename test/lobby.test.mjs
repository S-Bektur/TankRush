import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createGameServer} from '../server/server.mjs';
import {quickRoom,openRooms} from '../server/lobby.mjs';
import {initialSettings} from '../shared/rules.mjs';
import {applySettings} from '../shared/modes.mjs';

test('Quick battle randomizes ties among the rooms with most humans, not most bots',()=>{
  const make=(code,humans,more={})=>({code,catalog:'atlas',humans,players:Array.from({length:humans},()=>({name:'Tester'})),opt:{cap:8,mode:'flag',kinds:[0]},match:{start:null,leg:0},...more});
  const entries=[make('FEWER',1),make('AAAAB',3),make('AAAAC',3),make('PRIVT',7,{private:true}),make('LOCKD',7,{password:'pw'}),
    make('FULLL',8),make('OLDER',7,{catalog:'legacy'}),make('VOTEE',7,{match:{result:{}}}),make('ALRDY',6,{opt:{cap:20,mode:'royale',kinds:[0]},match:{start:1}}),
    make('CLASS',6,{opt:{cap:8,mode:'flag',kinds:[1]}})];
  entries[0].players.push(...Array.from({length:7},()=>({bot:true})));
  const opts={catalog:'atlas',kind:0,now:2};
  assert.equal(quickRoom(entries,opts,n=>{assert.equal(n,2);return 0}).code,'AAAAB');
  assert.equal(quickRoom(entries,opts,n=>n-1).code,'AAAAC');
  const codes=openRooms(entries,'atlas',2).map(r=>r.code);
  assert(codes.includes('LOCKD'));assert(!codes.includes('PRIVT'));assert(!codes.includes('OLDER'));
  assert(codes.indexOf('FEWER')<codes.indexOf('FULLL'));
  assert.equal(quickRoom(entries.slice(3),opts),null);
});
function client(url,t){
  const ws=new WebSocket(url);t.after(()=>ws.close());
  const queue=[];let notify;
  ws.addEventListener('message',e=>{queue.push(JSON.parse(e.data));notify?.()});
  async function next(type){
    const end=Date.now()+4500;
    for(;;){
      const i=queue.findIndex(x=>x.type===type);if(i>=0)return queue.splice(i,1)[0];
      const timer=queue.find(x=>x.type==='error');if(timer&&type!=='error')throw Error(timer.message);
      if(Date.now()>=end)throw Error('Missing '+type);
      await new Promise(resolve=>{const id=setTimeout(resolve,end-Date.now());notify=()=>{clearTimeout(id);resolve()}});
    }
  }
  return {ready:once(ws,'open'),send:m=>ws.send(JSON.stringify(m)),next};
}
test('Online lobby: no automatic bot room, hidden code-only rooms, populated open room priority, old clients remain compatible',async t=>{
  const game=createGameServer({dual:true});game.server.listen(0,'127.0.0.1');
  t.after(async()=>{await game.stop();applySettings(initialSettings)});
  await once(game.server,'listening');
  const base='ws://127.0.0.1:'+game.server.address().port;
  const [solo,team,friend,secret,search,legacy]=['atlas','atlas','atlas','atlas','atlas','legacy'].map(c=>client(base+(c==='atlas'?'/ws/atlas':'/ws'),t));
  await Promise.all([solo.ready,team.ready,friend.ready,secret.ready,search.ready,legacy.ready]);
  const quick={type:'quick',lobby:1,kind:0,name:'Tester'};
  search.send(quick);
  let no=await search.next('quickEmpty');
  assert(no.canPractice);assert.deepEqual(no.rooms,[]);assert.equal(game.rooms.size,0);
  search.send({...quick,type:'quickBots'});const bot=await search.next('joined');
  assert.equal(game.rooms.get(bot.code).private,true);assert.equal(game.rooms.get(bot.code).players.filter(p=>p.bot).length,7);
  search.send({type:'list'});assert.deepEqual((await search.next('list')).rooms,[]);
  search.send({type:'leave'});await search.next('left');
  const params={kind:0,type:'create',map:10,cap:6,mode:'flag',name:'Tester'};
  solo.send({...params,bots:5});const low=await solo.next('joined');
  team.send({...params,bots:0});const high=await team.next('joined');
  friend.send({...params,type:'join',code:high.code});await friend.next('joined');
  secret.send({...params,bots:2,private:true});const hidden=await secret.next('joined');
  search.send(quick);const found=await search.next('joined');assert.equal(found.code,high.code);
  const state=await search.next('state');assert.equal(state.players.filter(p=>!p.bot).length,3);
  search.send({type:'leave'});await search.next('left');
  await new Promise(resolve=>setTimeout(resolve,260));
  search.send({type:'list'});const codes=(await search.next('list')).rooms.map(x=>x.code);
  assert.deepEqual(codes,[high.code,low.code]);
  search.send({...params,type:'join',code:hidden.code});assert.equal((await search.next('joined')).code,hidden.code);
  legacy.send({kind:0,type:'quick',name:'Tester'});
  const old=await legacy.next('joined');assert.equal(game.rooms.get(old.code).catalog,'legacy');
});
