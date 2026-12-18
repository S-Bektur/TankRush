import test from 'node:test';
import assert from 'node:assert/strict';
import {Arena} from '../server/arena.mjs';
import {MAPS,center,cellOf,distance} from '../shared/rules.mjs';

function match(){
 const id=MAPS.findIndex(m=>m.theme==='dam');
 const r=new Arena('PRAC',id,true,{mode:'flag',cap:6,bots:5,destructible:true});
 const player=r.add('Тест',0,0);
 r.addBots(5,0);
 r.enableDamBots();
 return {r,player,t:r.damBots};
}
test('Dam bots escort a friendly carrier and keep a second bot at the flag',()=>{
 const {r,player,t}=match();
 const [a,b]=r.players.filter(p=>p.team===1&&p.bot);
 Object.assign(player,{x:620,y:350});
 Object.assign(a,{x:520,y:400});
 Object.assign(b,{x:280,y:590});
 r.match.flags[1].carrier=player.id;
 assert.equal(t.plan(a,100).job,'escort');
 assert.equal(t.plan(b,100).job,'guard');
 assert.equal(r.match.state(100).tactics[0].escort,true);
 r.match.flags[0].carrier=r.players.find(p=>p.team===2).id;
 assert.equal(t.plan(b,110).job,'recover');
 assert.equal(t.status(110)[0].recover,true);
 player.hp=0;r.match.drop(player,120);
 assert.equal(t.plan(a,130).job,'pickup');
 assert.equal(t.status(130)[0].escort,false);
});
test('Pressure leads to another game crossing, and the destructible middle gate becomes usable',()=>{
 const {r,t}=match();
 const bot=r.players.find(p=>p.team===1&&p.bot),toward={x:1450,y:610};
 Object.assign(bot,{x:665,y:600});
 assert.deepEqual(t.crossings().map(x=>x.label),['верхняя','нижняя']);
 const first=t.routeTo(bot,toward,'raid',100),initial=t.route.get(bot).id;
 assert(first.x<r.map.w/2);
 const lane=t.crossings().find(x=>x.id===initial);
 const hurtBot=r.players.find(p=>p!==bot&&p.team===bot.team&&p.bot);
 Object.assign(hurtBot,{x:780,y:lane.y});
 t.damaged(hurtBot,220,true,400);
 const after=t.routeTo(bot,toward,'raid',1050);
 assert.notEqual(after.y,first.y);
 assert.equal(t.status(1050)[0].reroutes,1);
 assert.match(t.status(1050)[0].note,/сменил переправу/);
 const i=7*r.map.cols+11,p=center(i,r.map.cols);
 for(let j=0;j<3;j++)r.match.hitCover(p.x,p.y,1,0);
 assert.equal(r.map.cells[i],0);
 const lane2=t.crossings().find(x=>x.label==='центральная');
 assert(lane2);
 const aimed=t.routeTo(bot,toward,'raid',2000);
 assert.equal(aimed.y,lane2.y);
 // Complete the crossing over actual game tiles in two steering phases.
 Object.assign(bot,aimed);
 const pass=t.routeTo(bot,toward,'raid',2010);
 assert(pass.x>r.map.w/2&&r.map.cells[cellOf(pass.x,pass.y,r.map.cols)]===0);
 Object.assign(bot,pass);
 assert.deepEqual(t.routeTo(bot,toward,'raid',2300),toward);
});
test('Real flag match tick: bots move, score and keep normal geometry; baseline is untouched',()=>{
 const {r}=match();
 const original=new Arena('BASE',r.mapId,true,{mode:'flag',cap:6,bots:5,destructible:true});
 assert.equal(original.match.state(0).tactics,undefined);
 const a=r.players.find(p=>p.bot),p={x:a.x,y:a.y};
 for(let i=0;i<240;i++)r.tick(i*32,.032);
 assert(distance(a,p)>80);
 assert(r.players.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<r.map.w&&p.y>=0&&p.y<r.map.h));
 assert(r.match.state(7700).tactics);
});
