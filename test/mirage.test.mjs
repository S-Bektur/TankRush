import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {MIRAGE,MAPS,initialSettings,compileRules,cloaked,distance} from '../shared/rules.mjs';
import {applySettings} from '../shared/modes.mjs';
import {Arena,forViewer} from '../server/arena.mjs';
import {createGameServer} from '../server/server.mjs';

function scenario(mode='solo'){
  const room=new Arena('CHECK',0,false,{mode});
  room.match.before(2000);
  const p=room.add('Бархан',MIRAGE,2000);
  const enemy=room.add('Страж',0,2000);
  Object.assign(p,{energy:100,shield:0});
  enemy.shield=0;
  return {room,p,enemy};
}
test('Mirage cloaks immediately, the decoy moves and expires on the same three-second deadline',()=>{
  const {room,p,enemy}=scenario();
  room.activate(p,2500);
  assert.equal(p.activeUntil,5500);
  assert.equal(room.decoys.length,1);
  const d=room.decoys[0];
  assert.equal(d.until,5500);
  const state=room.snapshot(2500), seen=forViewer(state,enemy.id), own=forViewer(state,p.id);
  const hidden=seen.players.find(q=>q.id===p.id);
  assert.equal(hidden.hidden,true);
  assert.equal(hidden.x,undefined);
  assert.equal(hidden.y,undefined);
  assert(!seen.events.some(e=>e[0]==='ult'));
  assert.equal(seen.decoys.length,1);
  assert.equal(seen.decoys[0].ownerId,undefined);
  assert.equal(seen.decoys[0].decoyAlly,undefined);
  assert.equal(own.decoys[0].decoyAlly,true);
  assert.equal(state.players.length,2);
  for(let t=2516;t<2800;t+=16)room.updateDecoys(t,.016);
  assert(distance(d,p)>3);
  room.fire(p,3000);
  assert.equal(cloaked(p,3000),true);
  assert(!room.bullets.some(b=>b.owner===d));
  room.updateDecoys(5499,.016);
  assert.equal(room.decoys.length,1);
  room.updateDecoys(5500,.016);
  assert.equal(room.decoys.length,0);
  assert.equal(forViewer(room.snapshot(5500),enemy.id).players.find(q=>q.id===p.id).hidden,undefined);
});
test('First enemy projectile removes only the decoy, without a kill, charge or damage',()=>{
  const {room,p,enemy}=scenario();
  room.activate(p,2600);
  const d=room.decoys[0], original=[p.hp,enemy.kills,enemy.damage,enemy.energy];
  const b={id:999,owner:enemy,kind:0,x:d.x,y:d.y,vx:0,vy:0,until:2700,damage:1000};
  assert.equal(room.advance(b,2650,.016),false);
  assert.equal(d.hp,0);
  assert.deepEqual([p.hp,enemy.kills,enemy.damage,enemy.energy],original);
  assert.equal(p.activeUntil,5600);
  assert.equal(room.snapshot(2650).decoys,undefined);
  assert.equal(room.breakDecoy(d,2660),false);
});
test('Mirage drops the enemy flag before hiding and neither decoy nor cloaked tank can reclaim it',()=>{
  const {room,p}=scenario('flag');
  const f=room.match.flags.find(f=>f.team!==p.team);
  f.carrier=p.id;
  room.activate(p,2600);
  assert.equal(f.carrier,0);
  room.match.after(2610,.016);
  assert.equal(f.carrier,0);
  assert.equal(p.activeUntil,5600);
});
test('Cached atlas and legacy clients keep the original roster; unsupported joins cannot leak new tank ids',async t=>{
  const game=createGameServer({dual:true});
  t.after(async()=>{await game.stop();applySettings(initialSettings)});
  game.server.listen(0,'127.0.0.1');await once(game.server,'listening');
  const base='ws://127.0.0.1:'+game.server.address().port;
  async function peer(path,cap){
    const ws=new WebSocket(base+path); const queue=[];
    ws.addEventListener('message',e=>queue.push(JSON.parse(e.data)));
    await once(ws,'open');
    const send=m=>ws.send(JSON.stringify(m));
    async function next(type){
      const until=Date.now()+3000;
      while(Date.now()<until){
        const at=queue.findIndex(x=>x.type===type);
        if(at>=0)return queue.splice(at,1)[0];
        await new Promise(r=>setTimeout(r,10));
      }
      throw Error('Missing '+type+': '+JSON.stringify(queue.slice(0,2)));
    }
    send({type:'settings',roomsV2:1,mirageV1:cap});
    return {send,next,config:(await next('settings')).config};
  }
  const [modern,old,legacy]=await Promise.all([peer('/ws/atlas',1),peer('/ws/atlas'),peer('/ws',1)]);
  assert.equal(Object.keys(modern.config.Танки).length,27);
  for(const c of [old,legacy]){
    assert.equal(Object.keys(c.config.Танки).length,26);
    assert.equal(c.config.Ультимейты.Мираж,undefined);
  }
  assert.equal(compileRules(modern.config).ULTS[MIRAGE].ms,3000);
  const create={type:'create',name:'MirageQA',mode:'solo',map:MAPS.findIndex(m=>m.atlasMode==='solo'),kind:MIRAGE,bots:0,cap:8,private:false};
  modern.send(create);const joined=await modern.next('joined');
  assert.equal(joined.selected,MIRAGE);
  old.send({type:'list'});
  assert.deepEqual((await old.next('list')).rooms,[]);
  old.send({type:'join',kind:0,name:'OldQA',code:joined.code});
  assert.match((await old.next('error')).message,/Обновите/);
  old.send({...create,kind:0,modernTanks:true});
  assert(!(await old.next('joined')).kinds.includes(MIRAGE));
});
