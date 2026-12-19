import { W,H,ULTS,TANKS,clamp,distance,touches,cloaked } from '../shared/rules.mjs';

import {ally} from '../shared/modes.mjs';
const polar=(p,a,d)=>({x:p.x+d*Math.cos(a),y:p.y+d*Math.sin(a)});
const near=(room,p,r)=>room.players.concat(room.match.bases,room.decoys).filter(q=>q.hp&&distance(p,q)<=r);
const visible=(q,now)=>q.shield<=now&&!cloaked(q,now);
function clear(room,a,b){
  const n=Math.ceil(distance(a,b)/7);
  for(let i=1;i<n;i++)if(touches(room.map,a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n,1,true))return false;
  return true;
}
function event(room,type,p,r){
  room.events.push([type,Math.round(p.x),Math.round(p.y),r]);
}
function blast(room,p,owner,r,damage,now,through=false,weapon=9){
  event(room,'blast',p,r);
  for(const q of near(room,p,r)){
    if(q!==owner&&(through||clear(room,p,q)))room.hurt(q,owner,damage,now,q.x,q.y,weapon);
  }
}
export function mortar(room,p,now,ult){
  const target=polar(p,p.input.a,p.input.range??350);
  const u=ULTS[12],count=ult?u.count:1;
  for(let i=0;i<count;i++){
    const point=polar(target,i*2.4,u.spacing*Math.sqrt(i));
    const at=now+(ult?u.delay+i*u.interval:800);
    room.fields.push({type:'shell',owner:p,x:clamp(point.x,10,room.map.w-10),y:clamp(point.y,10,room.map.h-10),
      radius:ult?u.radius:83,damage:ult?u.damage:TANKS[12].damage,at,until:at});
  }
}
function shock(room,p,now,storm){
  let from=p;
  const seen=new Set([p]);
  const end=polar(p,p.a,430);
  for(let i=0;i<(storm?1:3);i++){
    const hit=near(room,from,storm?ULTS[7].radius:i?215:430).filter(q=>{
      if(ally(p,q)||seen.has(q)||!visible(q,now)||!clear(room,from,q))return false;
      if(i||storm)return true;
      const a=Math.atan2(q.y-p.y,q.x-p.x)-p.a;
      return Math.cos(a)>0&&Math.abs(Math.sin(a)*distance(p,q))<=TANKS[q.kind].radius+10;
    }).sort((a,b)=>distance(a,from)-distance(b,from))[0];
    if(!hit){
      if(!i&&!storm){
        for(let d=5;d<430;d+=5){
          const x=polar(p,p.a,d);
          if(touches(room.map,x.x,x.y,2,true)){Object.assign(end,x);break}
        }
        room.events.push(['arc',p.x,p.y,end.x,end.y]);
      }
      break;
    }
    room.events.push(['arc',from.x,from.y,hit.x,hit.y]);
    room.hurt(hit,p,storm?ULTS[7].damage:Math.round(TANKS[7].damage*.75**i),now,hit.x,hit.y,7);
    seen.add(hit);from=hit;
  }
}
// Knockback and gravity stop at obstacles and occupied positions.
function displace(room,p,q,amount){
  const d=distance(p,q);
  if(!d)return;
  const r=TANKS[q.kind].radius,dx=(q.x-p.x)/d,dy=(q.y-p.y)/d;
  for(let left=Math.abs(amount);left>0;left-=4){
    const step=Math.sign(amount)*Math.min(4,left),x=q.x+dx*step,y=q.y+dy*step;
    if(touches(room.map,x,y,r)||room.players.some(t=>t!==q&&t.hp&&distance(t,{x,y})<r+TANKS[t.kind].radius))break;
    q.x=x;q.y=y;
  }
}
function wave(room,p,now){
  const kind=p.kind,u=ULTS[kind];
  for(const q of room.players){
    if(p.kind!==kind)break;
    if(q===p||!q.hp||ally(q,p)||q.shield>now||distance(p,q)>u.radius||!clear(room,p,q))continue;
    room.hurt(q,p,u.damage,now,q.x,q.y,p.kind);
    if(!q.hp)continue;
    if(kind===17)q.energy=Math.max(0,q.energy-u.steal);
    if(u.force)displace(room,p,q,p.kind===25?-u.force:u.force);
  }
}
export function cast(room,p,now){
  const u=ULTS[p.kind];
  switch(p.kind){
    case 6:
      event(room,'frost',p,u.radius);
      for(const q of near(room,p,u.radius))if(q!==p&&!q.base&&!ally(p,q)&&q.shield<=now&&clear(room,p,q)){
        q.frozen=now+u.ms;q.driveSpeed=0;q.tap=q.request=false;
      }
      break;
    case 7:case 11:case 13:case 25:p.pulse=now;break;
    case 9:
      for(let i=0;i<u.count;i++){
        // Pull blocked placements inward, turning toward a free lane at corners.
        for(let n=0;n<144;n++){
          const a=i*2*Math.PI/u.count+Math.floor(n/6)*.262;
          const m=polar(p,a,u.range*(1-(n%6)*20/145));
          if(touches(room.map,m.x,m.y,9)||!clear(room,p,m)||
            room.fields.some(f=>f.type==='mine'&&distance(f,m)<24))continue;
          room.fields.push({...m,type:'mine',owner:p,radius:u.radius,at:now+u.delay,until:now+u.linger});
          break;
        }
      }
      break;
    case 17:case 21:
      wave(room,p,now);event(room,p.kind===17?'frost':'quake',p,u.radius);break;
    case 18:case 22:case 14:
      for(let i=0;i<(u.count??1);i++){
        const angle=p.a+(p.kind===14?i*2*Math.PI/u.count:p.kind===22?(i-(u.count-1)/2)*u.spread:0);
        room.bullets.push({owner:p,id:room.nextId++,kind:p.kind,x:p.x,y:p.y,damage:u.damage,until:now+u.life,pierced:p.kind===18?new Set():null,
          vx:u.velocity*Math.cos(angle),vy:u.velocity*Math.sin(angle)});
      }
      event(room,'flurry',p,105);break;
    case 15:
      for(const q of near(room,p,u.radius)){
        if(q.base||q.owner||(q!==p&&!ally(q,p)))continue;
        const amount=Math.min(u.heal,q.maxHp-q.hp);
        if(amount>0){q.hp+=amount;room.events.push(['heal',q.id,amount,Math.round(q.x),Math.round(q.y)])}
      }
      event(room,'repair',p,u.radius);break;
    case 16:
      for(const q of near(room,p,u.radius)){
        if(q===p||q.base||ally(q,p)||q.shield>now||!clear(room,p,q))continue;
        room.hurt(q,p,u.damage,now,q.x,q.y,16);
        if(q.hp){q.quakeUntil=now+u.duration;q.slow=Math.max(q.slow,q.quakeUntil)}
      }
      event(room,'quake',p,u.radius);break;
    case 12:mortar(room,p,now,true);break;
  }
}
export function pulse(room,p,now){
  if(now<p.pulse)return;
  const u=ULTS[p.kind];
  if(p.kind===13||p.kind===25){
    wave(room,p,now);
    p.pulse+=u.interval;
  }
  if(p.kind===7){shock(room,p,now,true);p.pulse+=u.interval}
  if(p.kind===11){
    room.fields.push({type:'gas',x:p.x,y:p.y,owner:p,radius:u.radius,until:now+u.linger,at:now});
    p.pulse+=u.gap;
  }
}
export function fields(room,now){
  room.fields=room.fields.filter(f=>{
    if(f.type==='shell'){
      if(now<f.at)return true;
      blast(room,f,f.owner,f.radius,f.damage,now,true,12);return false;
    }
    if(now>=f.until)return false;
    if(now<f.at)return true;
    for(const q of near(room,f,f.radius)){
      if(q===f.owner||ally(q,f.owner)||q.shield>now||!clear(room,f,q))continue;
      if(f.type==='mine'){
        if(distance(f,q)>TANKS[q.kind].radius+10)continue;
        blast(room,f,f.owner,f.radius,ULTS[9].damage,now);return false;
      }
      if(q.gasAt<=now){room.hurt(q,f.owner,ULTS[11].damage,now,q.x,q.y,11);q.gasAt=now+ULTS[11].interval}
    }
    return true;
  });
  for(const q of room.players){
    if(q.hp&&q.venom&&now>=q.venom.next){
      room.hurt(q,q.venom.owner,5,now,q.x,q.y,11);
      q.venom.next+=1000;
      if(q.venom.next>q.venom.until)q.venom=null;
    }
  }
}
export function launch(room,p,now){
  if(p.kind===7){shock(room,p,now,false);return true}
  if(p.kind===12){mortar(room,p,now,false);return true}
  return false;
}
export function grenade(room,b,now){blast(room,b,b.owner,88,b.damage,now)}
export function impact(room,b,p,now){
  if(p.kind===10&&p.activeUntil>now&&p.shield<=now){
    const a=Math.atan2(b.owner.y-p.y,b.owner.x-p.x),v=Math.min(3000,Math.hypot(b.vx,b.vy)*ULTS[10].speedShot);
    b.damage=Math.min(50000,Math.round(b.damage*ULTS[10].power));
    b.vx=v*Math.cos(a);b.vy=v*Math.sin(a);b.target=null;b.owner=p;b.drain=0;
    event(room,'reflect',b,25);return true;
  }
  if(b.kind===9){grenade(room,b,now);return false}
  if(p.shield>now){event(room,'pop',b,3);return false}
  const hp=p.hp;
  room.hurt(p,b.owner,b.damage,now,Math.round(b.x),Math.round(b.y),b.kind);
  if(b.kind===6&&p.hp)p.slow=Math.max(p.slow,now+2000);
  if(b.kind===11&&p.hp)p.venom={owner:b.owner,next:p.venom?.next??now+1000,until:now+4000};
  if(b.drain&&b.owner.hp&&b.owner.kind===8&&b.life===b.owner.deaths){
    const t=b.owner,amount=Math.min(t.maxHp-t.hp,Math.round((hp-p.hp)*b.drain));
    if(amount){t.hp+=amount;room.events.push(['heal',t.id,amount,t.x,t.y])}
  }
  return false;
}
