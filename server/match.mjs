import {COLS,mapIds,SHIELD,TANKS,W,H,CELL,center,cellOf,distance,touches,clamp,layout,MIRAGE,cloaked} from '../shared/rules.mjs';
import {arenaMap,terrain,tiles,teams,ally,mapsForMode} from '../shared/modes.mjs';

const rand=n=>Math.floor(Math.random()*n);
const choose=list=>list[rand(list.length)];
const midpoint={x:W/2,y:H/2};
const env={id:0,name:'Арена',team:0,kills:0,energy:0,damage:0};
const label=t=>t===1?'Синие':'Красные';
const boosts=['power','armor','speed'];
const closest=(map,x,y)=>map.open.map(i=>center(i,map.cols)).sort((a,b)=>distance(a,{x,y})-distance(b,{x,y}))[0];
export class Match{
  constructor(room,id,opt,round=1){
    this.room=room;this.opt=opt;this.mode=opt.mode;this.round=round;
    room.mapId=id;room.map=arenaMap(id,opt.mode);
    this.stage=terrain(room.map);
    this.broken=[];this.durability=new Map();this.meteor=null;
    this.start=null;this.score=[0,0];this.wave=0;this.votes=new Map();this.result=null;
    this.nextMeteor=0;this.nextHazard=0;this.nextBonus=0;this.bonuses=[];this.platforms=[];
    const {w,h,points}=room.map;
    this.royaleStart=room.map.points?Math.ceil(Math.hypot(w,h)/2)+100:1130;
    this.zone={...(points?.H?.[0]??closest(room.map,w/2,h/2)),r:opt.mode==='royale'?this.royaleStart:135};this.rotation=0;
    this.homes=points?.F||points?.B||points?.S||(points?.V?[points.V[0],points.E[0]]:null)||[closest(room.map,120,h/2),closest(room.map,w-120,h/2)];
    this.flags=this.mode==='flag'?this.homes.map((h,i)=>({...h,team:i+1,carrier:0,drop:0})):[];
    this.bases=this.mode==='siege'?this.homes.map((h,i)=>({...h,id:-i-1,team:i+1,base:true,hp:3000,kind:1,shield:0,name:'Штаб',nextFire:0})):[];
    this.oneLife=['royale','survival','elimination'].includes(this.mode);
    this.nextWave=0;this.leg=0;this.pauseUntil=0;this.legEnd=0;this.legWinner=0;
    this.stage.bridges.forEach(b=>{b.hp=4;b.until=0});
    this.stage.barrels.forEach(b=>b.until=0);
  }
  assign(p,now){
    const {mode,room}=this;
    p.team=0;
    if(teams(mode)){
      const count=t=>room.players.filter(q=>q.team===t).length;
      const keep=this.room.manualTeams&&!p.bot&&[1,2].includes(p.preferredTeam)&&count(p.preferredTeam)<this.opt.cap/2;
      p.team=keep?p.preferredTeam:count(1)<=count(2)?1:2;
    }
    if(mode==='survival')p.team=p.bot?2:1;
    Object.assign(p,{byTank:{},streak:0,combo:0,lastKill:null,kills:0,deaths:0,damage:0,points:0,energy:0,boost:{power:0,armor:0,speed:0},out:false,boss:false,upgrade:false});
    p.next=mode==='race'?this.opt.kinds[0]:mode==='chaos'?choose(this.opt.kinds):p.choice;
    room.spawn(p,now);
    if(mode==='royale'&&this.start!==null&&now<this.start)p.shield=this.start+SHIELD;
    if((mode==='elimination'&&this.leg>0)||(mode==='royale'&&this.start!==null&&now>=this.start)){p.out=true;p.hp=0}
  }
  balance(p){
    p.byTank[p.kind]??=[0,0,0];
    p.maxHp=TANKS[p.kind].hp+25*p.boost.armor+(p.commander===1?10:0);
    if(this.opt.hunt&&p.boss){p.hp=p.maxHp*=4+this.opt.cap;return}
    if(this.mode==='survival'&&p.bot)p.maxHp=Math.round(p.maxHp*(.55+.09*this.wave)*(p.boss?4:1));
    p.hp=p.maxHp;
  }
  action(p,m,now){
    if(this.result&&m.type==='vote'&&this.result.maps.includes(m.map))this.votes.set(p.id,m.map);
    if(p.upgrade&&m.type==='upgrade'&&boosts.includes(m.stat)&&now<this.nextWave){
      this.up(p,m.stat);p.upgrade=false;
    }
  }
  up(p,stat){
    if(p.boost[stat]>=5)return;
    p.boost[stat]++;
    if(stat==='armor'){p.maxHp+=25;if(p.hp)p.hp+=25}
  }
  drop(p,now){
    for(const f of this.flags)if(f.carrier===p.id)Object.assign(f,{x:p.x,y:p.y,carrier:0,drop:now+15000});
    this.votes.delete(p.id);
  }
  kill(p,k,now,weapon){
    this.drop(p,now);
    if(this.oneLife){p.out=true;p.deadUntil=0}
    if(this.mode==='chaos')p.next=choose(this.opt.kinds);
    if(this.mode==='duel'){
      for(const q of this.room.players){
        q.hp=0;q.deadUntil=now+this.opt.respawn;q.activeUntil=0;q.energy=0;
        if(q.bot)q.next=choose(this.opt.kinds);
      }
      this.room.bullets=[];this.room.fields=[];this.room.zones=[];this.room.decoys=[];
      if(!k.id)k=this.room.players.find(q=>q!==p)||k;
      if(k.id&&++k.points>=5)this.finish(k.name,now,k.id);
      return;
    }
    if(!k.id||k.base)return;
    if(this.mode==='team'&&++this.score[k.team-1]>=30)this.finish(label(k.team),now);
    if(this.mode==='chaos'&&k.kills>=30)this.finish(k.name,now,k.id);
    if(this.mode==='race'&&weapon===k.kind){
      k.points=this.opt.kinds.indexOf(k.kind)+1;
      if(k.points===this.opt.kinds.length){this.finish(k.name,now,k.id);return}
      k.next=this.opt.kinds[k.points];
      if(k.hp){
        const ratio=k.hp/k.maxHp;
        k.kind=k.next;k.remaining=0;k.reload=now+350;k.activeUntil=0;k.rockets=0;
        this.balance(k,now);k.hp=Math.max(1,Math.ceil(k.maxHp*ratio));
      }
    }
  }
  finish(winner,now,winnerId){
    if(this.result)return;
    const players=this.room.players.filter(p=>this.mode!=='survival'||!p.bot);
    const ranked=players.slice().sort((a,b)=>(this.mode==='royale'?Number(a.out)-Number(b.out):0)||b.points-a.points||b.kills-a.kills||b.damage-a.damage||a.deaths-b.deaths);
    const compatible=mapsForMode(this.mode,this.room.catalog);
    const pool=this.room.previewOnly?[this.room.mapId]:this.room.map.atlasMode?compatible.slice():compatible.filter(i=>i!==this.room.mapId);
    if(!pool.length)pool.push(this.room.mapId);
    const maps=Array.from({length:Math.min(this.room.map.atlasMode?2:3,pool.length)},()=>pool.splice(rand(pool.length),1)[0]);
    const mvp=ranked.find(p=>p.team&&label(p.team)===winner)||ranked[0];
    const winners=players.filter(p=>this.mode==='survival'?['Босс повержен','Все волны пройдены'].includes(winner):
      teams(this.mode)?label(p.team)===winner:p.id===winnerId).map(p=>p.id);
    const rankedIds=players.filter(p=>!p.bot&&players.some(q=>!q.bot&&q!==p&&!ally(p,q))).map(p=>p.id);
    this.result={winner,winners,ranked:rankedIds,stats:players.filter(p=>!p.bot).map(p=>[p.id,p.byTank]),maps,mvp:mvp?.name||'—',until:now+15000,
      rows:ranked.map(p=>[p.name,p.kills,p.deaths,p.damage,Math.floor(['hill','flag','race','duel'].includes(this.mode)?p.points:p.kills),p.team])};
  }
  timeout(now){
    let winner='Ничья',winnerId;
    if(teams(this.mode)){
      const [a,b]=this.mode==='siege'?this.bases.map(b=>b.hp):this.score;
      if(a!==b)winner=label(a>b?1:2);
    }else if(this.mode==='survival')winner='Время вышло';
    else{
      const score=p=>['hill','duel','race'].includes(this.mode)?Math.floor(p.points):p.kills;
      const rank=this.room.players.filter(p=>!p.out).sort((a,b)=>score(b)-score(a)||b.damage-a.damage);
      if(rank.length&&(!rank[1]||score(rank[0])!==score(rank[1])||rank[0].damage!==rank[1].damage)){winner=rank[0].name;winnerId=rank[0].id}
    }
    this.finish(winner,now,winnerId);
  }
  tally(){return this.result.maps.map(id=>[...this.votes.values()].filter(v=>v===id).length)}
  restart(now){
    const room=this.room,counts=this.tally();
    const id=choose(this.result.maps.filter((_,i)=>counts[i]===Math.max(...counts)));
    for(const p of room.players.slice())if(p.bot)room.remove(p);
    room.bullets=[];room.fields=[];room.zones=[];room.decoys=[];room.events=[];
    room.match=new Match(room,id,this.opt,this.round+1);
    room.healAt=room.map.heals.map(()=>0);
    for(const p of room.players){p.hp=0;p.team=0}
    for(const p of room.players)room.match.assign(p,now);
    room.addBots(Math.min(this.opt.bots,this.opt.cap-room.humans),now);
  }
  regroup(now){
    const room=this.room;
    room.bullets=[];room.fields=[];room.zones=[];room.decoys=[];
    room.healAt.fill(0);
    for(const bridge of this.stage.bridges)this.bridge(bridge,true,now);
    for(const barrel of this.stage.barrels)barrel.until=0;
    for(const p of room.players){p.hp=0;p.out=false;p.upgrade=false}
    for(const p of room.players){
      if(this.mode==='elimination'){
        p.streak=p.combo=p.energy=0;p.lastKill=null;
      }
      room.spawn(p,now);
    }
  }
  startLeg(now){
    this.leg++;this.pauseUntil=0;this.legEnd=now+90000;
    this.regroup(now);
  }
  checkLeg(now){
    const living=[1,2].map(team=>this.room.players.filter(p=>p.team===team&&p.hp>0));
    if(living.every(side=>side.length)&&now<this.legEnd)return;
    const hp=side=>side.reduce((total,p)=>total+p.hp,0);
    const diff=living[0].length-living[1].length||hp(living[0])-hp(living[1]);
    this.legWinner=diff>0?1:diff<0?2:0;
    if(this.legWinner&&++this.score[this.legWinner-1]>=3){
      this.finish(label(this.legWinner),now);return;
    }
    this.pauseUntil=now+5000;
    this.room.bullets=[];this.room.fields=[];this.room.zones=[];this.room.decoys=[];
  }
  waveStart(now){
    const room=this.room;
    this.wave++;this.nextWave=0;
    this.regroup(now);
    const count=this.opt.hunt?1:Math.min(16,1+this.wave+room.humans);
    for(let i=0;i<count;i++){
      const boss=this.opt.hunt||this.wave%5===0&&!i;
      const p=room.add(boss?'БОСС':'Дрон '+(i+1),boss?(this.opt.kinds.includes(1)?1:this.opt.kinds[0]):choose(this.opt.kinds),now,true);
      if(p&&boss){p.boss=true;this.balance(p,now)}
    }
  }
  before(now){
    const {room,mode,opt}=this;
    const {w,h,cols,points}=room.map;
    if(this.result){if(now>=this.result.until)this.restart(now);return false}
    if(mode==='elimination'){
      const both=[1,2].every(t=>room.players.some(p=>p.team===t));
      if(!both){
        if(this.leg&&!this.pauseUntil)this.checkLeg(now);
        this.start=null;return false;
      }
      if(this.start===null)this.start=now+3000;
      if(now<this.start||now<this.pauseUntil)return false;
      if(!this.leg||this.pauseUntil){
        this.startLeg(now);
        if(!this.end&&opt.minutes)this.end=now+opt.minutes*60000;
      }
    }
    if(mode==='duel'&&room.players.length<2){this.start=null;return false}
    if(mode==='royale'&&room.players.length<2&&(this.start===null||now<this.start)){this.start=null;return false}
    if(this.start===null){
      this.start=now+(mode==='royale'?(room.players.length<opt.cap?30000:10000):0);
      this.end=opt.minutes?this.start+opt.minutes*60000:0;
      if(mode==='survival')this.waveStart(now);
      if(mode==='duel'||mode==='royale')for(const p of room.players)p.shield=this.start+SHIELD;
    }
    if(now<this.start)return false;
    if(this.end&&now>=this.end){this.timeout(now);return false}
    if(mode==='survival'&&this.nextWave){
      if(now<this.nextWave)return false;
      this.waveStart(now);
    }
    const sec=(now-this.start)/1000;
    this.storm=opt.modifier==='fog'||room.map.theme==='egypt'&&sec%38>=28;
    if(opt.modifier==='meteor'&&now>=this.nextMeteor){
      if(this.meteor){
        const hit=this.meteor;
        room.events.push(['blast',hit.x,hit.y,105]);
        for(const p of room.players)if(distance(p,hit)<105)room.hurt(p,env,55,now);
        this.meteor=null;this.nextMeteor=now+3200;
      }else{
        const target=choose(room.players.filter(p=>p.hp));
        if(target){this.meteor={x:Math.round(target.x),y:Math.round(target.y)};this.nextMeteor=now+1800}
      }
    }
    if(mode==='hill'&&Math.floor(sec/45)>this.rotation){
      this.rotation=Math.floor(sec/45);
      const [x,y]=[[.5,.5],[.23,.3],[.76,.72],[.26,.7],[.74,.3]][this.rotation%5];
      this.zone={...(points?.H?.[this.rotation%points.H.length]??closest(room.map,w*x,h*y)),r:135};
    }
    if(mode==='royale')this.zone.r=Math.max(22,this.royaleStart-Math.max(0,sec-10)*(room.map.points?Math.max(6,this.royaleStart/175):6));
    if(room.map.theme==='factory'){
      const prev=this.platforms;
      this.platforms=[1,-1].map((s,i)=>{
        const x=920+s*285*Math.sin(sec*.85),y=600;
        if(prev[i])for(const p of room.players)if(p.hp&&distance(p,prev[i])<39){
          const tx=p.x+x-prev[i].x;
          if(!touches(room.map,tx,p.y,TANKS[p.kind].radius)&&!room.players.some(q=>q!==p&&q.hp&&distance(q,{x:tx,y:p.y})<TANKS[p.kind].radius+TANKS[q.kind].radius))p.x=tx;
        }
        return {x,y};
      });
    }
    for(const b of this.stage.bridges)if(!b.hp&&now>=b.until)this.bridge(b,true,now);
    if(['royale','chaos'].includes(mode)&&now>=this.nextBonus){
      const count=this.nextBonus?1:mode==='royale'?15:6;
      for(let i=0;i<count&&this.bonuses.length<20;i++){
        const pos=center(choose(room.map.open),cols);
        if(!this.bonuses.some(b=>distance(b,pos)<50))this.bonuses.push({...pos,stat:choose(boosts)});
      }
      this.nextBonus=now+4500;
    }
    return true;
  }
  hitCover(x,y,dx,dy){
    if(!this.opt.destructible)return;
    const map=this.room.map,{w,h,cols}=map;
    const i=[[Math.sign(dx)*5,0],[0,Math.sign(dy)*5],[0,0]].filter(([a,b])=>x+a>=0&&y+b>=0&&x+a<w&&y+b<h)
      .map(([a,b])=>cellOf(x+a,y+b,cols)).find(j=>map.cells[j]===2||map.cells[j]===1&&['city','grass','neon'].includes(map.theme));
    if(i===undefined)return;
    if(map.small&&(i%COLS<4||i%COLS>18||Math.floor(i/COLS)<3||Math.floor(i/COLS)>11))return;
    const hp=(this.durability.get(i)??(map.cells[i]===2?3:5))-1;
    this.durability.set(i,hp);
    if(hp)return;
    map.cells[i]=0;this.broken.push(i);
    Object.assign(map,layout(map.name,map.theme,map.cells,map.heals,map.cols,map.rows));
    const p=center(i,cols);this.room.events.push(['blast',p.x,p.y,45]);
  }
  bridge(b,open,now){
    const {map,players}=this.room;
    b.hp=open?4:0;b.until=open?0:now+12000;
    const index=cellOf(b.x,b.y,map.cols);map.cells[index]=open?0:3;
    Object.assign(map,layout(map.name,map.theme,map.cells,map.heals,map.cols,map.rows));
    if(!open)for(const p of players)if(p.hp&&touches(map,p.x,p.y,TANKS[p.kind].radius)){
      const safe=map.open.map(i=>center(i,map.cols)).filter(t=>!players.some(q=>q!==p&&q.hp&&distance(q,t)<63)).sort((a,c)=>distance(p,a)-distance(p,c))[0];
      if(safe)Object.assign(p,safe);
    }
  }
  contact(b,now){
    const room=this.room;
    for(const v of this.stage.barrels)if(now>=v.until&&distance(v,b)<25){
      v.until=now+18000;room.events.push(['blast',v.x,v.y,135]);
      for(const p of room.players)if(distance(p,v)<135&&p!==b.owner)room.hurt(p,b.owner,65,now,p.x,p.y,b.kind);
      return true;
    }
    if(room.map.theme==='isles')for(const v of this.stage.bridges)if(v.hp&&distance(v,b)<29&&distance(b,b.owner)>45){
      if(!--v.hp)this.bridge(v,false,now);
      room.events.push(['pop',v.x,v.y,9]);return true;
    }
    for(const h of this.bases)if(h.team!==b.owner.team&&distance(h,b)<46){
      room.hurt(h,b.owner,b.damage,now);return true;
    }
    return false;
  }
  after(now,dt){
    const {room,mode}=this;
    if(this.result)return;
    const live=room.players.filter(p=>p.hp);
    if(now>=this.nextHazard){
      this.nextHazard=now+500;
      for(const p of live){
        if(this.stage.lava.some(v=>Math.abs(p.x-v.x)<40&&Math.abs(p.y-v.y)<40))room.hurt(p,env,8,now);
        if(mode==='royale'&&distance(p,this.zone)>this.zone.r)room.hurt(p,env,10,now);
      }
    }
    this.bonuses=this.bonuses.filter(b=>{
      const p=live.find(q=>q.hp&&distance(q,b)<38&&q.boost[b.stat]<5);
      if(p)this.up(p,b.stat);
      return !p;
    });
    if(mode==='hill'){
      const inside=live.filter(p=>p.hp&&distance(p,this.zone)<=135);
      if(inside.length===1&&(inside[0].points+=dt)>=150)this.finish(inside[0].name,now,inside[0].id);
    }
    if(mode==='flag')for(const f of this.flags){
      const home=this.homes[f.team-1];
      const carrier=live.find(p=>p.hp&&p.id===f.carrier);
      if(carrier){
        f.x=carrier.x;f.y=carrier.y;
        const own=this.flags[carrier.team-1];
        if(!own.carrier&&!own.drop&&distance(carrier,own)<65){
          carrier.points++;Object.assign(f,home,{carrier:0,drop:0});
          if(++this.score[carrier.team-1]>=3)this.finish(label(carrier.team),now);
        }
      }else if(f.drop&&(now>=f.drop||live.some(p=>p.team===f.team&&distance(p,f)<40)))Object.assign(f,home,{drop:0});
      else{
        const thief=live.find(p=>p.hp&&p.team!==f.team&&!(p.kind===MIRAGE&&cloaked(p,now))&&distance(p,f)<40);
        if(thief){f.carrier=thief.id;f.drop=0;thief.shield=0}
      }
    }
    if(mode==='siege')for(const base of this.bases){
      if(!base.hp){this.finish(label(3-base.team),now);break}
      if(now<base.nextFire)continue;
      const t=live.concat(room.decoys).filter(p=>p.hp&&p.team!==base.team&&distance(p,base)<390&&!cloaked(p,now)).sort((a,b)=>distance(a,base)-distance(b,base))[0];
      if(t){
        const a=Math.atan2(t.y-base.y,t.x-base.x);
        for(const dy of [-32,32])room.bullets.push({id:room.nextId++,owner:base,x:base.x,y:base.y+dy,kind:1,vx:520*Math.cos(a),vy:520*Math.sin(a),damage:13,until:now+900});
        base.nextFire=now+950;
      }
    }
    if(mode==='elimination')this.checkLeg(now);
    if(mode==='royale'){
      const alive=live.filter(p=>p.hp);
      if(alive.length<=1)this.finish(alive[0]?.name||'Ничья',now,alive[0]?.id);
    }
    if(mode==='survival'){
      if(!live.some(p=>p.hp&&!p.bot))this.finish('Волна '+this.wave+' · поражение',now);
      else if(!live.some(p=>p.hp&&p.bot)){
        if(this.opt.hunt)this.finish('Босс повержен',now);
        else if(this.wave>=10)this.finish('Все волны пройдены',now);
        else{
          for(const p of room.players.slice())if(p.bot)room.remove(p);else p.upgrade=true;
          this.nextWave=now+8500;
        }
      }
    }
  }
  goal(bot){
    if(this.mode==='flag'){
      const own=this.flags[bot.team-1],other=this.flags[2-bot.team];
      if(other.carrier===bot.id)return this.homes[bot.team-1];
      return own.drop||own.carrier&&bot.id%3===0?own:other;
    }
    if(this.mode==='hill'&&distance(bot,this.zone)>75)return this.zone;
    if(this.mode==='royale'&&distance(bot,this.zone)>this.zone.r*.75)return this.zone;
    if(this.mode==='siege'&&distance(bot,this.bases[2-bot.team])>260)return this.bases[2-bot.team];
    return null;
  }
  state(now){
    const left=t=>Math.max(0,Math.ceil((t-now)/1000));
    const {mode,room}=this;
    const coverDamage=room.map.atlasMode?[...this.durability].filter(([,hp])=>hp>0):null;
    return {broken:this.broken,coverDamage,meteor:this.meteor,mode,round:this.round,map:room.mapId,score:this.score,opt:this.opt,storm:this.storm,
      leg:this.leg,legTime:left(this.legEnd),intermission:left(this.pauseUntil),legWinner:this.legWinner,
      waiting:this.start===null&&['royale','duel','elimination'].includes(mode),prep:left(this.start),time:this.end?left(this.end):0,
      ...(room.damBots?{tactics:room.damBots.status(now)}:{}),
      flags:this.flags,homes:this.homes,bases:this.bases.map(({x,y,team,hp})=>({x,y,team,hp})),
      zone:['hill','royale'].includes(mode)?this.zone:null,wave:this.wave,break:left(this.nextWave),
      bridges:this.stage.bridges,barrels:this.stage.barrels.filter(v=>v.until<=now),platforms:this.platforms,bonuses:this.bonuses,
      result:this.result?{...this.result,left:left(this.result.until),votes:this.tally()}:null};
  }
}
