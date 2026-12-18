import {enableAllMaps} from './map-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Arena} from '../server/arena.mjs';
import {TANKS,ULTS,MAPS,distance,touches} from '../shared/rules.mjs';
function teamRoom(){
  const r=new Arena('TEAM',0,false,{mode:'elimination',cap:4});
  for(let i=0;i<4;i++)r.add('Player'+i,i,0);
  r.tick(1,.01);r.tick(3001,.01);
  return r;
}
test('One life per round, spectating, changing for next round, three wins',()=>{
  const r=teamRoom(),[a,b,c,d]=r.players,m=r.match;
  assert.equal(m.leg,1);
  r.hurt(b,a,900,6000);r.tick(14000,.01);
  assert.ok(b.out&&!b.hp);assert.ok(r.select(b,16,14001));
  assert.equal(b.kind,1);
  r.hurt(d,a,900,14100);r.tick(14100,.01);
  assert.deepEqual(m.score,[1,0]);r.tick(19099,.01);assert.equal(b.hp,0);
  r.tick(19100,.01);assert.equal(m.leg,2);assert.equal(b.kind,16);
  for(const p of r.players)assert.ok(!p.out&&p.hp===p.maxHp);
  for(const now of [23000,32000]){
    r.hurt(b,c,900,now);r.hurt(d,c,900,now);r.tick(now,.01);r.tick(now+5000,.01);
  }
  assert.equal(m.result.winner,'Синие');assert.deepEqual(m.score,[3,0]);
});
test('Elimination waits for two teams, late arrivals spectate, ties do not award points',()=>{
  const r=new Arena('WAIT',0,false,{mode:'elimination'});
  const a=r.add('A',0,0);r.tick(6000,.01);assert.equal(r.match.leg,0);
  const b=r.add('B',0,6000);r.tick(6001,.01);r.tick(9001,.01);
  const late=r.add('C',1,9500);
  assert.ok(late.out&&!late.hp);r.tick(99001,.01);
  assert.deepEqual(r.match.score,[0,0]);r.tick(104001,.01);
  assert.ok(a.hp&&b.hp&&late.hp);
});
test('Survival returns every player to a separate safe home tile with upgraded health on every map',t=>{
  enableAllMaps(t);
  for(const [id,map] of MAPS.entries()){
    if(map.points&&map.atlasMode!=='survival')continue;
    const r=new Arena('WAVE',id,false,{mode:'survival'});
    for(let i=0;i<4;i++)r.add('p'+i,i,0);
    r.tick(10,.01);
    for(const p of r.players){
      if(p.bot||p.id===2){p.hp=0;p.out=true}
      else Object.assign(p,{x:1650,y:550,hp:1,venom:{},slow:99999});
    }
    const m=r.match;m.after(500,.01);
    for(const p of r.players)m.action(p,{type:'upgrade',stat:'armor'},501);
    r.fields.push({type:'mine'});m.before(m.nextWave);
    assert.equal(m.wave,2);assert.equal(r.fields.length,0);
    const friends=r.players.filter(p=>!p.bot);
    for(const p of friends){
      assert.equal(p.hp,TANKS[p.kind].hp+25);assert.equal(p.hp,p.maxHp);
      assert.ok(!p.out&&!p.slow&&!p.venom&&!touches(r.map,p.x,p.y,TANKS[p.kind].radius));
      assert.ok(distance(p,m.homes[0])<=200);
      assert.ok(friends.every(q=>q===p||distance(p,q)>=70));
    }
  }
});
test('Room class filters apply to respawn, bots, random tanks, bosses and race',()=>{
  assert.throws(()=>new Arena('NO',0,false,{classes:[]}));
  assert.throws(()=>new Arena('NO',0,false,{classes:['bad']}));
  for(const mode of ['team','chaos','race','survival','elimination']){
    const r=new Arena('CL',0,false,{mode,classes:['Лёгкий']});
    assert.equal(r.add('heavy',1,0),null);
    const a=r.add('A',2,0);if(mode!=='survival')r.addBots(3,0);
    else{r.match.wave=4;r.match.waveStart(1)}
    assert.ok(r.players.every(p=>TANKS[p.kind].group==='Лёгкий'));
    if(mode==='race'){
      const b=r.players[1];
      for(const id of r.opt.kinds){
        assert.equal(a.kind,id);r.spawn(b,0);b.shield=0;r.hurt(b,a,500,9000);
      }
      assert.equal(r.match.result.winner,'A');
    }else{a.hp=0;a.deadUntil=5000;assert.ok(!r.select(a,1,100))}
  }
});
test('New ultimates preserve allies, prevent overheal and respect cover',()=>{
  const r=new Arena('ULT',0,false,{mode:'team'});
  const [a,b,c,d]=[14,16,15,0].map((i,n)=>r.add('p'+n,i,0));
  for(const [i,p] of r.players.entries())Object.assign(p,{energy:100,shield:0,x:200+65*i,y:40,hp:60});
  r.activate(a,100);assert.equal(r.bullets.length,16);
  const healed=Math.min(c.maxHp,60+ULTS[15].heal);
  const remaining=Math.max(0,healed-ULTS[16].damage);
  r.activate(c,100);assert.equal(a.hp,Math.min(a.maxHp,60+ULTS[15].heal));assert.equal(b.hp,60);assert.equal(c.hp,healed);
  r.activate(b,100);assert.equal(d.hp,60);assert.equal(c.hp,remaining);assert.equal(a.slow,100+ULTS[16].duration);
  b.energy=100;Object.assign(b,{x:520,y:40});Object.assign(c,{x:520,y:200});
  r.activate(b,300);assert.equal(c.hp,remaining);
});
