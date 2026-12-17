import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,cp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Arena} from '../server/arena.mjs';
import {Replay} from '../client/replay.mjs';

test('Two quick eliminations, triple, timeout, five without death and reset',()=>{
  const r=new Arena('COMBO',0),a=r.add('A',0,0),b=r.add('B',1,0);
  function kill(t){
    r.spawn(b,t);b.shield=0;r.hurt(b,a,500,t);
    return r.snapshot(t).events.find(e=>e[0]==='streak');
  }
  assert.equal(kill(100),undefined);
  assert.deepEqual(kill(5100).slice(3),[2,2,false]);
  assert.deepEqual(kill(5200).slice(3),[3,3,false]);
  assert.equal(kill(10201),undefined);
  assert.deepEqual(kill(18000).slice(3),[1,5,true]);
  r.spawn(b,18100);a.shield=0;r.hurt(a,b,500,18100);
  r.spawn(a,24000);assert.equal(kill(24100),undefined);
  assert.equal(a.streak,1);
});

async function fixture(t,modify){
  const dir=await mkdtemp(join(tmpdir(),'tank-settings-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  for(const name of ['shared','server'])await cp(new URL('../'+name,import.meta.url),join(dir,name),{recursive:true,filter:p=>!p.endsWith('vendor')});
  const file=join(dir,'shared','settings.json');
  const cfg=JSON.parse(await readFile(file,'utf8'));modify(cfg);
  await writeFile(file,JSON.stringify(cfg));
  return import(pathToFileURL(join(dir,'server','arena.mjs')).href);
}
test('One map, one tank, one mode. Disabled entries cannot return via bots, voting or race',async t=>{
  const {Arena:Room}=await fixture(t,c=>{
    for(const [name,s] of Object.entries(c.Танки))s.Включён=name==='Вихрь';
    Object.assign(c.Танки.Вихрь,{Броня:432,Скорость:275,'Урон за снаряд':23});
    for(const k in c.Карты)c.Карты[k]=k==='Кыргызские горы';
    for(const k in c.Режимы)c.Режимы[k]=k==='Гонка вооружений';
    c.Игра.Ульты=c.Игра.Аптечки=false;
  });
  assert.throws(()=>new Room('DIS',0),/Карта/);
  assert.throws(()=>new Room('DIS',9,false,{mode:'solo'}),/Режим/);
  const room=new Room('ONE',9,false,{ults:true,heals:true});
  assert.equal(room.opt.ults||room.opt.heals,false);
  assert.equal(room.add('X',0,0),null);
  const a=room.add('A',13,0);room.addBots(2,0);
  assert.ok(room.players.every(p=>p.kind===13&&p.hp===432));
  room.fire(a,1);assert.equal(room.bullets[0].damage,23);
  const b=room.players[1];b.shield=0;room.hurt(b,a,600,100);
  assert.deepEqual(room.match.result.maps,[9]);assert.equal(a.points,1);
  room.match.restart(19000);assert.equal(room.mapId,9);assert.equal(a.kind,13);
});
test('Invalid config reports the tank and field',async t=>{
  await assert.rejects(fixture(t,c=>c.Танки.Вихрь.Скорость=-1),/Вихрь.*Скорость/);
});
test('Replay bounds frames, replays local view in order, releases prior life on skip',t=>{
  const canvas=()=>({width:640,height:360,getContext(){return {drawImage:src=>{this.tick=src.tick}}}});
  const source=canvas(),screen=canvas(),node={style:{}};
  global.document={createElement:canvas};t.after(()=>delete global.document);
  const root={querySelector:q=>q==='canvas'?screen:node};
  const replay=new Replay(root,source);
  for(let i=0;i<10000;i+=10){source.tick=i;replay.record(i)}
  assert.ok(replay.queue.length<=46);
  replay.start(10000,'A',true);
  assert.ok(screen.tick>=7000&&screen.tick<7100);
  replay.draw(11800);assert.ok(screen.tick>8700&&screen.tick<=8800);
  replay.draw(13001);assert.ok(root.hidden);assert.equal(replay.queue.length,0);
  replay.record(15000);replay.record(15100);replay.start(15110,'B',false);replay.stop();
  assert.ok(!replay.playing&&root.hidden);
});
