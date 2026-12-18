import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createGameServer} from '../server/server.mjs';
import {MAPS,TANKS,initialSettings} from '../shared/rules.mjs';
import {applySettings} from '../shared/modes.mjs';
function peer(url,t){
  const ws=new WebSocket(url);
  t.after(()=>ws.close());
  const queue=[];
  let notify;
  ws.addEventListener('message',e=>{queue.push(JSON.parse(e.data));notify?.()});
  async function next(type,predicate=()=>true){
    const end=Date.now()+5000;
    for(;;){
      const at=queue.findIndex(x=>x.type===type&&predicate(x));
      if(at>=0)return queue.splice(at,1)[0];
      const l=end-Date.now();if(l<=0)throw Error('Missing '+type);
      await new Promise(resolve=>{const timer=setTimeout(resolve,l);notify=()=>{clearTimeout(timer);resolve()}});
    }
  }
  return {ready:once(ws,'open'),send:m=>ws.send(JSON.stringify(m)),next};
}
test('One server supports the original client and the 22-map client without mixing rooms',async t=>{
  const game=createGameServer({dual:true});game.server.listen(0,'127.0.0.1');
  t.after(async()=>{await game.stop();applySettings(initialSettings)});
  await once(game.server,'listening');
  const base='ws://127.0.0.1:'+game.server.address().port;
  const legacy=peer(base+'/ws',t),atlas=peer(base+'/ws/atlas',t),guest=peer(base+'/ws/atlas',t);
  await Promise.all([legacy.ready,atlas.ready,guest.ready]);
  for(const p of [legacy,atlas,guest])p.send({type:'settings'});
  const old=(await legacy.next('settings')).config,newer=(await atlas.next('settings')).config;
  assert.equal(Object.keys(old.Карты).length,10);
  assert.deepEqual(old.Карты,Object.fromEntries(MAPS.filter(x=>!x.atlasMode).map(x=>[x.name,initialSettings.Карты[x.name]])));
  assert.equal(Object.values(newer.Карты).filter(Boolean).length,22);
  const dam=MAPS.findIndex(m=>m.theme==='dam');
  const create={type:'create',name:'AtlasTest',kind:0,mode:'flag',cap:6,bots:5,destructible:true};
  legacy.send({...create,map:dam});await legacy.next('error');
  atlas.send({...create,map:0});await atlas.next('error');
  atlas.send({...create,map:dam,private:true});const nr=await atlas.next('joined');
  legacy.send({type:'join',name:'LegacyTest',kind:0,code:nr.code});await legacy.next('error');
  guest.send({type:'join',name:'NewGuest',kind:0,code:nr.code});assert.equal((await guest.next('joined')).map,dam);
  legacy.send({...create,map:0});const previous=await legacy.next('joined');assert.equal(previous.map,0);
  const oldState=await legacy.next('state');const atlasState=await atlas.next('state');
  assert.equal(oldState.match.map,0);assert.equal(atlasState.match.map,dam);
  const newRoom=game.rooms.get(nr.code),oldRoom=game.rooms.get(previous.code);
  newRoom.match.finish('Синие',performance.now());oldRoom.match.finish('Синие',performance.now());
  assert.equal(new Set(newRoom.match.result.maps).size,2);
  assert(newRoom.match.result.maps.every(i=>MAPS[i].atlasMode==='flag'));
  assert(oldRoom.match.result.maps.every(i=>!MAPS[i].atlasMode));
});
