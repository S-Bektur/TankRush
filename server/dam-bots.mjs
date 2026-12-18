import {CELL,center,cellOf,distance} from '../shared/rules.mjs';

const sign=(x,river)=>x<river?-1:1;
const laneLabel=y=>y<500?'верхняя':y>700?'нижняя':'центральная';
const closest=(list,target,previous)=>list.slice().sort((a,b)=>
  distance(a,target)-distance(b,target)-(a.id===previous?145:0)+(b.id===previous?145:0)||a.id-b.id)[0];

// Simulation for the single River Dam capture-the-flag practice match.
// Only the authored, tile-based arena and the public game flag state are read.
export class DamBots{
  constructor(room){this.room=room;this.reset()}
  reset(){
    this.match=this.room.match;
    this.route=new WeakMap();this.pressure=[new Map(),new Map()];
    this.plans=[null,null];this.roles=new WeakMap();this.recent=[null,null];
    this.reroutes=[0,0];
  }
  crossings(){
    const {map}=this.room,col=Math.floor(map.cols/2);
    if(map.theme==='salt'){
      const x=(col+.5)*CELL;
      return [[.45,'прямой причал'],[.78,'обход через склад']].map(([f,label])=>{
        const row=Math.floor(map.rows*f);
        return {id:row,x,y:(row+.5)*CELL,label};
      });
    }
    const slots=[];
    for(let y=0;y<map.rows;y++){
      const i=y*map.cols+col;
      if(map.cells[i]||map.cells[i-1]||map.cells[i+1])continue;
      const group=slots.at(-1);
      if(group?.at(-1)===y-1)group.push(y);else slots.push([y]);
    }
    return slots.map(g=>{
      const row=g[Math.floor((g.length-1)/2)],x=(col+.5)*CELL,y=(row+.5)*CELL;
      return {id:row,x,y,label:laneLabel(y)};
    });
  }
  nearest(point){
    const {map}=this.room;
    const i=cellOf(point.x,point.y,map.cols);
    if(point.x>=0&&point.x<map.w&&point.y>=0&&point.y<map.h&&map.cells[i]===0)return center(i,map.cols);
    return map.open.reduce((a,i)=>{
      const b=center(i,map.cols);return !a||distance(b,point)<distance(a,point)?b:a;
    },null);
  }
  teamPlan(team,now){
    const i=team-1,m=this.match,home=m.homes[i],ours=m.flags[i],theirs=m.flags[1-i];
    const alive=this.room.players.filter(p=>p.hp>0&&p.team===team);
    const bots=alive.filter(p=>p.bot);
    const carrier=alive.find(p=>theirs.carrier===p.id);
    const key=[ours.carrier,!!ours.drop,theirs.carrier,!!theirs.drop,...bots.map(p=>p.id)].join('/');
    const last=this.plans[i];
    if(last?.key===key&&now<last.until)return last;
    const available=bots.filter(p=>p!==carrier);
    let escort=null,guard=null,recover=null;
    if(carrier&&available.length){
      escort=closest(available,carrier,last?.escort);
      available.splice(available.indexOf(escort),1);
    }
    if((ours.drop||ours.carrier)&&available.length){
      recover=closest(available,ours,last?.recover);
      available.splice(available.indexOf(recover),1);
    }
    if(!recover&&available.length&&(carrier||available.length>1)){
      guard=closest(available,home,last?.guard);
    }
    return this.plans[i]={key,until:now+920,carrier:carrier?.id,escort:escort?.id,guard:guard?.id,recover:recover?.id};
  }
  plan(bot,now){
    if(this.match!==this.room.match)this.reset();
    const m=this.match,home=m.homes[bot.team-1],ours=m.flags[bot.team-1],theirs=m.flags[2-bot.team];
    const plan=this.teamPlan(bot.team,now),forward=bot.team===1?1:-1;
    let job='raid',target=theirs,leader=null;
    if(theirs.carrier===bot.id){job='return';target=home}
    else if(plan.escort===bot.id){
      leader=this.room.players.find(p=>p.id===plan.carrier&&p.hp);
      if(leader){
        job='escort';
        // Stay in an adjacent game tile, not in the flag carrier's hitbox.
        const side=leader.y<this.room.map.h/2?1:-1;
        target={x:leader.x+forward*104,y:leader.y+side*78};
      }
    }else if(plan.recover===bot.id){job='recover';target=ours}
    else if(plan.guard===bot.id){
      job='guard';target={x:home.x+forward*172,y:home.y+(bot.id%2?80:-80)};
    }else if(theirs.carrier){job='cover';target={x:home.x+forward*285,y:home.y+(bot.id%2?170:-170)}}
    // A dead friendly carrier leaves a public pickup at its current tile.
    if(job==='raid'&&theirs.drop)job='pickup';
    this.roles.set(bot,job);
    return {job,target:this.routeTo(bot,this.nearest(target),job,now,leader)};
  }
  score(team,id,now){
    const x=this.pressure[team-1].get(id);
    return x?Math.max(0,x.value-(now-x.at)*.045):0;
  }
  addPressure(team,id,amount,now){
    const table=this.pressure[team-1],value=this.score(team,id,now);
    table.set(id,{value:Math.min(1300,value+amount),at:now});
  }
  damaged(bot,amount,dead,now){
    if(this.match!==this.room.match)this.reset();
    if(!bot.team)return;
    const lane=this.crossings().filter(q=>Math.abs(bot.x-q.x)<300&&Math.abs(bot.y-q.y)<115)
      .sort((a,b)=>Math.abs(a.y-bot.y)-Math.abs(b.y-bot.y))[0];
    if(lane)this.addPressure(bot.team,lane.id,dead?625:Math.min(amount*2,190),now);
    if(dead){this.route.delete(bot);this.roles.delete(bot)}
  }
  routeTo(bot,target,job,now,leader){
    const {map}=this.room,river=map.w/2;
    const here=sign(bot.x,river),there=sign(target.x,river),lanes=this.crossings();
    let route=this.route.get(bot);
    if(route?.job===job&&route.to===there&&route.cross&&(bot.x-river)*route.to<CELL-18){
      const lane=lanes.find(l=>l.id===route.id);
      if(lane)return {x:lane.x+route.to*CELL,y:lane.y};
    }
    if(here===there){this.route.delete(bot);return target}
    const shared=leader&&this.route.get(leader);
    if(!lanes.length)return target;
    if(!route||route.job!==job||route.to!==there||!lanes.some(l=>l.id===route.id)||now>=route.until){
      if(route?.to===there&&now-route.sampleAt>=1900&&distance(bot,route.sample)<45&&!route.cross)
        this.addPressure(bot.team,route.id,480,now);
      const rank=l=>{
        const from={x:l.x+here*CELL,y:l.y},to={x:l.x+there*CELL,y:l.y};
        const hazard=this.score(bot.team,l.id,now);
        const crowd=this.room.players.filter(p=>p!==bot&&p.bot&&p.hp&&p.team===bot.team&&this.route.get(p)?.id===l.id).length;
        return distance(bot,from)+distance(to,target)*.8+hazard+crowd*(job==='escort'?0:100)
          -(shared?.id===l.id?125:0)-(route?.id===l.id?75:0);
      };
      const lane=lanes.slice().sort((a,b)=>rank(a)-rank(b)||a.id-b.id)[0];
      if(route?.to===there&&route.id!==lane.id){
        this.recent[bot.team-1]={text:'Бот сменил переправу: '+lane.label,until:now+4400};
        this.reroutes[bot.team-1]++;
      }
      const keep=route?.id===lane.id&&now-route.sampleAt<1900;
      route={id:lane.id,to:there,job,cross:false,until:now+760,
        sample:keep?route.sample:{x:bot.x,y:bot.y},sampleAt:keep?route.sampleAt:now};
      this.route.set(bot,route);
    }
    const lane=lanes.find(l=>l.id===route.id);
    const approach={x:lane.x+here*CELL,y:lane.y};
    if(distance(approach,bot)<61)route.cross=true;
    return route.cross?{x:lane.x+there*CELL,y:lane.y}:approach;
  }
  status(now){
    return [1,2].map(team=>{
      const allies=this.room.players.filter(p=>p.team===team&&p.bot&&p.hp);
      return {
        escort:allies.some(p=>this.roles.get(p)==='escort'),
        recover:allies.some(p=>this.roles.get(p)==='recover'),
        note:this.recent[team-1]?.until>now?this.recent[team-1].text:'',
        reroutes:this.reroutes[team-1]
      };
    });
  }
}
