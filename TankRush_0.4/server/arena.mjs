import { TANKS, MAPS, CELL, COLS, ROWS, RESPAWN, SHIELD, MAX_PLAYERS,
  center, cellOf, distance, clamp, touches, move, validTank, turnTurret } from '../shared/rules.mjs';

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
  const start=cellOf(bot.x,bot.y),end=cellOf(goal.x,goal.y);
  const via=new Int16Array(COLS*ROWS).fill(-1);
  via[start]=start;
  const queue=[start];
  for(let n=0;n<queue.length && via[end]===-1;n++) {
    for(const next of map.exits[queue[n]]) if(via[next]===-1){
      via[next]=queue[n];
      queue.push(next);
    }
  }
  if(via[end]===-1)return center(start);
  const route=[];
  for(let i=end;i!==start;i=via[i])route.push(center(i));
  for(const point of route.slice(-4)){
    if(clearPath(map,bot,point,TANKS[bot.kind].radius+0.1,false))return point;
  }
  return center(start);
}

function think(room,bot,now){
  if(now<bot.rethink) return;
  bot.rethink=now+125+rand(85);
  const targets=room.players.filter(t=>t!==bot&&t.hp>0).sort((a,b)=>distance(a,bot)-distance(b,bot));
  if(!targets.length){
    bot.input=idle();
    return;
  }
  const visible=targets.find(t=>distance(t,bot)<645 && clearPath(room.map,bot,t,6,true));
  const enemy=visible||targets[0],d=distance(enemy,bot);
  const dx=enemy.x-bot.x,dy=enemy.y-bot.y;
  const error=.16*Math.sin(now*.003+bot.id*14)+.05*(Math.random()-.5);
  const aim=Math.atan2(dy,dx)+error;
  const fire=!!visible && now>=bot.ready && now>=enemy.shield;
  const health=room.map.heals.find((h,i)=>bot.hp<TANKS[bot.kind].hp*.35 &&
    room.healAt[i]<=now && distance(bot,h)<325);
  if(visible && d<360 && !health){
    const side=Math.sin(now*.002+bot.id)>.2?.48:-.48;
    const preferred=TANKS[bot.kind].preferredDistance??205;
    const towards=d<preferred-55?-.55:d>preferred+55?.5:0;
    bot.input={x:(dx*towards-dy*side)/d,y:(dy*towards+dx*side)/d,a:aim,fire};
  } else {
    const p=waypoint(room.map,bot,health||enemy);
    const len=Math.max(distance(bot,p),1);
    bot.input={x:(p.x-bot.x)/len*.8,y:(p.y-bot.y)/len*.8,a:aim,fire};
  }
}

export class Arena {
  constructor(code,mapId,isPrivate=false) {
    this.code=code;
    this.mapId=mapId;
    this.map=MAPS[mapId];
    this.private=isPrivate;
    this.players=[];
    this.bullets=[];
    this.events=[];
    this.healAt=this.map.heals.map(()=>0);
    this.nextId=1;
  }
  get humans(){return this.players.filter(p=>!p.bot).length}
  addBots(count,now){
    for(let i=0;i<count;i++) this.add(botNames[i],(i+1)%TANKS.length,now,true);
  }
  add(name,kind,now,bot=false){
    if(this.players.length>=MAX_PLAYERS) {
      const extra=this.players.find(p=>p.bot);
      if(!extra||bot)return null;
      this.remove(extra);
    }
    const player={id:this.nextId++,name,kind,next:kind,kills:0,deaths:0,bot};
    this.players.push(player);
    this.spawn(player,now);
    return player;
  }
  remove(p){
    this.players=this.players.filter(o=>o!==p);
    this.bullets=this.bullets.filter(b=>b.owner!==p);
  }
  spawn(p,now) {
    // Sample points far from active players, with room to maneuver at the edges.
    const choices=this.map.open;
    let best=-Infinity, loc;
    const others=this.players.filter(q=>q!==p && q.hp>0);
    const offset=rand(choices.length);
    for(let k=0;k<choices.length;k++){
      const i=choices[(offset+k)%choices.length],point=center(i);
      const separation=others.reduce((v,q)=>Math.min(v,distance(point,q)),680);
      if(separation<2*CELL)continue;
      const wall=i%COLS===0||i%COLS===COLS-1||i<COLS||i>=(ROWS-1)*COLS;
      const score=separation+rand(135)-(wall?240:0)+(this.map.exits[i].length-4)*32;
      if(score>best){best=score;loc=point}
    }
    const a=Math.atan2(ROWS*CELL/2-loc.y,COLS*CELL/2-loc.x);
    Object.assign(p,loc,{kind:p.next,hp:TANKS[p.next].hp,a,body:a,driveSpeed:0,shield:now+SHIELD,deadUntil:0,
      reload:0,remaining:0,nextShot:0,ready:now+1400,rethink:0,input:{...idle(),a},tap:false,updated:now});
  }
  select(p,kind,now){
    if(p.hp!==0 || p.deadUntil<=now || !validTank(kind))return false;
    p.next=kind;
    return true;
  }
  control(p,msg,now){
    if(!p.hp||![msg.x,msg.y,msg.a].every(Number.isFinite))return;
    p.updated=now;
    p.input={x:clamp(msg.x,-1,1),y:clamp(msg.y,-1,1),a:clamp(msg.a,-Math.PI,Math.PI),fire:msg.fire===true};
    if(p.input.fire)p.tap=true;
  }
  fire(p,now){
    const spec=TANKS[p.kind],co=Math.cos(p.a),si=Math.sin(p.a);
    p.shield=0;
    if(!p.remaining){
      p.reload=now+spec.reload*(p.bot?1.32:1);
      p.remaining=spec.burst;
      p.nextShot=now;
    }
    p.remaining--;
    p.nextShot+=spec.burstGap;
    // The renderer and server share the same lateral offsets and angle deltas.
    for(const [off,delta] of spec.volley){
      const direction=p.a+delta;
      this.bullets.push({id:this.nextId++,x:p.x-off*si,y:p.y+off*co,
        vx:Math.cos(direction)*spec.velocity,vy:Math.sin(direction)*spec.velocity,
        owner:p,kind:p.kind,damage:spec.damage/(spec.volley.length*spec.burst),until:now+1600});
    }
    this.events.push(['fire',p.id,round(p.x),round(p.y),p.a,p.kind]);
  }
  // A short substep also catches impacts close to a corner or after a slow frame.
  advance(b,now,dt){
    if(now>=b.until)return false;
    const sub=Math.max(1,Math.ceil(TANKS[b.kind].velocity*dt/8));
    for(let n=0;n<sub;n++){
      b.x+=b.vx*dt/sub;
      b.y+=b.vy*dt/sub;
      const x=round(b.x),y=round(b.y);
      if(touches(this.map,b.x,b.y,5,true)){
        this.events.push(['pop',x,y,b.kind]);
        return false;
      }
      for(const p of this.players){
        if(p.hp<=0||p===b.owner||distance(p,b)>TANKS[p.kind].radius+5)continue;
        if(p.shield>now){
          this.events.push(['pop',x,y,3]);
          return false;
        }
        p.hp=Math.max(0,p.hp-b.damage);
        this.events.push(['hit',x,y,b.damage,p.id,b.owner.id]);
        if(p.hp===0){
          b.owner.kills++;
          p.deaths++;
          p.deadUntil=now+RESPAWN;
          p.input=idle();
          p.tap=false;
          this.events.push(['out',p.id,b.owner.id,round(p.x),round(p.y),p.name,b.owner.name]);
        }
        return false;
      }
    }
    return true;
  }
  tick(now,dt){
    for(const p of this.players){
      if(p.hp===0) {
        if(now>=p.deadUntil)this.spawn(p,now);
        continue;
      }
      if(p.bot)think(this,p,now);
      else if(now-p.updated>420)p.input={...idle(),a:p.a};
      const {x,y,a,fire}=p.input;
      p.a=turnTurret(p.a,a,p.kind,dt);
      move(this.map,p,x,y,dt,this.players);
      // Bots hold fire until aligned. Players can fire during a turn.
      // A tap commits the burst. Re-sample position and turret for each round.
      if(p.remaining){
        if(now>=p.nextShot)this.fire(p,now);
      }else if((fire||p.tap)&&now>=p.reload&&(!p.bot||Math.cos(a-p.a)>=Math.cos(.08)))this.fire(p,now);
      p.tap=false;
      const max=TANKS[p.kind].hp;
      if(p.hp<max) this.map.heals.forEach((h,i)=>{
        if(this.healAt[i]<=now && distance(h,p)<TANKS[p.kind].radius+12){
          const gain=Math.min(45,max-p.hp);
          p.hp+=gain;
          this.healAt[i]=now+12500;
          this.events.push(['heal',p.id,gain,round(p.x),round(p.y)]);
        }
      });
    }
    this.bullets=this.bullets.filter(b=>this.advance(b,now,dt));
  }
  snapshot(now){
    const left=t=>Math.max(0,Math.ceil(t-now));
    const state={type:'state',t:round(now),heals:this.healAt.map(t=>t<=now),
      players:this.players.map(p=>({id:p.id,kind:p.kind,next:p.next,name:p.name,bot:p.bot,
        x:round(p.x),y:round(p.y),a:+p.a.toFixed(3),body:+p.body.toFixed(3),
        hp:p.hp,kills:p.kills,deaths:p.deaths,shield:left(p.shield),wait:left(p.deadUntil),reload:left(p.reload)})),
      bullets:this.bullets.map(b=>[b.id,round(b.x),round(b.y),b.kind,round(b.vx),round(b.vy)]),
      events:this.events};
    this.events=[];
    return state;
  }
}
