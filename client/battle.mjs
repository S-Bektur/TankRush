import { Replay } from './replay.mjs';
import { layout, settings, ULTS, TANKS, MAPS, RESPAWN, W,H,center,clamp,distance,validTank,turnTurret,rotateToward,MIRAGE } from '../shared/rules.mjs';
import { $, tankButtons, tankShortcut, mark, art, sound, save, showTank } from './ui.mjs';
import { makeGround, oval, rect, shape, line } from './terrain.mjs';
import { Tracks } from './tracks.mjs';
import { barrelLengths, tank, label, shot, pack, shotColors } from './sprites.mjs';

import {arenaMap,ally} from '../shared/modes.mjs';
import {hud,groundFX,flags,weather} from './match-ui.mjs';
const keys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'];
const blend=(a,b,r)=>a+(b-a)*r;
const ranking=players=>[...players].sort((a,b)=>b.kills-a.kills || a.deaths-b.deaths || a.id-b.id);

// Extra scenery lets the camera move beyond the walls. A vehicle at the
// outer edge stays clear of the room button, health bar and minimap.
const border=176;
function scenery(ground,W,H){
  const scale=Math.min(1,1840/W);
  const full=document.createElement('canvas');
  full.width=Math.ceil((W+2*border)*scale);full.height=Math.ceil((H+2*border)*scale);
  const ctx=full.getContext('2d',{alpha:false});
  ctx.scale(scale,scale);
  ctx.drawImage(ground,0,0,W+2*border,H+2*border);
  ctx.fillStyle='#06142c99';
  ctx.fillRect(0,0,W+2*border,H+2*border);
  ctx.shadowColor='#000a';ctx.shadowBlur=28;
  ctx.drawImage(ground,border,border,W,H);
  return full;
}

export class Battle {
  constructor(info,send){
    this.info=info;
    this.send=send;
    this.round=info.round||1;this.map=arenaMap(info.map,info.mode);
    const {w:W,h:H}=this.map;
    const pixels=window.innerWidth*Math.min(2,window.devicePixelRatio||1);
    this.ground=makeGround(this.map,pixels>1550?2:pixels>1060?1.5:1);
    this.scene=scenery(this.ground,W,H);
    this.canvas=$('arena');
    this.ctx=this.canvas.getContext('2d',{alpha:false});
    this.mini=$('radar').getContext('2d');
    this.radar=document.createElement('canvas');
    this.radar.width=368;this.radar.height=240;
    const r=this.radar.getContext('2d');
    r.drawImage(this.ground,0,0,368,240);
    rect(r,0,0,368,240,0,'#08123174');
    this.events=new AbortController();
    this.keys=new Set();
    this.views=new Map();
    this.tracks=new Tracks(this.map);
    this.fx=[];
    this.bullets=new Map();
    this.joys={};
    this.kick=0;
    this.aim=0;this.range=350;this.effects=[];
    this.cam={x:0,y:0};
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('mapTitle').textContent=this.map.name;
    $('code').textContent=info.code;
    $('feed').replaceChildren();
    $('death').hidden=$('solo').hidden=true;
    $('kills').textContent='0';
    $('count').textContent='1';
    tankButtons($('change'),i=>this.change(i),info.kinds);
    this.setReplay($('myReplay').checked);
    this.controls();
    this.resize();
    this.frame=now=>{this.paint(now);this.raf=requestAnimationFrame(this.frame)};
    this.raf=requestAnimationFrame(this.frame);
    this.tx=setInterval(()=>this.transmit(),1000/30);
  }
  setReplay(on){
    this.replay?.stop();
    this.replay=settings.replay&&on?new Replay($('replay'),this.canvas):null;
  }
  destroy(){
    $('nextPick').hidden=$('watch').hidden=true;
    $('matchPanel').hidden=true;
    $('matchPanel').replaceChildren();
    this.events.abort();this.replay?.stop();
    clearTimeout(this.streakTimer);$('streak').hidden=true;
    cancelAnimationFrame(this.raf);
    clearInterval(this.tx);
    $('death').hidden=true;
    $('feed').replaceChildren();
  }
  resize(){
    const {w:W,h:H}=this.map;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    this.sw=this.canvas.clientWidth;
    this.sh=this.canvas.clientHeight;
    this.dpr=dpr;
    this.canvas.width=Math.round(this.sw*dpr);
    this.canvas.height=Math.round(this.sh*dpr);
    // Keep a useful field of view on wide screens and touch devices.
    this.zoom=Math.max(this.sw/W,this.sh/H,Math.min(this.sw/1110,this.sh/695));
    this.vw=this.sw/this.zoom;this.vh=this.sh/this.zoom;
  }
  get active(){return !!this.me?.hp&&!this.phase&&!this.state?.match.intermission&&!this.state?.match.waiting&&!this.state?.match.prep&&!$('modal').open&&!document.hidden}
  release(){
    this.keys.clear();this.pressed=false;this.joys={};
    if(this.me?.hp)this.send({type:'input',a:this.aim,x:0,y:0,fire:false});
  }
  change(i){
    if(!this.state?.match.opt.kinds.includes(i)||!this.me||this.me.hp||(!this.me.wait&&this.info.mode!=='elimination')||['race','chaos'].includes(this.info.mode))return;
    this.replay?.stop();
    this.send({type:'select',kind:i});
    this.pending=i;
    mark($('change'),i);
    sound('pick');
  }
  controls(){
    const on=(target,name,handler)=>target.addEventListener(name,handler,{signal:this.events.signal});
    on($('nextPick'),'click',()=>{this.picking=true;hud(this)});
    on($('watch'),'click',()=>{this.picking=false;hud(this)});
    on($('skipReplay'),'click',()=>this.replay?.stop());
    on(window,'resize',()=>this.resize());
    on(window,'blur',()=>this.release());
    on(document,'visibilitychange',()=>this.release());
    on(window,'keydown',e=>{
      if($('modal').open||!this.me)return;
      if(this.replay?.playing&&e.code==='Space'){e.preventDefault();this.replay.stop();return}
      const index=tankShortcut(e.code);
      if(!this.me.hp&&validTank(index)){
        e.preventDefault();if(!e.repeat)this.change(index);return;
      }
      if(keys.includes(e.code)){
        e.preventDefault();
        if(!this.active||e.repeat)return;
        this.keys.add(e.code);this.transmit();
      }
    });
    on(window,'keyup',e=>{if(this.keys.delete(e.code))this.transmit()});
    const use=()=>{
      if(!this.active||this.me.energy<100)return;
      if(this.me.kind===5&&!this.state.match.bases.length&&!this.state.players.some(p=>p!==this.me&&p.hp&&!ally(this.me,p))){
        this.popup(this.me.x,this.me.y,'Нет цели','#ffdf52');return;
      }
      this.send({...this.input(),ult:true});
    };
    // mousedown also fires when the other mouse button is already held.
    for(const area of [this.canvas,$('ultimate')]){
      on(area,'contextmenu',e=>e.preventDefault());
      on(area,'mousedown',e=>{if(e.button===2){e.preventDefault();use()}});
    }
    on($('ultimate'),'click',use);
    on(this.canvas,'mousedown',e=>{
      if(e.button===0&&this.active&&!this.pressed){this.pressed=true;this.transmit()}
    });
    on(window,'mouseup',e=>{
      if(e.button===0&&this.pressed){this.pressed=false;this.transmit()}
    });
    on(this.canvas,'pointerdown',e=>{
      if(!this.active||e.button!==0)return;
      this.canvas.setPointerCapture(e.pointerId);
      if(e.pointerType==='touch'){
        const side=e.clientX<this.sw/2?'move':'aim';
        this.joys[side]={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0};
        this.cursor=null;
      }else{
        this.cursor={x:e.clientX,y:e.clientY};this.pressed=true;
      }
      this.transmit();
    });
    on(this.canvas,'pointermove',e=>{
      if(e.pointerType!=='touch'){this.cursor={x:e.clientX,y:e.clientY};return}
      const joy=Object.values(this.joys).find(j=>j.id===e.pointerId);
      if(!joy)return;
      const x=e.clientX-joy.x,y=e.clientY-joy.y,len=Math.max(46,Math.hypot(x,y));
      joy.dx=x/len;joy.dy=y/len;
      if(joy===this.joys.move&&Math.hypot(x,y)<5)joy.dx=joy.dy=0;
    });
    const end=e=>{
      if(e.pointerType!=='touch')this.pressed=false;
      for(const k of Object.keys(this.joys))if(this.joys[k].id===e.pointerId)delete this.joys[k];
      this.transmit();
    };
    on(this.canvas,'pointerup',end);on(this.canvas,'pointercancel',end);
    on(this.canvas,'lostpointercapture',end);
  }
  input(){
    const key=(a,b)=>Number(this.keys.has(a)||this.keys.has(b));
    const x=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+(this.joys.move?.dx||0);
    const y=key('KeyS','ArrowDown')-key('KeyW','ArrowUp')+(this.joys.move?.dy||0);
    const j=this.joys.aim,aiming=j&&Math.hypot(j.dx,j.dy)>.14;
    if(aiming){this.aim=Math.atan2(j.dy,j.dx);this.range=Math.min(800,Math.hypot(j.dx,j.dy)*525)}
    else if(this.cursor&&this.me){
      const q=this.views.get(this.info.id)||this.me;
      this.range=Math.min(800,Math.hypot(this.cursor.y/this.zoom+this.cam.y-q.y,this.cursor.x/this.zoom+this.cam.x-q.x));
      this.aim=Math.atan2(this.cursor.y/this.zoom+this.cam.y-q.y,this.cursor.x/this.zoom+this.cam.x-q.x);
    }else if((x||y)&&!this.pressed&&!this.keys.has('Space'))this.aim=Math.atan2(y,x);
    return {type:'input',x,y,a:this.aim,range:this.range,fire:!!(this.pressed||this.keys.has('Space')||aiming)};
  }
  transmit(){
    if(this.active)this.send(this.input());
  }
  update(state){
    const prior=this.me;
    const reset=this.state&&(this.state.match.wave!==state.match.wave||this.state.match.leg!==state.match.leg);
    if(reset){
      this.replay?.stop();this.views.clear();this.bullets.clear();this.fx=[];this.effects=[];
      this.tracks=new Tracks(this.map);this.picking=false;this.release();
    }
    const {cols,rows,w:W,h:H}=this.map;
    const broken=state.match.broken||[];
    if(broken.length>(this.cleared||0)){
      for(const i of broken.slice(this.cleared||0)){
        this.map.cells[i]=0;
        if(this.map.atlasMode){
          const {x,y}=center(i,cols);
          this.burst(x,y,this.reduced?9:34,235,'#dbbc86',.76);
          this.burst(x,y,this.reduced?5:19,136,'#8e8a72',.93);
          this.popup(x,y,'ПРОХОД ОТКРЫТ','#ffe181');
          if(this.map.points){
            for(let j=0;j<(this.reduced?3:12);j++){
              const a=j*2.4,v=45+9*j,life=.60+j*.025;
              this.fx.push({x,y,vx:Math.sin(a)*v,vy:Math.cos(a)*v,life,max:life,r:3+j%5,color:this.map.palette[3],chip:true,angle:a});
            }
          }
        }
      }
      this.cleared=broken.length;
      Object.assign(this.map,layout(this.map.name,this.map.theme,this.map.cells,this.map.heals,cols,rows));
      this.ground=makeGround(this.map,this.ground.width/W);
      this.scene=scenery(this.ground,W,H);
      this.radar.getContext('2d').drawImage(this.ground,0,0,368,240);
      this.tracks=new Tracks(this.map);
    }
    this.state=state;
    this.rx=performance.now();
    this.me=state.players.find(p=>p.id===this.info.id);
    const me=this.me;
    if(!me)return;
    const visuals=state.players.concat(state.decoys||[]);
    for(const person of visuals){
      if(person.hidden){this.views.delete(person.id);continue}
      let q=this.views.get(person.id);
      if(!q||(!q.hp&&person.hp)||distance(person,q)>200) {
        q={...person,tread:0,flash:0,kick:0};
        this.views.set(person.id,q);
      }
      Object.assign(q,{hp:person.hp,kind:person.kind,shield:person.shield,target:person});
    }
    for(const id of this.views.keys())if(!visuals.some(p=>p.id===id))this.views.delete(id);
    for(const id of this.bullets.keys())if(!state.bullets.some(b=>b[0]===id))this.bullets.delete(id);
    for(const [id,x,y,k,vx,vy,special] of state.bullets){
      const b=this.bullets.get(id)||{x,y};
      Object.assign(b,{tx:x,ty:y,k,vx,vy,special});
      this.bullets.set(id,b);
    }
    if(reset||!prior||prior.kind!==me.kind||(!prior.hp&&me.hp)){
      this.aim=me.a;
      this.follow(me);
      this.pending=null;
      $('death').hidden=true;
      $('portrait').src=art(me.kind);
      $('myTank').textContent=TANKS[me.kind].name;
      if(prior){
        sound('up');
        if(!['race','chaos'].includes(state.match.mode)){save('kind',me.kind);showTank(me.kind)}
      }
    }
    if(me.hp&&!state.match.result&&this.replay?.playing)this.replay.stop();
    if(!me.hp){
      if(prior?.hp){
        $('change').resetGroup();
        const death=state.events.find(e=>e[0]==='out'&&e[1]===me.id);
        if(me.deaths>prior.deaths){
          this.replay?.start(this.rx,death?.[6],me.wait&&!state.match.result&&!['chaos','race'].includes(state.match.mode));
        }else this.replay?.stop();
        this.release();
        if($('modal').open)$('close').click();
        $('death').hidden=false;
      }
      mark($('change'),this.pending??me.next);
    }
    const u=ULTS[me.kind],button=$('ultimate'),ready=me.energy===100;
    if(ready&&prior?.energy!==100)sound('ready');
    if(!prior||prior.kind!==me.kind){
      button.style.setProperty('--power',TANKS[me.kind].color);
      button.title=u.info;
      $('ultName').textContent=u.icon+' '+u.name;
    }
    button.classList.toggle('ready',ready);
    $('ultValue').textContent=me.active?(me.active/1000).toFixed(1)+' с':ready?'ПКМ':me.energy+'%';
    $('ultBar').style.width=(me.active?100*me.active/u.ms:me.energy)+'%';
    const ratio=me.hp/me.maxHp;
    $('hp').textContent=me.hp+' / '+me.maxHp;
    $('hpBar').style.width=ratio*100+'%';
    $('hpBar').style.background=ratio<.3?'#ff544a':ratio<.55?'#ffb229':'';
    $('kills').textContent=me.kills;
    $('count').textContent=state.players.length;
    for(const event of state.events)this.effect(event);
    hud(this);
    if($('modal').open&&!$('scores').hidden)this.scores();
    this.minimap();
  }
  scores(){
    if(!this.state)return;
    const t=$('table');
    t.innerHTML='<div class="score"><span></span><span>Игрок</span><span>Фраги</span><span>Смерти</span><span>Урон</span></div>';
    for(const p of ranking(this.state.players)){
      const row=document.createElement('div');
      row.className='score'+(p===this.me?' self':'');
      row.innerHTML='<img alt="" src="'+art(p.kind)+'"><span></span><span>'+p.kills+'</span><span>'+p.deaths+'</span><span>'+p.damage+'</span>';
      if(p.team)row.style.color=p.team===1?'#78d5ff':'#ff8174';
      row.children[1].textContent=p.name+(p.bot?' · бот':'');
      t.append(row);
    }
  }
  follow(p){
    const {w:W,h:H}=this.map;
    const pad=clamp(this.vh*.146,95,border-5);
    this.cam.x=clamp(p.x-this.vw/2,-52,W-this.vw+52);
    this.cam.y=clamp(p.y-this.vh/2,-pad,H-this.vh+pad);
  }
  minimap(){
    const c=this.mini,{w:W,h:H}=this.map,sx=368/W,sy=240/H;
    c.drawImage(this.radar,0,0);
    c.save();c.scale(sx,sy);groundFX(c,this.state.match,0,true);flags(c,this.state.match);c.restore();
    const left=Math.max(0,this.cam.x),top=Math.max(0,this.cam.y);
    c.strokeStyle='#fff9';c.lineWidth=2;
    c.strokeRect(left*sx,top*sy,(Math.min(W,this.cam.x+this.vw)-left)*sx,(Math.min(H,this.cam.y+this.vh)-top)*sy);
    for(const p of this.state.players){
      if(!p.hp)continue;
      const me=p===this.me,r=me?8:6;
      oval(c,p.x*sx,p.y*sy,r,r,me?'#b4ff49':p.team===1?'#48baff':'#ff543b',me?'#fff':'#2c1828',2.2);
    }
  }
  burst(x,y,n,speed,color,duration){
    for(let i=0;i<n;i++){
      const dir=Math.random()*2*Math.PI,v=speed*(.18+.82*Math.random()),life=duration*(.54+Math.random()*.46);
      this.fx.push({x,y,vx:Math.cos(dir)*v,vy:Math.sin(dir)*v,life,max:life,r:Math.random()*6+3,color});
    }
  }
  popup(x,y,text,color){
    this.fx.push({x,y:y-24,text,color,life:.72,max:.72,vx:0,vy:-64});
  }
  effect(e){
    const [type,a,b,c,d,f,g]=e;
    if(type==='streak'){
      const label=f?'НЕУДЕРЖИМЫЙ · '+d:c===2?'ДВОЙНОЕ УБИЙСТВО':c===3?'ТРОЙНОЕ УБИЙСТВО':'СЕРИЯ ×'+c;
      if(a===this.info.id||f){
        const el=$('streak');
        el.textContent=(a===this.info.id?'':b+' · ')+label;
        el.hidden=false;clearTimeout(this.streakTimer);
        this.streakTimer=setTimeout(()=>el.hidden=true,2000);
        if(a===this.info.id)sound('up');
      }
      return;
    }
    if(type==='decoyPop'){this.burst(a,b,12,70,'#e6c38c',.25);return}
    if(['arc','blast','reflect','frost','repair','quake','flurry'].includes(type)){
      const duration=type==='arc'?.18:.38;
      this.effects.push({type,x:a,y:b,r:c,y2:d,left:duration,duration});
      if(type==='blast'){this.burst(a,b,18,148,'#ff9824',.42);sound('volcano',.36)}
      if(type==='arc')sound('plasma',.28);
      if(type==='reflect')this.burst(a,b,9,94,'#6affec',.27);
    }else if(type==='ult'){
      this.burst(c,d,24,150,TANKS[b].color,.52);
      if(a===this.info.id){
        sound('ultimate');
        this.popup(c,d,ULTS[b].name,TANKS[b].color);
      }
    }else if(type==='fire'){
      const p=this.views.get(a);
      if(p){
        p.kick=1;
        const dx=Math.cos(p.a),dy=Math.sin(p.a);
        const muzzle=barrelLengths[p.kind]*TANKS[p.kind].radius/25;
        if(p.target.flare)this.burst(p.x+dx*muzzle,p.y+dy*muzzle,12,140,'#70ffff',.26);
        for(let i=0;i<(p.kind===5?1:4);i++){
          const life=.23+.06*i,drift=Math.random()*35-17;
          this.fx.push({x:p.x+dx*muzzle,y:p.y+dy*muzzle,
            vx:dx*(95-15*i)+dy*drift,vy:dy*(95-15*i)-dx*drift-14,
            r:4+i,life,max:life,smoke:true});
        }
      }
      const own=a===this.info.id;
      const level=own?1:clamp(1-Math.hypot(b-this.me.x,c-this.me.y)/700,.02,.56);
      sound(f===5?'hornet':f===4?'volcano':f===3?'plasma':'fire',level);
      if(own)this.kick=Math.max(this.kick,f===5?.62:f===4?3.4:f===1?3:1.2);
    }else if(type==='hit'){
      const p=this.views.get(d);
      if(p)p.flash=1;
      this.burst(a,b,7,96,'#ffe347',.24);
      if(d===this.info.id||f===this.info.id){
        if(d===this.info.id)this.kick=4;
        this.popup(a,b,'−'+c,d===this.info.id?'#ff9887':'#fff678');
        sound('hit');
      }
    }else if(type==='pop')this.burst(a,b,5,81,shotColors[c],.22);
    else if(type==='heal'){
      this.popup(c,d,'+'+b,'#baff55');
      this.burst(c,d,10,78,'#7fff34',.4);
      if(a===this.me.id)sound('up',.65);
    }else if(type==='out'){
      this.burst(c,d,14,90,'#4a3844',.82);
      this.burst(c,d,24,147,'#ff7b24',.54);
      this.burst(c,d,17,210,'#ffe96e',.38);
      sound('out',clamp(1-Math.hypot(this.me.x-c,this.me.y-d)/800,.05,.9));
      if(b===this.info.id&&this.replay){
        const score=this.me.kills-(this.prevKills||0)+(this.rx-(this.lastFrag||-5000)<3000?3:0)+(this.state.players.find(v=>v.id===a)?.boss?8:0);
        this.prevKills=this.me.kills;this.lastFrag=this.rx;
        this.replay.highlight(score,this.rx);
      }
      if(b===this.info.id)this.popup(c,d,'+1 очко','#ffda3e');
      const msg=document.createElement('div');
      const sep=document.createElement('b');sep.textContent='×';
      msg.append(g,sep,f);
      $('feed').append(msg);
      if($('feed').children.length>3)$('feed').firstChild.remove();
      setTimeout(()=>msg.remove(),3000);
    }
  }
  particles(c,dt){
    this.fx=this.fx.filter(p=>p.life>0).slice(-360);
    for(const p of this.fx){
      p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
      const a=Math.max(0,p.life/p.max);
      c.globalAlpha=Math.min(1,a*2);
      if(p.smoke){
        c.globalAlpha=a*.52;
        const r=p.r*(2.1-a*1.6);
        oval(c,p.x,p.y,r,r*.88,'#8b766a');
        oval(c,p.x-1,p.y-2,r*.92,r*.78,'#fff3db');
      }else if(p.chip){
        c.save();c.translate(p.x,p.y);c.rotate(p.angle+6*(p.max-p.life));
        c.fillStyle=p.color;c.fillRect(-p.r*a,-p.r*a/2,p.r*a*2,p.r*a);c.restore();
      }else if(p.text){
        c.font='900 21px Arial, sans-serif';c.textAlign='center';c.textBaseline='middle';
        c.lineWidth=4;c.strokeStyle='#24172f';c.strokeText(p.text,p.x,p.y);
        c.fillStyle=p.color;c.fillText(p.text,p.x,p.y);
      }else{
        const r=p.r*a;
        oval(c,p.x,p.y,r,r,p.color);
      }
    }
    c.globalAlpha=1;
  }
  paint(now){
    if(!this.me)return;
    const dt=clamp((now-(this.last||now-16))/1000,.001,.05);
    this.last=now;
    const me=this.me,age=Math.max(0,now-this.rx),c=this.ctx;
    const own=this.views.get(me.id);
    const m=this.state.match;
    const {cols,w:W,h:H}=this.map;
    const focus=me.out?([...this.views.values()].find(v=>v.hp&&!v.target.decoyAlly&&ally(me,v.target))||[...this.views.values()].find(v=>v.hp&&!v.target.decoyAlly)||own):own;
    this.follow(focus);
    for(const q of this.views.values()){
      if(!q.hp)continue;
      const d=q.target;
      const t=1-Math.exp(-dt*(q===own?32:22));
      const oldX=q.x,oldY=q.y;
      q.x=blend(q.x,d.x,t);q.y=blend(q.y,d.y,t);
      this.tracks.move(q,oldX,oldY,now);
      q.body=rotateToward(q.body,d.body,TANKS[q.kind].hullRate,dt*(d.active?ULTS[q.kind].turn??1:1));
      // Follow the authoritative barrel angle even while firing or changing aim.
      q.a=turnTurret(q.a,d.a,q.kind,dt*(d.active&&q.kind===0?ULTS[0].turret:1));
      q.kick=Math.max(0,q.kick-dt*5.5);
      q.flash=Math.max(0,q.flash-dt*6);
    }
    this.follow(focus);
    const shake=()=>this.reduced?0:(Math.random()-.5)*this.kick;
    this.kick=Math.max(0,this.kick-17*dt);
    const sc=this.zoom*this.dpr;
    c.setTransform(sc,0,0,sc,Math.round(sc*(-this.cam.x+shake())),Math.round(sc*(-this.cam.y+shake())));
    c.lineCap='round';c.lineJoin='round';
    if(this.cam.x<6||this.cam.y<6||this.cam.x+this.vw>W-6||this.cam.y+this.vh>H-6)
      c.drawImage(this.scene,-border,-border,W+2*border,H+2*border);
    c.drawImage(this.ground,0,0,W,H);
    this.tracks.draw(c,now);
    if(this.map.atlasMode){
      for(const [i,hp] of m.coverDamage||[]){
        const {x,y}=center(i,cols);
        line(c,x-30,y-21,x-12,y-10,3,'#2a3431');
        line(c,x-12,y-10,x-20,y+4,3,'#2a3431');
        line(c,x-20,y+4,x+5,y+19,3,'#2a3431');
        if(hp===1){
          const glow='#ffd875';
          line(c,x+22,y-22,x+7,y-4,4,'#2a3431');
          line(c,x+7,y-4,x+28,y+13,4,'#2a3431');
          line(c,x+8,y-5,x+19,y+3,1.6,glow);
        }
      }
      for(const i of m.broken||[]){
        const {x,y}=center(i,cols);
        oval(c,x,y,34,26,'#17282578');
        for(let j=0;j<8;j++){
          const a=j*2.4,l=17+(j*7)%23,u=x+Math.sin(a)*l,v=y+Math.cos(a)*l*.7;
          shape(c,[u-4,v+5,u-2,v-3,u+5,v-4,u+6,v+3],j%2?'#bba267':'#746d51','#26372e',1.3);
        }
      }
    }
    groundFX(c,m,now);
    if(m.meteor)oval(c,m.meteor.x,m.meteor.y,105,105,'#ff392944','#ffdf55',4+2*Math.sin(now/70));
    for(const [type,x,y,r,delay,left,id] of this.state.fields){
      c.save();
      const friendly=id===me.id,color=friendly?'#75ffbf':'#ff5239';
      if(type==='gas'){
        c.globalAlpha=Math.min(.8,left/1500);
        oval(c,x,y,r,r,'#8bf52542','#cdff5655',1.5);
        for(let i=0;i<6;i++)oval(c,x+31*Math.cos(i+x),y+30*Math.sin(i+y+now*.001),18,17,'#baff432b');
      }else if(type==='mine'){
        oval(c,x,y+3,13,11,'#1c172577');
        oval(c,x,y,12,10,'#354036',color,2);
        oval(c,x,y,5,4,delay?'#848d87':Math.sin(now/100)>0?color:'#fff');
      }else if(delay<=850){
        const t=clamp((delay-age)/850,0,1);
        oval(c,x,y,r,r,friendly?'#00ff9b18':'#ff311d29',color,2);
        oval(c,x,y,r*t,r*t,'transparent',color,3);
        c.strokeStyle=color;c.beginPath();c.moveTo(x-11,y);c.lineTo(x+11,y);c.moveTo(x,y-11);c.lineTo(x,y+11);c.stroke();
        oval(c,x,y-215*t*t,7,11,'#353043','#ffbe60',2);
      }
      c.restore();
    }
    if(me.hp&&me.kind===12){
      const x=clamp(own.x+this.range*Math.cos(this.aim),10,W-10);
      const y=clamp(own.y+this.range*Math.sin(this.aim),10,H-10);
      c.save();c.setLineDash([9,6]);
      oval(c,x,y,83,83,'#fff2','#fff',2);c.restore();
      oval(c,x,y,5,5,'#ffd500','#382020',2);
    }
    for(const [x,y,left] of this.state.zones){
      c.save();c.globalAlpha=Math.min(1,left/450);
      oval(c,x,y,ULTS[4].radius,ULTS[4].radius,'#ff4a003d','#ff913b99',1.5);
      for(let j=0;j<8;j++){
        const a=j*2.4+x,r=(12+j*3)*ULTS[4].radius/46,h=9+5*Math.sin(now*.012+j+x);
        const xx=x+Math.cos(a)*r,yy=y+Math.sin(a)*r;
        oval(c,xx,yy-h/2,6,h,'#ff5900bf');
        oval(c,xx,yy,3,h*.55,'#ffdf5d');
      }
      c.restore();
    }
    this.map.heals.forEach((p,i)=>{if(this.state.heals[i])pack(c,p.x,p.y,now)});
    for(const b of this.bullets.values()){
      const delta=Math.min(65,age)/1000;
      b.x=blend(b.x+b.vx*dt,b.tx+b.vx*delta,.46);
      b.y=blend(b.y+b.vy*dt,b.ty+b.vy*delta,.46);
      if(b.special){
        const missile=b.k===5;
        this.burst(b.x,b.y,1,22,missile?'#f6f7ffac':'#ff7029',missile?.4:.22);
        c.save();c.translate(b.x,b.y);c.rotate(Math.atan2(b.vy,b.vx));
        oval(c,0,0,missile?13:10,missile?5:9,missile?'#f7f5dd':'#ffde44',missile?'#453845':'#ff5714',3);
        oval(c,missile?8:0,0,4,4,missile?'#ff4331':'#fffada');
        c.restore();
      }else shot(c,b.x,b.y,b.k,b.vx,b.vy);
    }
    for(const p of this.views.values())if(p.hp){
      c.save();
      if(p.target.active&&p.kind!==MIRAGE){
        const k=p.kind,color=TANKS[k].color;
        c.lineWidth=3;c.strokeStyle=color;c.fillStyle=color+'33';
        c.beginPath();
        const count=k===1?6:32;
        for(let j=0;j<count;j++){
          const a=j*2*Math.PI/count,r=k===1?46:k===0?38+5*Math.sin(j*13+now*.03):37;
          c.lineTo(p.x+r*Math.cos(a),p.y+r*Math.sin(a));
        }
        c.closePath();c.fill();c.stroke();
        if(k===19||k===24||k===25){
          const r=ULTS[k].radius;
          oval(c,p.x,p.y,r,r,color+'14',color+'99',2);
          if(!this.reduced){
            const t=(now%1000)/1000;
            const ring=r*(k===25?1-t:t);
            oval(c,p.x,p.y,ring,ring,'#0000',color+'66',2);
          }
        }
        if(k===13){
          c.save();c.translate(p.x,p.y);
          const r=ULTS[k].radius;
          oval(c,0,0,r,r,'#13e9db14','#6affec99',1.6);
          if(!this.reduced)c.rotate(now*.004);
          for(let i=0;i<5;i++){
            c.rotate(2*Math.PI/5);
            c.beginPath();c.moveTo(r,0);c.quadraticCurveTo(r*.98,r*.62,r*.34,r*.78);
            c.quadraticCurveTo(r,r*.68,r,0);c.fillStyle='#80fff5cd';c.fill();
            oval(c,r,0,3,3,'#f3ffff');
          }
          c.restore();
        }
        if(k===3)c.globalAlpha=.42;
        if(!this.reduced&&(k===0||k===2||k===3)){
          for(const s of [-16,16])this.burst(p.x-23*Math.cos(p.body)-s*Math.sin(p.body),
            p.y-23*Math.sin(p.body)+s*Math.cos(p.body),1,35,color,.33);
        }
      }
      if(p.kind===MIRAGE&&p.target.active)c.globalAlpha=.33;
      if(p.target.decoyAlly){
        c.save();c.setLineDash([5,5]);oval(c,p.x,p.y,36,36,'#0000','#ffe1a7a0',2);c.restore();
      }
      if(p.target.team)oval(c,p.x,p.y,37,37,'#0000',p.target.team===1?'#32baff':'#ff413c',5);
      if(p.target.boss){c.translate(p.x,p.y);c.scale(1.55,1.55);c.translate(-p.x,-p.y)}
      if(p.target.skin)c.filter=['none','hue-rotate(155deg) saturate(1.6)','sepia(1) saturate(3)','hue-rotate(260deg) saturate(2)'][p.target.skin];
      tank(c,p,now,p===own);
      c.filter='none';
      if(p.target.skin===2){
        c.save();c.translate(p.x,p.y);c.rotate(p.body);
        for(let j=-1;j<=1;j++)rect(c,j*11-4,-14,6,28,2,'#583b2080');
        c.restore();
      }
      const status=p.target;
      if(status.frozen){
        oval(c,p.x,p.y,36,36,'#74ddff99','#d2fcff',3);
        c.fillStyle='white';c.font='bold 20px Arial';c.textAlign='center';
        c.fillText('❄ '+Math.ceil(status.frozen/1000),p.x,p.y+6);
      }else if(status.slow)oval(c,p.x,p.y,32,32,'#4fcfff40','#77e4ff',2);
      if(status.poison&&Math.random()<.45)this.burst(p.x,p.y,2,64,'#caff12',.45);
      c.restore();
    }
    for(const p of this.views.values())if(p.hp){
      c.save();if(p.kind===MIRAGE&&p.target.active)c.globalAlpha=.45;
      label(c,p,p===own);c.restore();
    }
    this.effects=this.effects.filter(e=>(e.left-=dt)>0);
    for(const e of this.effects){
      c.save();const t=e.left/e.duration;c.globalAlpha=t;
      if(e.type==='arc'){
        c.beginPath();c.moveTo(e.x,e.y);
        for(let i=1;i<13;i++)c.lineTo(blend(e.x,e.r,i/13)+Math.random()*14-7,blend(e.y,e.y2,i/13)+Math.random()*14-7);
        c.lineTo(e.r,e.y2);
        c.strokeStyle='#227dff';c.lineWidth=9;c.stroke();
        c.strokeStyle='#dcffff';c.lineWidth=3;c.stroke();
      }else{
        const r=e.r*(1-t*t),color=e.type==='blast'?'#ffac39':e.type==='frost'?'#8befff':e.type==='repair'?'#62ff92':e.type==='quake'?'#ff9027':e.type==='flurry'?'#ff79bb':'#6cffe2';
        oval(c,e.x,e.y,r,r,color+'66',color,4);
      }
      c.restore();
    }
    this.particles(c,dt);
    weather(c,m,focus,this.reduced?0:now);
    flags(c,m);
    if(this.replay){
      if(me.hp&&!m.result&&!m.break&&!m.intermission&&!m.waiting&&!m.prep&&!document.hidden)this.replay.record(now);
      else this.replay.draw(now);
    }
    c.setTransform(this.dpr,0,0,this.dpr,0,0);
    for(const joy of Object.values(this.joys)){
      oval(c,joy.x,joy.y,48,48,'#1832544d','#ffffffac',2);
      oval(c,joy.x+joy.dx*46,joy.y+joy.dy*46,20,20,'#ffffff90','#fff');
    }
    $('charge').style.width=clamp(1-(me.reload-age)/(TANKS[me.kind].reload*(m.mode==='chaos'?.5:1)*(me.active?1/(ULTS[me.kind].rate??1):1)),0,1)*100+'%';
    if(!me.hp){
      const left=clamp(me.wait-age,0,m.opt.respawn);
      $('timer').textContent=Math.max(1,Math.ceil(left/1000));
      $('timebar').style.width=(left/m.opt.respawn*100)+'%';
    }
  }
}
