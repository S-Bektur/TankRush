import { W,H,TANKS,clamp,distance,touches } from '../shared/rules.mjs';

import {ally} from '../shared/modes.mjs';
const polar=(p,a,d)=>({x:p.x+d*Math.cos(a),y:p.y+d*Math.sin(a)});
const near=(room,p,r)=>room.players.concat(room.match.bases).filter(q=>q.hp&&distance(p,q)<=r);
const visible=(q,now)=>q.shield<=now&&!(q.kind===3&&q.activeUntil>now);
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
  const count=ult?15:1;
  for(let i=0;i<count;i++){
    const point=polar(target,i*2.4,39*Math.sqrt(i));
    const at=now+800+i*155;
    room.fields.push({type:'shell',owner:p,x:clamp(point.x,10,W-10),y:clamp(point.y,10,H-10),
      radius:ult?65:83,damage:ult?32:TANKS[12].damage,at,until:at});
  }
}
function shock(room,p,now,storm){
  let from=p;
  const seen=new Set([p]);
  const end=polar(p,p.a,430);
  for(let i=0;i<(storm?1:3);i++){
    const hit=near(room,from,storm?360:i?215:430).filter(q=>{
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
    room.hurt(hit,p,storm?17:Math.round(TANKS[7].damage*.75**i),now,hit.x,hit.y,7);
    seen.add(hit);from=hit;
  }
}
export function cast(room,p,now){
  switch(p.kind){
    case 6:
      event(room,'frost',p,235);
      for(const q of near(room,p,235))if(q!==p&&!q.base&&!ally(p,q)&&q.shield<=now&&clear(room,p,q)){
        q.frozen=now+3000;q.driveSpeed=0;q.tap=q.request=false;
      }
      break;
    case 7:case 11:p.pulse=now;break;
    case 9:
      for(let i=0;i<12;i++){
        // Pull blocked placements inward, turning toward a free lane at corners.
        for(let n=0;n<144;n++){
          const a=i*Math.PI/6+Math.floor(n/6)*.262;
          const m=polar(p,a,145-(n%6)*20);
          if(touches(room.map,m.x,m.y,9)||!clear(room,p,m)||
            room.fields.some(f=>f.type==='mine'&&distance(f,m)<24))continue;
          room.fields.push({...m,type:'mine',owner:p,radius:54,at:now+700,until:now+25000});
          break;
        }
      }
      break;
    case 14:
      for(let i=0;i<16;i++){
        const angle=p.a+i*Math.PI/8;
        room.bullets.push({owner:p,id:room.nextId++,kind:14,x:p.x,y:p.y,damage:18,until:now+950,
          vx:760*Math.cos(angle),vy:760*Math.sin(angle)});
      }
      event(room,'flurry',p,105);break;
    case 15:
      for(const q of near(room,p,245)){
        if(q.base||(q!==p&&!ally(q,p)))continue;
        const amount=Math.min(55,q.maxHp-q.hp);
        if(amount>0){q.hp+=amount;room.events.push(['heal',q.id,amount,Math.round(q.x),Math.round(q.y)])}
      }
      event(room,'repair',p,245);break;
    case 16:
      for(const q of near(room,p,205)){
        if(q===p||q.base||ally(q,p)||q.shield>now||!clear(room,p,q))continue;
        room.hurt(q,p,45,now,q.x,q.y,16);
        if(q.hp)q.slow=Math.max(q.slow,now+3000);
      }
      event(room,'quake',p,205);break;
    case 12:mortar(room,p,now,true);break;
  }
}
export function pulse(room,p,now){
  if(now<p.pulse)return;
  if(p.kind===7){shock(room,p,now,true);p.pulse+=1000}
  if(p.kind===11){
    room.fields.push({type:'gas',x:p.x,y:p.y,owner:p,radius:60,until:now+3000,at:now});
    p.pulse+=250;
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
        blast(room,f,f.owner,f.radius,45,now);return false;
      }
      if(q.gasAt<=now){room.hurt(q,f.owner,8,now,q.x,q.y,11);q.gasAt=now+500}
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
    const a=Math.atan2(b.owner.y-p.y,b.owner.x-p.x),v=Math.hypot(b.vx,b.vy);
    b.vx=v*Math.cos(a);b.vy=v*Math.sin(a);b.target=null;b.owner=p;b.drain=0;
    event(room,'reflect',b,25);return true;
  }
  if(b.kind===9){grenade(room,b,now);return false}
  if(p.shield>now){event(room,'pop',b,3);return false}
  const hp=p.hp;
  room.hurt(p,b.owner,b.damage,now,Math.round(b.x),Math.round(b.y),b.kind);
  if(b.kind===6&&p.hp)p.slow=now+2000;
  if(b.kind===11&&p.hp)p.venom={owner:b.owner,next:p.venom?.next??now+1000,until:now+4000};
  if(b.drain&&b.owner.hp&&b.owner.kind===8&&b.life===b.owner.deaths){
    const t=b.owner,amount=Math.min(t.maxHp-t.hp,Math.round((hp-p.hp)*b.drain));
    if(amount){t.hp+=amount;room.events.push(['heal',t.id,amount,t.x,t.y])}
  }
  return false;
}
