import test from 'node:test';
import assert from 'node:assert/strict';
import config from '../shared/settings-atlas.json' with {type:'json'};
import {MAPS,CELL,initialSettings,mapIds,center,cellOf,touches,TANKS} from '../shared/rules.mjs';
import {MODES,applySettings,mapsForMode,arenaMap,limits} from '../shared/modes.mjs';
import {Arena} from '../server/arena.mjs';

test('Atlas disables old maps and has exactly two different maps in every mode',t=>{
  applySettings(config);
  t.after(()=>applySettings(initialSettings));
  assert.equal(mapIds.length,22);
  assert.equal(new Set(mapIds.map(i=>MAPS[i].theme)).size,22);
  for(const mode of Object.keys(MODES)){
    const ids=mapsForMode(mode);assert.equal(ids.length,2,mode);
    const wrong=mapIds.find(i=>!ids.includes(i));
    assert.throws(()=>arenaMap(wrong,mode),/не подходит/);
    for(const id of ids){
      const map=MAPS[id];
      assert.equal(map.cells.length,map.cols*map.rows,map.name);
      assert.equal(map.w,map.cols*CELL);assert.equal(map.h,map.rows*CELL);
      const reached=new Set([map.open[0]]);
      for(const i of reached)for(const j of map.exits[i])reached.add(j);
      assert.equal(reached.size,map.open.length,map.name);
      for(const pos of [...map.heals,...Object.values(map.points||{}).flat()]){
        assert.ok(reached.has(cellOf(pos.x,pos.y,map.cols)),map.name);
        assert.equal(touches(map,pos.x,pos.y,29),false);
      }
      assert.ok(map.cells.includes(2),map.name);
      const cap=mode==='royale'?12:limits(mode)[0],bots=mode==='survival'?0:cap-1;
      const room=new Arena('MAP'+id,id,false,{mode,cap,bots,destructible:true});
      const p=room.add('Atlas',room.opt.kinds[0],0);
      room.addBots(bots,0);
      // Fire at the cover's center from its west; normal projectiles call this
      // exact collision handler. Improvements to its neighbors must survive.
      const cover=room.map.cells.indexOf(2),{x,y}=center(cover,map.cols);
      room.match.hitCover(x,y,1,0);
      assert.deepEqual(room.match.state(5000).coverDamage.find(([j])=>j===cover),[cover,2]);
      room.match.hitCover(x,y,1,0);room.match.hitCover(x,y,1,0);
      assert.equal(room.map.cells[cover],0);assert.ok(room.map.exits[cover].length>0||room.map.open.includes(cover));
      room.match.finish('Синие',6000);
      assert.deepEqual(new Set(room.match.result.maps),new Set(ids));
      room.match.votes.set(p.id,id);
      room.match.restart(22000);
      assert.equal(room.mapId,id);
      assert.equal(room.map.cells[cover],2);
      for(let k=0;k<90;k++)room.tick(22000+k*40,.04);
      for(const tank of room.players)if(tank.hp){
        assert.ok(tank.x>0&&tank.x<map.w&&tank.y>0&&tank.y<map.h,map.name);
        assert.equal(touches(room.map,tank.x,tank.y,TANKS[tank.kind].radius),false,map.name);
      }
    }
  }
  assert.ok(MAPS[mapsForMode('royale')[0]].w>=40*CELL);
  assert.ok(MAPS[mapsForMode('duel')[0]].w<=16*CELL);
});
