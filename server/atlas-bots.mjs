import {CELL,TANKS,cellOf,center,clamp,distance,touches} from '../shared/rules.mjs';

// Fictional game bots use the same map collision and visibility as players.
export const SPREAD=Object.freeze([.30,.13,.043]);
export function aimOffset(level,phase,jitter){
  return (Math.sin(phase)*.71+(clamp(jitter,0,1)-.5)*.58)*SPREAD[level];
}
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const across=(origin,a,r)=>({x:origin.x+Math.cos(a)*r,y:origin.y+Math.sin(a)*r});
const health=b=>b.hp/Math.max(b.maxHp,1);
const near=(items,p)=>items.reduce((a,b)=>!a||distance(b,p)<distance(a,p)?b:a,null);

export class AtlasBots{
  constructor(room){this.room=room;this.reset()}
  reset(){
    this.match=this.room.match;
    this.planMemory=new WeakMap();
    this.nav=new WeakMap();
    this.risk=new Map();
    this.roles=new WeakMap();
  }
  sync(){if(this.match!==this.room.match)this.reset()}
  damage(bot,damage,down,now){
    this.sync();
    const key=this.riskKey(bot,bot);
    this.risk.set(key,{n:Math.min(600,this.danger(bot,bot,now)+damage*.8+(down?110:0)),at:now});
    if(this.risk.size>162)this.risk.delete(this.risk.keys().next().value);
    if(down){this.nav.delete(bot);this.planMemory.delete(bot)}
  }
  riskKey(bot,point){return [bot.team||bot.id+2,Math.floor(point.x/240),Math.floor(point.y/240)].join('/')}
  danger(bot,point,now){
    const seen=this.risk.get(this.riskKey(bot,point));
    return seen?Math.max(0,seen.n-(now-seen.at)*.019):0;
  }
  clear(point){
    const m=this.room.map;
    const x=clamp(point.x,CELL/2,m.w-CELL/2),y=clamp(point.y,CELL/2,m.h-CELL/2);
    const i=cellOf(x,y,m.cols);
    if(m.cells[i]===0)return center(i,m.cols);
    for(let reach=1;reach<=4;reach++){
      let nearest=null;
      const row=Math.floor(i/m.cols),col=i%m.cols;
      for(let dr=-reach;dr<=reach;dr++)for(let dc=-reach;dc<=reach;dc++){
        const d=col+dc,r=row+dr;
        if(d<0||r<0||d>=m.cols||r>=m.rows||m.cells[r*m.cols+d])continue;
        const q=center(r*m.cols+d,m.cols);
        if(!nearest||distance(q,{x,y})<distance(nearest,{x,y}))nearest=q;
      }
      if(nearest)return nearest;
    }
    return center(m.open[0],m.cols);
  }
  covered(bot,incident,now,{radius=310,leash=bot,want=radius,ring=null}={}){
    const m=this.room.map;
    const c=clamp(Math.floor(leash.x/CELL),0,m.cols-1),r=clamp(Math.floor(leash.y/CELL),0,m.rows-1),reach=Math.ceil(radius/CELL);
    const body=TANKS[bot.kind].radius;
    let best=null,cost=Infinity;
    for(let y=Math.max(0,r-reach);y<=Math.min(m.rows-1,r+reach);y++)for(let x=Math.max(0,c-reach);x<=Math.min(m.cols-1,c+reach);x++){
      if(m.cells[y*m.cols+x])continue;
      const p=center(y*m.cols+x,m.cols),ds=distance(p,leash);
      if(ds>radius||ring&&distance(p,ring)>ring.r-8||touches(m,p.x,p.y,body))continue;
      if(!incident||distance(p,incident)<150)continue;
      // Only look near the candidate tile, avoiding a long ray per candidate.
      const a=angle(p,incident),shield=[45,88,135].some(d=>{
        const q=across(p,a,d);return touches(m,q.x,q.y,3,true);
      });
      if(!shield)continue;
      const v=distance(p,bot)*.58+Math.abs(distance(p,incident)-want)*.64+this.danger(bot,p,now);
      if(v<cost){best=p;cost=v}
    }
    return best;
  }
  roam(bot,now){
    const m=this.room.map;
    const saved=this.planMemory.get(bot);
    if(saved?.roam&&saved.roamUntil>now&&distance(bot,saved.roam)>90)return saved.roam;
    const candidates=(m.points?.N||[]).slice();
    const offset=(Math.floor(now/1800)+bot.id*37)%m.open.length;
    for(let k=0;k<7;k++)candidates.push(center(m.open[(offset+k*37)%m.open.length],m.cols));
    const best=candidates.map(p=>[p,Math.abs(distance(bot,p)-490)+this.danger(bot,p,now)*1.2]).sort((a,b)=>a[1]-b[1])[0][0];
    this.planMemory.set(bot,{...saved,roam:best,roamUntil:now+2200});
    return best;
  }
  steer(bot,goal,now,canDrive){
    if(!goal)return bot;
    const m=this.room.map,start=cellOf(bot.x,bot.y,m.cols),target=cellOf(goal.x,goal.y,m.cols);
    if(start===target)return goal;
    let cache=this.nav.get(bot);
    let at=cache?.path.indexOf(start)??-1;
    if(!cache||cache.graph!==m.exits||cache.target!==target||at<0||cache.until<now){
      const from=new Int16Array(m.cells.length).fill(-1);
      from[start]=start;const queue=[start];
      for(let j=0;j<queue.length&&from[target]===-1;j++){
        for(const n of m.exits[queue[j]]||[])if(from[n]<0){from[n]=queue[j];queue.push(n)}
      }
      const path=[];
      if(from[target]!==-1)for(let i=target;i!==start;i=from[i])path.push(i);
      path.push(start);path.reverse();
      cache={target,path,graph:m.exits,until:now+1100};at=0;this.nav.set(bot,cache);
    }
    for(let i=Math.min(cache.path.length-1,at+4);i>at;i--){
      const p=center(cache.path[i],m.cols);
      if(canDrive(p))return p;
    }
    return center(start,m.cols);
  }
  plan(bot,visible,point,now){
    this.sync();
    const r=this.room,m=this.match,mode=m.mode,ours=bot.team?m.homes[bot.team-1]:null;
    const mateList=bot.team?r.players.filter(p=>p!==bot&&p.hp&&p.team===bot.team):[];
    const peers=mateList.filter(p=>p.bot).concat(bot).sort((a,b)=>a.id-b.id);
    const slot=peers.indexOf(bot),half=slot%2===0?-1:1,weak=health(bot)<.34;
    const kind=TANKS[bot.kind],preferred=kind.preferredDistance??(kind.group==='Лёгкий'?205:kind.group==='Тяжёлый'?325:260);
    const findHeal=weak&&r.opt.heals?near(r.map.heals.filter((h,i)=>r.healAt[i]<=now&&distance(h,bot)<390),bot):null;
    const flank=(threat,spread=1.05,radius=preferred)=>across(threat,angle(threat,bot)+(bot.id%2?1:-1)*spread,radius);
    const escape=(threat)=>across(bot,angle(threat,bot),220);
    const engage=()=>point?flank(point,kind.group==='Лёгкий'?1.07:.40):this.roam(bot,now);
    const back=()=>findHeal||(point&&this.covered(bot,point,now,{want:preferred+105}))||(point&&escape(point))||this.roam(bot,now);
    let role,target,speed=.82,hold=0;
    switch(mode){
      case 'team':{
        const anchor=slot%2===0;
        role=weak?'team-cover':anchor?'team-anchor':'team-flank';
        const partner=peers[slot%2?slot-1:slot+1]||near(mateList,bot);
        if(weak)target=back();
        else if(point){
          const twin=partner&&distance(partner,bot)<560?partner:bot;
          target=anchor?(visible&&distance(point,bot)<=preferred+38&&distance(point,bot)>preferred-75?bot:this.covered(bot,point,now,{radius:205,want:preferred})||flank(point,.24)):across(point,angle(point,twin)+half*1.21,preferred*.83);
          hold=anchor?46:32;
        }else target=anchor?this.roam(bot,now):partner&&distance(bot,partner)>130?across(partner,angle(bot,partner)+half*.88,125):this.roam(bot,now);
        break;
      }
      case 'elimination':
        role=weak?'elimination-retreat':'elimination-hold';
        if(weak)target=back();
        else if(point)target=this.covered(bot,point,now,{radius:280,want:preferred+70})||flank(point,.45,preferred+55);
        else if(ours){
          const other=m.homes[2-bot.team],a=angle(ours,other);
          const age=Math.max(0,now-(m.legEnd-90000));
          const fraction=age>17000?.59:slot%2?.48:age>6300?.38:.21;
          const advance=across(ours,a,distance(ours,other)*fraction);
          target=across(advance,a+half*Math.PI/2,55+slot*33);
        }else target=this.roam(bot,now);
        hold=48;speed=.73;break;
      case 'hill':{
        role='hill-contest';const z=m.zone;
        if(distance(bot,z)>z.r-24)target=z;
        else if(point)target=this.covered(bot,point,now,{leash:z,radius:z.r-20,want:preferred,ring:z})||across(z,angle(point,z),z.r*.50);
        else target=across(z,bot.id*1.55,z.r*.45);
        hold=40;break;
      }
      case 'royale':{
        const z=m.zone,edge=Math.max(0,z.r-130),tight=z.r<205;
        if(distance(bot,z)>edge||tight){
          role='royale-zone';
          target=tight?z:across(z,angle(z,bot),Math.max(0,edge-115));
        }else{
          const perk=near(m.bonuses.filter(x=>distance(x,z)<edge-35&&distance(x,bot)<310&&bot.boost[x.stat]<5),bot);
          role=weak?'royale-safety':perk?'royale-loot':'royale-spacing';
          target=weak?(point&&this.covered(bot,point,now,{want:preferred+120,ring:z})||across(z,angle(visible||bot,z),edge*.46)):perk|| (point?flank(point,.89,preferred+55):this.roam(bot,now));
          if(distance(target,z)>edge)target=across(z,angle(z,target),edge*.72);
        }
        const snapped=this.clear(target);
        target=distance(snapped,z)<=z.r||distance(this.clear(z),z)>z.r?snapped:this.clear(z);
        speed=.96;break;
      }
      case 'siege':{
        const guard=slot%3===0&&peers.length>1, h=m.bases[2-bot.team];
        role=weak?'siege-withdraw':guard?'siege-defend':'siege-attack';
        if(weak)target=back();
        else if(guard)target=visible&&distance(visible,ours)<510?flank(visible,.32,preferred):{x:ours.x+(bot.team===1?1:-1)*(210+slot*18),y:ours.y+half*130};
        else target=visible&&visible.id!==h.id&&distance(visible,bot)<240?flank(visible,.62):across(h,angle(h,bot)+half*.21,Math.min(330,preferred));
        hold=42;break;
      }
      case 'duel':{
        const rhythm=(now+bot.id*227)%3650,peek=rhythm>2350;
        role=weak?'duel-retreat':peek?'duel-peek':'duel-cover';
        target=weak?back():point?(peek?flank(point,.77):this.covered(bot,point,now,{radius:245,want:preferred})||flank(point,.38)):this.roam(bot,now);
        speed=peek?.86:.70;break;
      }
      case 'survival':{
        // Enemy NPC waves pursue only visible players or their last sighting.
        role=bot.boss?'survival-boss':'survival-wave';
        const arenaStart=m.homes[0];
        target=point?flank(point,bot.boss?.10:((bot.id%3)*.31+.31),bot.boss?245:Math.max(135,preferred*.78)):
          distance(bot,arenaStart)>510?across(arenaStart,bot.id*1.27,210+bot.id%3*70):this.roam(bot,now);
        speed=bot.boss?.59:Math.min(.98,.76+m.wave*.022);hold=bot.boss?44:23;break;
      }
      case 'chaos':{
        const perk=near(m.bonuses.filter(x=>distance(bot,x)<305&&bot.boost[x.stat]<5),bot);
        role=perk?'chaos-loot':'chaos-engage';
        target=perk||(point?flank(point,1.2,preferred*.73):this.roam(bot,now));
        speed=.98;break;
      }
      case 'race':
        role='race-tank-'+kind.group;target=weak?back():engage();
        speed=kind.group==='Лёгкий'?.94:kind.group==='Тяжёлый'?.73:.84;break;
      default:
        role=weak?'solo-retreat':'solo-'+kind.group;
        target=weak?back():engage();
        speed=kind.group==='Лёгкий'?.93:kind.group==='Тяжёлый'?.72:.84;break;
    }
    this.roles.set(bot,role);
    return {role,goal:target===bot?bot:this.clear(target),speed,hold};
  }
}
