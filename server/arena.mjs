import { settings, ULTS, rotateToward, TANKS, MAPS, CELL, COLS, ROWS, RESPAWN, SHIELD, MAX_PLAYERS,
  center, cellOf, distance, clamp, touches, move, turnTurret, MIRAGE, cloaked } from '../shared/rules.mjs';

import {cast,launch,pulse,fields,impact,grenade} from './weapons.mjs';

import {ally,options} from '../shared/modes.mjs';
import {Match} from './match.mjs';
import {DamBots} from './dam-bots.mjs';
import {AtlasBots,aimOffset} from './atlas-bots.mjs';
const idle=()=>({x:0,y:0,a:0,fire:false});
const botNames=['Бублик','Иней','Марс','Киви','Норд'];
const rand=n=>Math.floor(Math.random()*n);
const round=Math.round;

function clearPath(map,from,to,r,shot) {
  const steps=Math.ceil(distance(from,to)/13);
  for(let i=1;i<=steps;i++) if(touches(map,from.x+(to.x-from.x)*i/steps,
    from.y+(to.y-from.y)*i/steps,r,shot)) return false;
  return true;
}

// Find a reachable steering point. Cut across corners only when the whole hull fits.
function waypoint(map,bot,goal) {
  const {cols,rows}=map;
  const start=cellOf(bot.x,bot.y,cols),end=cellOf(goal.x,goal.y,cols);
  const via=new Int16Array(cols*rows).fill(-1);
  via[start]=start;
  const queue=[start];
  for(let n=0;n<queue.length && via[end]===-1;n++) {
    for(const next of map.exits[queue[n]]) if(via[next]===-1){
      via[next]=queue[n];
      queue.push(next);
    }
  }
  if(via[end]===-1)return center(start,cols);
  const route=[];
  for(let i=end;i!==start;i=via[i])route.push(center(i,cols));
  for(const point of route.slice(-4)){
    if(clearPath(map,bot,point,TANKS[bot.kind].radius+0.1,false))return point;
  }
  return center(start,cols);
}

const hidden=cloaked;
const gain=(p,n)=>{p.energy=Math.min(100,p.energy+n*ULTS[p.kind].charge*(p.fast?5:1));if(p.energy>99.999999)p.energy=100};

// Retain scoreboard entries without exposing cloaked coordinates.
export function forViewer(state,id){
  const viewer=state.players.find(p=>p.id===id);
  const match=state.match,night=MAPS[match.map].theme==='neon';
  const obscured=p=>{
    const d=distance(viewer,p),beam=Math.cos(Math.atan2(p.y-viewer.y,p.x-viewer.x)-viewer.a)>.84;
    return viewer.hp&&(match.storm&&d>340||night&&d>(beam?520:260));
  };
  const masked=new Set(state.players.filter(p=>{
    if(!viewer||p.id===id||ally(viewer,p)||match.flags.some(f=>f.carrier===p.id)||!p.hp)return false;
    return ((p.kind===3||p.kind===MIRAGE)&&p.active)||obscured(p);
  }).map(p=>p.id));
  const decoys=state.decoys?.flatMap(({ownerId,...p})=>{
    const friendly=ownerId===id||ally(viewer||{},p);
    return !friendly&&viewer&&obscured(p)?[]:[{...p,...(friendly?{decoyAlly:true}:{})}];
  });
  if(!masked.size&&!decoys)return state;
  return {...state,...(decoys?{decoys}:{}),players:state.players.map(p=>masked.has(p.id)?
    {id:p.id,name:p.name,kind:p.kind,bot:p.bot,team:p.team,points:p.points,damage:p.damage,out:p.out,kills:p.kills,deaths:p.deaths,hidden:true}:p),
    events:state.events.filter(([type,a,b,c,d])=>!masked.has(type==='hit'?d:a)||!['heal','hit','ult','fire'].includes(type))};
}

function think(room,bot,now){
  if(now<bot.rethink) return;
  const level=room.opt.level;
  if(room.atlasBots||room.damBots)return thinkAtlas(room,bot,now,level);
  bot.rethink=now+[245,125,65][level]+rand(85);
  const targets=room.players.concat(room.decoys,room.match.bases).filter(t=>t!==bot&&!ally(t,bot)&&t.hp>0&&!hidden(t,now)).sort((a,b)=>distance(a,bot)-distance(b,bot));
  if(!targets.length){
    bot.input=idle();
    return;
  }
  const visible=targets.find(t=>distance(t,bot)<Math.min(bot.kind===7?420:645,room.match.storm?340:room.map.theme==='neon'?410:645) && (bot.kind===12||clearPath(room.map,bot,t,6,true)));
  const enemy=visible||targets[0],d=Math.max(1,distance(enemy,bot));
  const dx=enemy.x-bot.x,dy=enemy.y-bot.y;
  const error=.16*Math.sin(now*.003+bot.id*14)+.05*(Math.random()-.5);
  const aim=Math.atan2(dy,dx)+error*[1.9,1,.32][level];
  const fire=!!visible && now>=bot.ready && now>=enemy.shield;
  if(room.opt.ults&&(![17,21,25].includes(bot.kind)||d<=ULTS[bot.kind].radius)&&visible&&bot.energy>=100&&enemy.shield<=now&&
    (bot.kind!==16||d<ULTS[16].radius)&&(bot.kind!==15||bot.hp<bot.maxHp-25||room.players.some(q=>q.hp&&ally(q,bot)&&q.hp<q.maxHp-25&&distance(q,bot)<ULTS[15].radius))&&(bot.kind!==6||d<ULTS[6].radius)&&(bot.kind!==4||d<260)&&(bot.kind!==1||bot.hp<170))bot.request=true;
  const health=room.opt.heals&&room.map.heals.find((h,i)=>bot.hp<TANKS[bot.kind].hp*.35 &&
    room.healAt[i]<=now && distance(bot,h)<325);
  const goal=room.match.goal(bot,enemy);
  if(visible && d<360 && !health&&!goal){
    const side=Math.sin(now*.002+bot.id)>.2?.48:-.48;
    const preferred=TANKS[bot.kind].preferredDistance??205;
    const towards=d<preferred-55?-.55:d>preferred+55?.5:0;
    bot.input={x:(dx*towards-dy*side)/d,y:(dy*towards+dx*side)/d,a:aim,fire};
  } else {
    const p=waypoint(room.map,bot,goal||health||enemy);
    const len=Math.max(distance(bot,p),1);
    bot.input={x:(p.x-bot.x)/len*.8,y:(p.y-bot.y)/len*.8,a:aim,fire};
  }
  bot.input.range=d;
}

function thinkAtlas(room,bot,now,level){
  // Difficulty changes aiming spread only. Plans, sensing and reaction time are shared.
  bot.rethink=now+205+(bot.id*13%75);
  const live=room.players.concat(room.decoys,room.match.bases).filter(t=>t!==bot&&!ally(t,bot)&&t.hp>0&&!hidden(t,now));
  const vision=room.match.storm?340:625;
  const visible=live.filter(t=>distance(bot,t)<vision&&clearPath(room.map,bot,t,6,true))
    .sort((a,b)=>distance(bot,a)-distance(bot,b))[0];
  if(visible){
    if(bot.seen?.id!==visible.id||now-bot.seen.at>1000)bot.seen={id:visible.id,since:now};
    Object.assign(bot.seen,{x:visible.x,y:visible.y,at:now});
  }
  const known=visible||(bot.seen&&now-bot.seen.at<1550?bot.seen:null);
  const tactical=room.damBots?room.damBots.plan(bot,now):room.atlasBots.plan(bot,visible,known,now);
  const goal=tactical.target||tactical.goal,point=known||goal;
  const aim=point?Math.atan2(point.y-bot.y,point.x-bot.x)+aimOffset(level,now*.0033+bot.id*2.19,Math.random()):bot.a;
  const delta=aim-bot.a,aimed=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<.24;
  const seenEnough=visible&&(now-bot.seen.since)>=315;
  const fire=!!seenEnough&&aimed&&now>=bot.ready&&now>=(visible.shield||0);
  const body=TANKS[bot.kind].radius;
  const nearGoal=distance(bot,goal)<Math.max(27,tactical.hold||0);
  const p=nearGoal?bot:room.damBots?waypoint(room.map,bot,goal):
    room.atlasBots.steer(bot,goal,now,target=>clearPath(room.map,bot,target,body+.1,false));
  const len=Math.max(distance(bot,p),1),speed=tactical.speed??(tactical.job==='escort'?.79:.85);
  bot.input={x:(p.x-bot.x)/len*speed,y:(p.y-bot.y)/len*speed,a:aim,fire,range:point?distance(bot,point):0};
  const d=visible?distance(bot,visible):Infinity,u=ULTS[bot.kind];
  if(fire&&room.opt.ults&&bot.energy>=100&&d<340&&
    (![4,6,16,17,21,25].includes(bot.kind)||d<=u.radius)&&
    (bot.kind!==1||bot.hp<170)&&
    (bot.kind!==15||room.players.some(q=>q.hp&&ally(q,bot)&&q.hp<q.maxHp-25&&distance(q,bot)<u.radius)))bot.request=true;
}

export class Arena {
  constructor(code,mapId,isPrivate=false,settings={}) {
    this.code=code;
    this.catalog=settings.catalog;
    this.mapId=mapId;
    this.opt=options(settings);
    this.match=new Match(this,mapId,this.opt);
    this.private=isPrivate;
    this.players=[];
    this.bullets=[];this.zones=[];this.fields=[];this.decoys=[];
    this.events=[];
    this.healAt=this.map.heals.map(()=>0);
    this.nextId=1;
  }
  enableDamBots(){if(this.opt.mode==='flag'&&this.map.theme==='dam')this.damBots=new DamBots(this)}
  enableAtlasBots(){if(!this.map.atlasMode)return;if(this.opt.mode==='flag')this.damBots=new DamBots(this);else this.atlasBots=new AtlasBots(this)}
  get humans(){return this.players.filter(p=>!p.bot).length}
  addBots(count,now){
    for(let i=0;i<count;i++) this.add(botNames[i]||'Бот '+(i+1),this.opt.kinds[(i+1)%this.opt.kinds.length],now,true);
  }
  add(name,kind,now,bot=false,loadout={}){
    if(!this.opt.kinds.includes(kind))return null;
    if(this.opt.mode==='survival'&&!bot&&this.humans>=this.opt.cap)return null;
    let slotTeam;
    if(this.players.length>=(this.opt.mode==='survival'?MAX_PLAYERS:this.opt.cap)) {
      const extra=this.players.find(p=>p.bot);
      if(!extra||bot)return null;
      slotTeam=extra.team;
      this.remove(extra);
    }
    const player={commander:[1,2,3].includes(loadout.commander)?loadout.commander:0,
      skin:[1,2,3].includes(loadout.skin)?loadout.skin:0,trail:loadout.trail===true,flare:loadout.flare===true,
      id:this.nextId++,name,kind,fast:this.opt.mode==='chaos',choice:kind,next:kind,kills:0,deaths:0,energy:0,bot};
    if(this.manualTeams&&!bot&&slotTeam)player.preferredTeam=slotTeam;
    this.players.push(player);
    this.match.assign(player,now);
    if(this.manualTeams&&!bot&&!this.preGame&&player.team)player.preferredTeam=player.team;
    if(this.opt.mode==='elimination'&&slotTeam)player.team=slotTeam;
    return player;
  }
  remove(p){
    this.match.drop(p,this.now||0);
    this.players=this.players.filter(o=>o!==p);
    this.bullets=this.bullets.filter(b=>b.owner!==p);
    this.zones=this.zones.filter(z=>z.owner!==p);
    this.fields=this.fields.filter(f=>f.owner!==p);
    this.decoys=this.decoys.filter(d=>d.owner!==p);
    for(const q of this.players)if(q.venom?.owner===p)q.venom=null;
  }
  spawn(p,now) {
    // Sample points far from active players, with room to maneuver at the edges.
    const {open:choices,cols,rows,w,h,points}=this.map;
    let best=-Infinity, loc;
    const others=this.players.filter(q=>q!==p && q.hp>0);
    const offset=rand(choices.length);
    for(let k=0;k<choices.length;k++){
      const i=choices[(offset+k)%choices.length],point=center(i,cols);
      const separation=others.reduce((v,q)=>Math.min(v,distance(point,q)),680);
      if(separation<2*CELL)continue;
      const home=p.team&&distance(point,this.match.homes[p.team-1]);
      if((this.match.flags.length||this.match.bases.length)&&this.match.homes.some(h=>distance(h,point)<145))continue;
      if(this.match.stage.lava.some(v=>v.x===point.x&&v.y===point.y))continue;
      const wall=i%cols===0||i%cols===cols-1||i<cols||i>=(rows-1)*cols;
      const score=separation+rand(135)-home*1.9-(wall?240:0)+(this.map.exits[i].length-4)*32;
      if(score>best){best=score;loc=point}
    }
    if(!loc)loc=choices.map(i=>center(i,cols)).sort((a,b)=>Math.min(...others.map(q=>distance(q,b)))-Math.min(...others.map(q=>distance(q,a))))[0];
    // Use separate safe tiles around the team home, even for surviving players.
    if(this.opt.mode==='elimination'||(this.opt.mode==='survival'&&!p.bot)){
      const home=this.match.homes[p.team-1];
      const safe=choices.map(i=>center(i,cols)).filter(v=>!others.some(o=>distance(o,v)<70)&&
        !this.match.stage.lava.some(h=>distance(h,v)<50)&&!this.match.stage.bridges.some(h=>distance(h,v)<50)&&
        !this.match.stage.barrels.some(h=>distance(h,v)<50));
      loc=safe.sort((a,b)=>distance(a,home)-distance(b,home))[0]||loc;
    }
    if(this.opt.mode==='survival'&&p.bot&&points?.E?.length){
      loc=choices.map(i=>center(i,cols)).filter(v=>!others.some(o=>distance(o,v)<70))
        .map(v=>[v,Math.min(...points.E.map(e=>distance(v,e)))+rand(90)])
        .sort((a,b)=>a[1]-b[1])[0]?.[0]||loc;
    }
    const a=Math.atan2(h/2-loc.y,w/2-loc.x);
    Object.assign(p,loc,{kind:p.next,hp:TANKS[p.next].hp,a,body:a,driveSpeed:0,shield:now+SHIELD,deadUntil:0,
      slow:0,quakeUntil:0,haste:0,frozen:0,venom:null,gasAt:0,pulse:0,activeUntil:0,request:false,rockets:0,rammed:new Set(),reload:0,remaining:0,nextShot:0,ready:now+1400,rethink:0,input:{...idle(),a},tap:false,updated:now});
    this.match.balance(p,now);
    if((this.atlasBots||this.damBots)&&p.bot)p.seen=null;
  }
  select(p,kind,now){
    if(this.opt.mode==='elimination'&&p.out&&!this.match.result&&this.opt.kinds.includes(kind)){
      p.next=p.choice=kind;return true;
    }
    if(p.out||this.match.result||['race','chaos'].includes(this.opt.mode))return false;
    if(p.hp!==0 || p.deadUntil<=now || !this.opt.kinds.includes(kind))return false;
    p.next=p.choice=kind;
    return true;
  }
  control(p,msg,now){
    if(this.match.result||!p.hp||![msg.x,msg.y,msg.a].every(Number.isFinite))return;
    if(p.frozen>now)return;
    if(this.opt.ults&&msg.ult===true&&p.energy>=100)p.request=true;
    p.updated=now;
    p.input={x:clamp(msg.x,-1,1),y:clamp(msg.y,-1,1),a:clamp(msg.a,-Math.PI,Math.PI),range:Number.isFinite(msg.range)?clamp(msg.range,0,800):350,fire:msg.fire===true};
    if(p.input.fire)p.tap=true;
  }
  activate(p,now){
    p.request=false;
    if(!this.opt.ults||p.energy<100||p.activeUntil>now)return;
    const targets=this.players.concat(this.decoys,this.match.bases).filter(q=>q!==p&&!ally(p,q)&&q.hp&&!hidden(q,now))
      .sort((a,b)=>distance(a,p)-distance(b,p));
    if(p.kind===5&&!targets.length)return;
    p.energy=0;
    p.shield=0;
    const u=ULTS[p.kind];
    p.activeUntil=now+u.ms;
    this.events.push(['ult',p.id,p.kind,round(p.x),round(p.y)]);
    switch(p.kind){
      case MIRAGE:this.spawnDecoy(p,now);break;
      case 0:case 20: if(p.reload>now)p.reload=now+(p.reload-now)/u.rate;break;
      case 1:{
        const heal=Math.min(u.heal,p.maxHp-p.hp);
        p.hp+=heal;
        if(heal)this.events.push(['heal',p.id,heal,round(p.x),round(p.y)]);
        break;
      }
      case 2:case 23:p.rammed.clear();break;
      case 4:
        for(let i=0;i<u.count;i++)this.special(p,p.a+(i-(u.count-1)/2)*u.spread,now);
        break;
      case 5:
        p.targets=targets.map(t=>t.id);
        p.rockets=u.count;p.launch=now;break;
      default:cast(this,p,now);
    }
  }
  spawnDecoy(p,now){
    // A hidden player cannot move the flag's public marker with them.
    for(const f of this.match.flags)if(f.carrier===p.id)Object.assign(f,{x:p.x,y:p.y,carrier:0,drop:now+15000});
    const radius=TANKS[MIRAGE].radius,heading=p.body;
    const directions=[.76,-.76,1.57,-1.57,0,Math.PI].map(delta=>heading+delta);
    const open=a=>clearPath(this.map,p,{x:p.x+Math.cos(a)*110,y:p.y+Math.sin(a)*110},radius,false);
    const route=directions.find(open)??heading;
    this.decoys=this.decoys.filter(d=>d.owner!==p);
    this.decoys.push({id:this.nextId++,owner:p,kind:MIRAGE,name:p.name,team:p.team,skin:p.skin,
      hp:p.hp,maxHp:p.maxHp,x:p.x,y:p.y,body:heading,a:p.a,route,until:p.activeUntil,shield:0,
      driveSpeed:Math.max(p.driveSpeed,TANKS[MIRAGE].speed*.62)});
  }
  updateDecoys(now,dt){
    this.decoys=this.decoys.filter(d=>d.until>now&&d.hp>0);
    for(const d of this.decoys){
      move(this.map,d,Math.cos(d.route),Math.sin(d.route),dt,[]);
      d.a=turnTurret(d.a,d.route,MIRAGE,dt);
    }
  }
  breakDecoy(d,now){
    if(!d.owner||!this.decoys.includes(d)||!d.hp||d.until<=now)return false;
    d.hp=0;this.events.push(['decoyPop',round(d.x),round(d.y)]);
    return true;
  }
  special(p,a,now,target){
    const u=ULTS[p.kind],speed=u.velocity;
    this.bullets.push({id:this.nextId++,owner:p,kind:p.kind,special:true,target,
      x:p.x,y:p.y,vx:speed*Math.cos(a),vy:speed*Math.sin(a),
      damage:u.damage,until:now+u.life});
  }
  aura(p,kind,now){
    return this.players.some(q=>q.kind===kind&&q.hp&&q.activeUntil>now&&
      (q===p||ally(p,q))&&distance(q,p)<=ULTS[kind].radius);
  }
  hurt(p,owner,damage,now,x=round(p.x),y=round(p.y),weapon=owner.kind){
    if(this.match.result||ally(p,owner)||!p.hp||p.shield>now)return;
    if(p.kind===MIRAGE&&p.owner){this.breakDecoy(p,now);return}
    const bonus=owner.boost?.power||0;
    damage=Math.round(damage*(1+.18*bonus)*(owner.boss?1.35:1));
    if(p.base){
      if(owner.byTank)(owner.byTank[weapon]??=[0,0,0])[2]+=Math.min(p.hp,damage);
      owner.damage+=Math.min(p.hp,damage);p.hp=Math.max(0,p.hp-damage);
      this.events.push(['hit',x,y,damage,p.id,owner.id]);return;
    }
    const armor=p.activeUntil>now?ULTS[p.kind].resist??0:0;
    const resist=Math.max(armor,this.aura(p,24,now)?ULTS[24].resist:0);
    const amount=Math.min(p.hp,Math.round(damage*(100-resist)/100));
    if(!amount)return;
    p.hp-=amount;
    if(p.bot&&this.damBots)this.damBots.damaged(p,amount,!p.hp,now);
    if(p.bot&&this.atlasBots)this.atlasBots.damage(p,amount,!p.hp,now);
    owner.damage=(owner.damage||0)+amount;
    if(owner.byTank)(owner.byTank[weapon]??=[0,0,0])[2]+=amount;
    if(owner.id&&!owner.base)gain(owner,amount*.2);
    gain(p,amount*.1);
    this.events.push(['hit',x,y,amount,p.id,owner.id]);
    if(!p.hp){
      p.streak=p.combo=0;p.lastKill=null;
      if(owner.id&&!owner.base&&owner!==p){
        if(owner.byTank)(owner.byTank[weapon]??=[0,0,0])[0]++;
        owner.kills++;gain(owner,15);
        if(settings.streaks&&owner.hp>0){
          owner.combo=owner.lastKill!==null&&now-owner.lastKill<=settings.comboMs?owner.combo+1:1;
          owner.lastKill=now;
          owner.streak++;
          const milestone=owner.streak===settings.unstoppable;
          if(owner.combo>=2||milestone)this.events.push(['streak',owner.id,owner.name,owner.combo,owner.streak,milestone]);
        }
      }
      if(p.bot&&this.opt.mode!=='race')p.next=this.opt.kinds[rand(this.opt.kinds.length)];
      (p.byTank[p.kind]??=[0,0,0])[1]++;p.deaths++;p.deadUntil=now+this.opt.respawn;
      this.match.kill(p,owner,now,weapon);
      p.energy/=2;p.activeUntil=0;p.rockets=0;
      p.input=idle();p.tap=p.request=false;
      this.events.push(['out',p.id,owner.id,round(p.x),round(p.y),p.name,owner.name]);
    }
  }
  fire(p,now){
    const ambush=p.kind===3&&hidden(p,now),u=p.activeUntil>now?ULTS[p.kind]:null;
    if(ambush)p.activeUntil=0;
    const spec=TANKS[p.kind],co=Math.cos(p.a),si=Math.sin(p.a);
    p.shield=0;
    if(!p.remaining){
      p.reload=now+spec.reload*(p.commander===2?.95:1)/(u?.rate??1)*(p.bot?[1.85,1.32,1][this.opt.level]:1)*(this.opt.mode==='chaos'?.5:1);
      p.remaining=spec.burst;
      p.nextShot=now;
    }
    p.remaining--;
    p.nextShot+=spec.burstGap/(u?.rate??1);
    // The renderer and server share the same lateral offsets and angle deltas.
    if(!launch(this,p,now))for(const [off,delta] of spec.volley){
      const direction=p.a+delta;
      this.bullets.push({id:this.nextId++,x:p.x-off*si,y:p.y+off*co,
        vx:Math.cos(direction)*spec.velocity,vy:Math.sin(direction)*spec.velocity,
        owner:p,kind:p.kind,life:p.deaths,bounces:p.kind===10?2:0,drain:p.kind===8?(u?u.drain/100:.25):0,
        damage:Math.round(spec.damage*(p.kind===10?1:u?.power??1)/(spec.volley.length*spec.burst)),until:now+(p.kind===9?1100:p.kind===10?2300:1600)});
    }
    this.events.push(['fire',p.id,round(p.x),round(p.y),p.a,p.kind]);
  }
  // A short substep also catches impacts close to a corner or after a slow frame.
  advance(b,now,dt){
    const ignite=()=>{
      if(b.special&&b.kind===4)this.zones.push({x:round(b.x),y:round(b.y),owner:b.owner,until:now+ULTS[4].linger,next:now+ULTS[4].interval});
    };
    if(now>=b.until){if(b.kind===9)grenade(this,b,now);ignite();return false}
    if(b.target){
      const t=this.players.concat(this.decoys,this.match.bases).find(p=>p.id===b.target&&p.hp&&!hidden(p,now));
      if(!t)b.target=null;
      else{
        const a=rotateToward(Math.atan2(b.vy,b.vx),Math.atan2(t.y-b.y,t.x-b.x),ULTS[5].guidance,dt);
        b.vx=ULTS[5].velocity*Math.cos(a);b.vy=ULTS[5].velocity*Math.sin(a);
      }
    }
    const sub=Math.max(1,Math.ceil(Math.hypot(b.vx,b.vy)*dt/8));
    for(let n=0;n<sub;n++){
      const ox=b.x,oy=b.y;
      b.x+=b.vx*dt/sub;
      b.y+=b.vy*dt/sub;
      const x=round(b.x),y=round(b.y);
      if(touches(this.map,b.x,b.y,5,true)){
        this.match.hitCover(b.x,b.y,b.vx,b.vy);
        if(b.bounces>0){
          const bx=touches(this.map,b.x,oy,5,true),by=touches(this.map,ox,b.y,5,true);
          if(bx||!by)b.vx*=-1;
          if(by||!bx)b.vy*=-1;
          b.bounces--;b.x=ox;b.y=oy;
          this.events.push(['reflect',x,y,18]);continue;
        }
        if(b.kind===9){b.x=ox;b.y=oy;grenade(this,b,now)}
        ignite();this.events.push(['pop',x,y,b.kind]);
        return false;
      }
      // Turn an incoming round tangent to the field once, preserving its
      // speed, damage and owner. A missile loses its lock on deflection.
      for(const p of this.players){
        if(p.kind!==13||!p.hp||p.activeUntil<=now||p===b.owner||ally(p,b.owner)||b.diverted?.has(p.id))continue;
        const dx=b.x-p.x,dy=b.y-p.y,r=Math.hypot(dx,dy);
        if(!r||r>ULTS[13].radius||dx*b.vx+dy*b.vy>=0||!clearPath(this.map,p,b,1,true))continue;
        const spin=dx*b.vy-dy*b.vx<0?-1:1;
        const speed=spin*Math.hypot(b.vx,b.vy)/r;
        b.vx=-dy*speed;b.vy=dx*speed;b.target=null;
        (b.diverted??=new Set()).add(p.id);
        this.events.push(['reflect',x,y,20]);
        break;
      }
      if(this.match.contact(b,now))return false;
      const decoy=this.decoys.find(d=>d.hp&&d.owner!==b.owner&&!ally(d,b.owner)&&distance(d,b)<=TANKS[MIRAGE].radius+5);
      if(decoy&&this.breakDecoy(decoy,now))return false;
      for(const p of this.players){
        if(p.hp<=0||ally(p,b.owner)||p===b.owner||distance(p,b)>TANKS[p.kind].radius+5)continue;
        if(b.pierced?.has(p.id))continue;
        if(impact(this,b,p,now))return true;
        if(b.pierced){b.pierced.add(p.id);continue}
        ignite();return false;
      }
    }
    return true;
  }
  tick(now,dt){
    this.now=now;
    if(!this.match.before(now))return;
    for(const p of this.players){
      if(p.hp===0) {
        if(!p.out&&now>=p.deadUntil)this.spawn(p,now);
        continue;
      }
      if(p.frozen>now){gain(p,.5*dt);continue}
      if(p.bot)think(this,p,now);
      else if(now-p.updated>420)p.input={...idle(),a:p.a};
      const {x,y,a,fire}=p.input;
      if(p.request)this.activate(p,now);
      else gain(p,.5*dt);
      const active=p.activeUntil>now;
      if(active)pulse(this,p,now);
      p.a=turnTurret(p.a,a,p.kind,dt*(active&&p.kind===0?ULTS[0].turret:1));
      if(active&&(p.kind===2||p.kind===23)&&(x||y||p.driveSpeed)){
        for(const q of this.players){
          if(q===p||ally(p,q)||!q.hp||q.shield>now||p.rammed.has(q.id))continue;
          const dx=q.x-p.x,dy=q.y-p.y;
          if(dx*Math.cos(p.body)+dy*Math.sin(p.body)>0&&
            distance(p,q)<=TANKS[q.kind].radius+TANKS[p.kind].radius+Math.max(1,p.driveSpeed*dt)){
            p.rammed.add(q.id);this.hurt(q,p,ULTS[p.kind].damage,now,q.x,q.y,p.kind);
          }
        }
      }
      p.moon=this.opt.modifier==="moon";p.haste=this.aura(p,19,now)?ULTS[19].speed:0;
      p.slowFactor=p.quakeUntil>now?1-ULTS[16].slow/100:.7;
      move(this.map,p,x,y,dt,this.players,active,p.slow>now);
      while(p.rockets&&now>=p.launch){
        const id=p.targets[(ULTS[5].count-p.rockets)%p.targets.length];
        const target=this.players.concat(this.decoys,this.match.bases).find(q=>q.id===id&&q.hp&&!hidden(q,now));
        const angle=target?Math.atan2(target.y-p.y,target.x-p.x):p.a;
        this.special(p,angle+(p.rockets%2?.32:-.32),now,target?.id);
        p.launch+=ULTS[5].interval;p.rockets--;
      }
      // Bots hold fire until aligned. Players can fire during a turn.
      // A tap commits the burst. Re-sample position and turret for each round.
      if(p.remaining){
        if(now>=p.nextShot)this.fire(p,now);
      }else if((fire||p.tap)&&now>=p.reload&&(!p.bot||Math.cos(a-p.a)>=Math.cos(.08)))this.fire(p,now);
      p.tap=false;
      const max=p.maxHp;
      if(this.opt.heals&&p.hp<max) this.map.heals.forEach((h,i)=>{
        if(this.healAt[i]<=now && distance(h,p)<TANKS[p.kind].radius+12){
          const heal=Math.min(p.commander===3?60:45,max-p.hp);
          p.hp+=heal;gain(p,5);
          this.healAt[i]=now+12500;
          this.events.push(['heal',p.id,heal,round(p.x),round(p.y)]);
        }
      });
    }
    this.updateDecoys(now,dt);
    fields(this,now);
    // Overlapping flames from the same salvo never multiply the burn rate.
    for(const z of this.zones){
      if(now<z.next||z.next>z.until)continue;
      z.next+=ULTS[4].interval;
      for(const q of this.players){
        if(q===z.owner||ally(q,z.owner)||!q.hp||distance(z,q)>ULTS[4].radius||q.burnUntil>z.next-ULTS[4].interval||!clearPath(this.map,z,q,1,true))continue;
        this.hurt(q,z.owner,ULTS[4].burn,now,q.x,q.y,4);q.burnUntil=z.next;
      }
    }
    this.zones=this.zones.filter(z=>z.until>now);
    this.bullets=this.bullets.filter(b=>this.advance(b,now,dt));
    this.match.after(now,dt);
    if(this.opt.mode==='duel'&&this.players.some(p=>!p.hp)){this.bullets=[];this.fields=[];this.zones=[]}
  }
  snapshot(now){
    const left=t=>Math.max(0,Math.ceil(t-now));
    const state={type:'state',match:this.match.state(now),t:round(now),heals:this.healAt.map(t=>this.opt.heals&&t<=now),
      players:this.players.map(p=>({id:p.id,kind:p.kind,next:p.next,name:p.name,bot:p.bot,
        x:round(p.x),y:round(p.y),a:+p.a.toFixed(3),body:+p.body.toFixed(3),
        skin:p.skin,trail:p.trail,flare:p.flare,team:p.team,damage:p.damage,points:Math.floor(p.points),boss:p.boss,upgrade:p.upgrade,out:p.out,maxHp:p.maxHp,boost:p.boost,
        frozen:left(p.frozen),slow:left(p.slow),poison:!!p.venom,energy:this.opt.ults?Math.floor(p.energy):0,active:left(p.activeUntil),hp:p.hp,kills:p.kills,deaths:p.deaths,shield:left(p.shield),wait:left(p.deadUntil),reload:left(p.reload)})),
      fields:this.fields.map(f=>[f.type,round(f.x),round(f.y),f.radius,left(f.at),left(f.until),f.owner.id]),
      zones:this.zones.map(z=>[z.x,z.y,left(z.until)]),
      bullets:this.bullets.map(b=>[b.id,round(b.x),round(b.y),b.kind,round(b.vx),round(b.vy),!!b.special]),
      ...(this.decoys.some(d=>d.hp&&d.until>now)?{decoys:this.decoys.filter(d=>d.hp&&d.until>now).map(d=>({
        id:d.id,ownerId:d.owner.id,kind:d.kind,name:d.name,team:d.team,skin:d.skin,x:round(d.x),y:round(d.y),
        a:+d.a.toFixed(3),body:+d.body.toFixed(3),hp:d.hp,maxHp:d.maxHp,shield:0}))}:{}),
      events:this.events};
    this.events=[];
    return state;
  }
}
