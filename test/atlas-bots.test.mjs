import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {Arena} from '../server/arena.mjs';
import {AtlasBots,SPREAD,aimOffset} from '../server/atlas-bots.mjs';
import {createGameServer} from '../server/server.mjs';
import {MAPS,TANKS,initialSettings,distance} from '../shared/rules.mjs';
import {MODES,applySettings,mapsForMode,limits} from '../shared/modes.mjs';
import config from '../shared/settings-atlas.json' with {type:'json'};

test('Each difficulty tier reduces aiming spread without eliminating error',()=>{
  const rms=SPREAD.map((_,level)=>{
    let sum=0;for(let i=0;i<400;i++)sum+=aimOffset(level,i/17,(i%17)/16)**2;
    return Math.sqrt(sum/400);
  });
  assert(rms[0]>rms[1]*1.8);assert(rms[1]>rms[2]*1.8);assert(rms[2]>0);
  assert(SPREAD.every((s,i)=>Math.abs(aimOffset(i,Math.PI/2,1))<=s+1e-8));
});

function demo(id,mode,level=1){
  const cap=mode==='royale'?10:limits(mode)[0],bots=mode==='survival'?0:cap-1;
  const r=new Arena('TST01',id,true,{mode,cap,bots,level,destructible:true});
  r.enableAtlasBots();
  const p=r.add('Tester',r.opt.kinds[0],0);p.shield=1e6;
  r.addBots(bots,0);
  if(mode==='royale')r.match.start=0;
  return {r,p};
}
test('Mode bots act on both maps in all 11 modes, their shots and motion stay finite',t=>{
  applySettings(config);t.after(()=>applySettings(initialSettings));
  const ran=new Set();
  for(const mode of Object.keys(MODES))for(const id of mapsForMode(mode,'atlas')){
    const {r}=demo(id,mode),elapsed=mode==='elimination'?8500:5500;
    const start=new Map(r.players.map(p=>[p.id,{x:p.x,y:p.y}]));
    for(let now=0;now<elapsed;now+=40)r.tick(now,.04);
    const bots=r.players.filter(p=>p.bot);assert(bots.length,MAPS[id].name);
    if(mode!=='survival')assert(bots.some(b=>distance(start.get(b.id),b)>25),MAPS[id].name);
    for(const b of bots){
      assert(Number.isFinite(b.a)&&Number.isFinite(b.x)&&Number.isFinite(b.y),MAPS[id].name);
      assert(b.x>=0&&b.y>=0&&b.x<r.map.w&&b.y<r.map.h,MAPS[id].name);
    }
    if(mode==='flag'){
      assert(r.damBots);assert.equal(r.damBots.crossings().length,2);
      assert(r.match.state(elapsed).tactics);ran.add(mode);
    }else{
      assert(r.atlasBots instanceof AtlasBots);
      assert(bots.some(b=>r.atlasBots.roles.has(b)),MAPS[id].name);ran.add(mode);
    }
  }
  assert.equal(ran.size,11);
});
test('Objective decisions: a flag escort, hill contest, ring retreat, siege split, and chaos bonus',t=>{
  applySettings(config);t.after(()=>applySettings(initialSettings));
  const make=mode=>demo(mapsForMode(mode,'atlas')[0],mode);
  const {r:hill}=make('hill'), h=hill.players.find(b=>b.bot);
  Object.assign(h,{x:100,y:100});
  const circle=hill.match.zone;
  const hp=hill.atlasBots.plan(h,null,null,200);
  assert.equal(hp.role,'hill-contest');assert(distance(hp.goal,circle)<circle.r);
  const {r:royale}=make('royale'), q=royale.players.find(b=>b.bot);
  Object.assign(q,{x:80,y:80});royale.match.zone.r=320;
  const out=royale.atlasBots.plan(q,null,null,200);
  assert.equal(out.role,'royale-zone');assert(distance(out.goal,royale.match.zone)<320);
  const {r:war}=make('siege');
  war.addBots(1,0);
  const jobs=war.players.filter(b=>b.bot&&b.team===2).map(b=>war.atlasBots.plan(b,null,null,200).role);
  assert(jobs.includes('siege-defend')&&jobs.includes('siege-attack'));
  const {r:chaos}=make('chaos'), c=chaos.players.find(b=>b.bot);
  chaos.match.bonuses=[{x:c.x,y:c.y,stat:'speed'}];
  assert.equal(chaos.atlasBots.plan(c,null,null,200).role,'chaos-loot');
  const {r:race}=make('race'), k=race.players.find(b=>b.bot);
  assert(race.atlasBots.plan(k,null,null,200).role.endsWith(TANKS[k.kind].group));
  const id=mapsForMode('flag','atlas').find(i=>MAPS[i].theme==='salt');
  const {r:flag,p}=demo(id,'flag');
  flag.addBots(2,0);
  flag.match.flags[1].carrier=p.id;
  const ally=flag.players.filter(b=>b.bot&&b.team===1);
  assert(ally.some(b=>flag.damBots.plan(b,200).job==='escort'));
  assert.deepEqual(flag.damBots.crossings().map(l=>l.label),['прямой причал','обход через склад']);
});
test('An Atlas WebSocket room uses the new bots without altering legacy rooms',async t=>{
  const game=createGameServer({dual:true});game.server.listen(0,'127.0.0.1');
  t.after(async()=>{await game.stop();applySettings(initialSettings)});
  await once(game.server,'listening');
  const base='ws://127.0.0.1:'+game.server.address().port;
  for(const [suffix,map,mode] of [['/ws/atlas',10,'flag'],['/ws',0,'flag']]){
    const ws=new WebSocket(base+suffix);t.after(()=>ws.close());
    await once(ws,'open');
    const joined=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('timeout')),4000);
      ws.addEventListener('message',e=>{const p=JSON.parse(e.data);if(p.type==='joined'||p.type==='error'){clearTimeout(timer);p.type==='joined'?resolve(p):reject(Error(p.message));}});
    });
    ws.send(JSON.stringify({type:'create',map,mode,kind:0,name:'Tester',cap:4,bots:3,private:true,level:2}));
    const r=game.rooms.get((await joined).code);
    assert.equal(!!r.damBots,suffix==='/ws/atlas');
    assert.equal(r.opt.level,2);
  }
});
