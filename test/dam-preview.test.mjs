import test from 'node:test';
import assert from 'node:assert/strict';
import {Arena} from '../server/arena.mjs';
import {MAPS,COLS,center,touches} from '../shared/rules.mjs';

test('CTF dam: symmetric routes, three projectile impacts, traversable gate and round reset',()=>{
  const id=MAPS.findIndex(m=>m.theme==='dam'), room=new Arena('preview',id,false,{mode:'flag',cap:6,bots:5,destructible:true});
  room.previewOnly=true;
  const gate=7*COLS+11, {x,y}=center(gate), pid=room.opt.kinds[0], p=room.add('Тест',pid,0);
  room.addBots(5,0);
  assert.equal(room.players.length,6);
  assert.equal(room.match.flags.length,2);
  assert.deepEqual(room.map.cells,room.map.cells.slice().reverse());
  const path=()=>{
    const a=room.match.homes, u=a[0].x/80-.5+7*COLS,v=a[1].x/80-.5+7*COLS,q=[u],depth=new Map([[u,0]]);
    for(const n of q){if(n===v)return depth.get(n);for(const j of room.map.exits[n])if(!depth.has(j)){depth.set(j,depth.get(n)+1);q.push(j)}}
    return Infinity;
  };
  assert.equal(path(),26);
  assert.equal(touches(room.map,x,y,29),true);
  for(const [n,hp] of [[1,2],[2,1],[3,0]]){
    const hit=room.advance({x:x-54,y,vx:700,vy:0,owner:p,kind:pid,until:9000,bounces:0},100*n,.04);
    // Advance once more if the first substeps don't reach the gate.
    if(hit&&room.map.cells[gate])room.advance({x:x-52,y,vx:700,vy:0,owner:p,kind:pid,until:9000,bounces:0},100*n,.05);
    assert.deepEqual(room.match.state(500).coverDamage,hp?[[gate,hp]]:[]);
  }
  assert.equal(touches(room.map,x,y,29),false);
  assert.equal(path(),20);
  room.match.finish('Синие',1000);
  assert.deepEqual(room.match.result.maps,[id]);
  room.match.restart(17000);
  assert.equal(room.map.cells[gate],2);
  assert.equal(path(),26);
  assert.deepEqual(room.match.state(17000).broken,[]);
});
