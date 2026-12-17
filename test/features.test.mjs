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

function fight(kind,Room=Arena){
  const r=new Room('SKILL',0),a=r.add('A',kind,0),b=r.add('B',1,0);
  Object.assign(a,{x:400,y:40,team:1,a:0,body:0,shield:0,energy:100});
  Object.assign(b,{x:480,y:40,team:2,shield:0,energy:80});
  r.activate(a,3000);
  return {r,a,b};
}
test('Cyclone hits 12 times, never through cover or friendly or spawn shields',()=>{
  const {r,a,b}=fight(13),hp=b.hp;
  const ally=r.add('ally',0,0);
  Object.assign(ally,{x:330,y:40,team:1,shield:0});
  for(let t=3000;t<=9200;t+=50)r.tick(t,.05);
  assert.equal(b.hp,hp-96);assert.equal(ally.hp,ally.maxHp);assert.equal(a.hp,a.maxHp);
  const w=fight(13);
  w.r.map={...w.r.map,cells:w.r.map.cells.slice()};w.r.map.cells[5]=1;
  w.a.x=390;w.b.x=500;w.r.tick(3000,.01);
  assert.equal(w.b.hp,hp);
  w.r.map.cells[5]=0;w.b.shield=3700;w.r.tick(3500,.01);
  assert.equal(w.b.hp,hp);
  w.b.x=510;w.r.tick(4000,.01);assert.equal(w.b.hp,hp);
});
test('JSON edits affect actual damage, range, duration, cadence, velocity and charge',async t=>{
  const {Arena:Room}=await fixture(t,c=>{
    Object.assign(c.Ультимейты.Вихрь,{Урон:19,Радиус:175,'Длительность (сек)':1,'Интервал (мс)':250,'Скорость зарядки (×)':2});
    Object.assign(c.Ультимейты.Стриж,{Количество:7,'Скорость снаряда':501,Урон:33});
  });
  const {r,a,b}=fight(13,Room);
  b.x=550;
  for(let t=3000;t<=4000;t+=50)r.tick(t,.05);
  assert.equal(b.hp,b.maxHp-76);assert.ok(a.energy>30);
  const shots=fight(14,Room).r.bullets;
  assert.equal(shots.length,7);assert.equal(shots[0].vx,501);assert.equal(shots[0].damage,33);
});
test('Bad interval rejected with name of tank and field',async t=>{
  await assert.rejects(fixture(t,c=>c.Ультимейты.Вихрь['Интервал (мс)']=0),/Вихрь.*Интервал/);
});
test('Three new lights drain charge, pierce two targets and accelerate allies',()=>{
  const emp=fight(17);assert.ok(emp.b.energy<50);
  const {a,b,r}=fight(18),c=r.add('C',1,0);
  Object.assign(c,{x:570,y:40,team:2,shield:0});
  for(let t=3000;t<3200;t+=20)r.tick(t,.02);
  assert.equal(b.hp,b.maxHp-72);assert.equal(c.hp,c.maxHp-72);
  const speed=fight(19);speed.b.team=1;speed.r.tick(3100,.01);
  assert.equal(speed.b.haste,1.45);assert.equal(speed.a.haste,1.45);
});
test('New mediums boost burst damage, push back and fire a fan',()=>{
  const f=fight(20);f.r.fire(f.a,3010);assert.equal(f.r.bullets[0].damage,12);assert.ok(f.a.reload<3350);
  const echo=fight(21);assert.ok(echo.b.x>480);
  assert.equal(fight(22).r.bullets.length,9);
});
test('New heavies ram once, protect allies and pull opponents',()=>{
  const ram=fight(23);ram.b.x=459;ram.r.control(ram.a,{x:1,y:0,a:0},3000);
  for(let t=3000;t<3200;t+=20)ram.r.tick(t,.02);
  assert.equal(ram.b.hp,ram.b.maxHp-64);
  const {a,b,r}=fight(24);const c=r.add('C',1,0);
  Object.assign(c,{x:320,y:40,team:1,shield:0});r.hurt(c,b,100,3100);
  assert.equal(c.hp,c.maxHp-45);
  const pull=fight(25);pull.r.tick(3100,.01);assert.ok(pull.b.x<480);
});
