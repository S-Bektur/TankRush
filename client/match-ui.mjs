import {career} from './career.mjs';
import { MODES,teams } from '../shared/modes.mjs';
import {W,H,MAPS,TANKS} from '../shared/rules.mjs';
import { $, sound } from './ui.mjs';
import { oval,rect,line,shape } from './terrain.mjs';

const colors=['#ffdf54','#48baff','#ff535f'];
const team=t=>t===1?'Синие':'Красные';
const bonus={power:'Урон',armor:'Броня',speed:'Скорость'};
const icon={power:'⚡',armor:'✚',speed:'»'};
const clock=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
function button(root,text,fn){
  const b=document.createElement('button');b.textContent=text;b.onclick=fn;root.append(b);return b;
}
function panel(b,m){
  const root=$('matchPanel'),a=m.result;
  const phase=a?'end':m.break?'upgrade':'';
  root.hidden=!phase;
  if(!phase){b.phase='';return}
  if(b.phase!==phase){
    b.phase=phase;b.release();
    if($('modal').open)$('close').click();
    root.innerHTML='<h2></h2><p></p><div class="standing"></div><strong></strong><div class="decide"></div>';
    const choices=root.querySelector('.decide');
    if(a){
      root.querySelector('h2').textContent=a.winner==='Ничья'||m.mode==='survival'?a.winner:'Победа · '+a.winner;
      root.querySelector('p').textContent='MVP ★ '+a.mvp;
      const grid=document.createElement('table');
      grid.innerHTML='<tr><th>Игрок</th><th>Убил</th><th>Погиб</th><th>Урон</th><th>Очки</th></tr>';
      for(const [name,k,d,damage,pts,t] of a.rows){
        const row=grid.insertRow();
        for(const v of [name,k,d,damage,pts])row.insertCell().textContent=v;
        if(t)row.cells[0].style.color=colors[t];
      }
      root.querySelector('.standing').append(grid);
      a.maps.forEach(map=>button(choices,'',()=>{b.vote=map;b.send({type:'vote',map});sound('pick')}));
      const award=career.finish(b.me,m);
      root.querySelector('p').textContent+=' · '+award;
      if(b.replay?.best)button(root,'▶ Лучший момент',()=>b.replay.playBest());
      sound('up');
    }else{
      root.querySelector('h2').textContent='Волна '+m.wave+' пройдена';
      root.querySelector('p').textContent='Выберите улучшение до конца матча';
      for(const [stat,name] of Object.entries(bonus)){
        const btn=button(choices,name+' '+({armor:'+25',power:'+18%',speed:'+12%'})[stat],()=>{
          b.send({type:'upgrade',stat});btn.setAttribute('aria-pressed','true');sound('pick');
        });
        btn.dataset.stat=stat;
      }
    }
    button(root,'Выйти в гараж',()=>$('leave').click()).id='exitMatch';
  }
  root.querySelector('strong').textContent=a?'Следующая карта · '+a.left+' с':'До новой волны · '+m.break+' с';
  root.querySelectorAll('.decide button').forEach((btn,i)=>{
    if(a){
      btn.textContent=MAPS[a.maps[i]].name+' · '+a.votes[i];
      btn.setAttribute('aria-pressed',String(b.vote===a.maps[i]));
    }else btn.disabled=!b.me.upgrade||b.me.boost[btn.dataset.stat]>=5;
  });
}

export function hud(b){
  const {match:m,players}=b.state,p=b.me;
  const mode=m.mode,live=players.filter(q=>!q.out).length;
  let title=MODES[mode][0],status='';
  if(teams(mode)){
    title+=' · '+team(p.team);
    status=mode==='siege'?'🔵 '+m.bases[0].hp+'   ·   '+m.bases[1].hp+' 🔴':'🔵 '+m.score.join('  :  ')+' 🔴  / '+(mode==='flag'?3:30);
    if(m.flags.some(f=>f.carrier===p.id))status+=' · На базу!';
  }
  if(mode==='flag'&&m.tactics?.[p.team-1]){
    const t=m.tactics[p.team-1];
    if(t.note)status+=' · '+t.note;
    else if(t.escort)status+=' · Бот прикрывает флаг';
    else if(t.recover)status+=' · Бот возвращает флаг';
  }
  if(mode==='elimination'){
    title=team(p.team)+' · Раунд '+Math.max(1,m.leg)+' · '+m.score.join(' : ')+' / 3';
    const alive=t=>players.filter(q=>q.team===t&&!q.out).length;
    status=m.intermission?(m.legWinner?team(m.legWinner)+' выиграли':'Ничья')+' · старт через '+m.intermission+' с':
      'В строю '+alive(1)+' на '+alive(2)+' · '+clock(m.legTime);
  }
  if(mode==='duel')status=players.map(q=>q.points).join(' : ')+' · до 5';
  if(mode==='survival')status='Волна '+m.wave+'/10 · врагов '+players.filter(q=>q.bot&&!q.out).length;
  if(mode==='royale')status='В живых '+live+' · одна жизнь';
  if(mode==='race')status='Танк '+(m.opt.kinds.indexOf(p.kind)+1)+' / '+m.opt.kinds.length;
  if(mode==='hill')status=p.points+' / 150 · лидер '+Math.max(...players.map(q=>q.points));
  if(mode==='chaos')status=p.kills+' / 30';
  if(mode==='solo')status='Уничтожения · '+p.kills;
  if(m.opt.hunt){title='Охота на босса';status='Броня босса · '+(players.find(q=>q.boss)?.hp||0)}
  if(m.opt.modifier==='fog')status+=' · Туман';
  else if(m.storm)status+=' · Буря';
  if(m.opt.modifier==='moon')status+=' · Низкая гравитация';
  if(m.opt.modifier==='meteor')status+=' · Метеориты';
  if(m.time)title+=' · '+clock(m.time);
  if(m.prep)status='Старт через '+m.prep+' с · '+players.length+'/'+m.opt.cap;
  if(m.waiting)status='Ждём соперника · '+b.info.code;
  if(p.out)status='Наблюдение · '+status;
  const perks=Object.entries(p.boost).filter(([,n])=>n).map(([key,n])=>icon[key]+n).join(' ');
  if(perks)status+=' · '+perks;
  const objective=$('objective');
  if(b.lastStatus!==title+status){
    objective.textContent=title;
    const small=document.createElement('small');small.textContent=status;objective.append(small);
    b.lastStatus=title+status;
  }
  $('solo').hidden=true;
  $('ultimate').hidden=!m.opt.ults;
  $('death').hidden=!!p.hp||p.out||!!m.result||!!m.break||m.waiting;
  const locked=mode==='race'||mode==='chaos';
  $('changeClasses').hidden=$('change').hidden=locked;
  $('death').querySelector('p').textContent=locked?(mode==='race'?'Продолжайте гонку вооружений':'Следующий танк выбирается случайно'):'Выберите танк для следующей жизни';
  const choose=mode==='elimination'&&p.out&&!m.result;
  $('nextPick').hidden=!choose||!!b.picking;
  $('watch').hidden=!choose;
  if(choose){
    $('death').hidden=!b.picking;
    $('death').querySelector('p').textContent='Выберите танк на следующий раунд';
    $('nextPick').textContent='Следующий раунд · '+TANKS[b.pending??p.next].name;
  }
  $('death').classList.toggle('nextRound',mode==='elimination');
  panel(b,m);
}
export function groundFX(c,m,now,mini=false){
  const {w:W,h:H}=MAPS[m.map];
  if(m.mode==='survival'||m.mode==='elimination'){
    for(const [i,h] of m.homes.entries()){
      if(i&&m.mode==='survival')continue;
      oval(c,h.x,h.y,68,68,colors[i+1]+'24',colors[i+1],mini?8:3);
      if(!mini){c.fillStyle='#132543bd';c.textAlign='center';c.font='900 14px Arial';c.fillText('БАЗА',h.x,h.y-38)}
    }
  }
  if(m.zone){
    const {x,y,r}=m.zone;
    c.save();
    if(m.mode==='royale'){
      c.beginPath();c.rect(0,0,W,H);c.arc(x,y,r,0,2*Math.PI,true);c.fillStyle='#bc25686b';c.fill('evenodd');
    }
    oval(c,x,y,r,r,m.mode==='hill'?'#ffdf5c42':'#0000',m.mode==='hill'?'#ffe45b':'#7aeaff',mini?10:5);
    c.restore();
  }
  if(!mini){
    for(const b of m.bridges){
      const {x,y}=b;
      if(!b.hp){rect(c,x-41,y-41,82,82,0,'#28afd3');continue}
      for(let i=-4;i<=4;i++){
        const u=x+i*9;
        rect(c,u-4,y-39,8,78,1,i%2?'#bb7436':'#d88d44','#713819',1);
        line(c,u-3,y-36,u-3,y+36,1.3,'#ffcb72');
        line(c,u+1,y-25+i,u+2,y+8+i,1,'#965628');
      }
      for(const s of [-33,33])line(c,x-40,y+s,x+40,y+s,5,'#774225');
      for(const s of [-33,33]){
        line(c,x-40,y+s-2,x+40,y+s-2,1.6,'#ffdf98');
        for(let i=-36;i<40;i+=18)oval(c,x+i,y+s,1.8,1.8,'#ffedbe','#452c24',1);
      }
      if(b.hp<4)line(c,x-25,y,x-25+b.hp*13,y,5,'#f84');
    }
    for(const {x,y} of m.platforms){
      rect(c,x-39,y-35,78,70,7,'#4e657b','#ffc33e',4);
      for(const j of [-17,0,17])shape(c,[x+j-5,y-16,x+j+5,y,x+j-5,y+16,x+j+3,y+16,x+j+13,y,x+j+3,y-16],'#ffdc68');
    }
    for(const {x,y} of m.barrels){
      rect(c,x-18,y-19,36,43,8,'#d53225','#481e21',3);
      oval(c,x,y-14,17,9,'#ff7453','#611a21',3);
      line(c,x-16,y+9,x+16,y+9,7,'#ffeb8d');
      line(c,x-13,y-4,x-13,y+18,3,'#ffaf7e');
      line(c,x+13,y-4,x+13,y+18,4,'#952121');
      oval(c,x,y-15,13,6,'#df3b21','#ffbb75',1);
      oval(c,x+6,y-14,4,3,'#391c24');
    }
  }
  for(const {x,y,stat} of m.bonuses){
    const a={armor:'#42eb82',speed:'#60e9ff',power:'#ffc452'}[stat];
    oval(c,x,y,20,20,'#192540',a,4);
    if(!mini){c.fillStyle=a;c.textAlign='center';c.font='900 24px Arial';c.fillText(icon[stat],x,y+8)}
  }
  if(m.flags.length)m.homes.forEach(({x,y},i)=>oval(c,x,y,63,63,colors[i+1]+'42',colors[i+1],5));
  for(const {x,y,team:t,hp} of m.bases){
    rect(c,x-44,y-44,88,88,13,'#172945',colors[t],6);
    for(const a of [-32,32])oval(c,x,y+a,17,17,colors[t],'#142444',4);
    rect(c,x-44,y-63,88*hp/3000,9,3,colors[t]);
    c.fillStyle='white';c.font='bold 20px Arial';c.textAlign='center';c.fillText('ШТАБ',x,y+7);
  }
}
export function flags(c,m){
  for(const f of m.flags){
    const {x,y,team:t}=f;
    line(c,x,y-(f.carrier?48:8),x,y-86,5,'#fff');
    shape(c,[x,y-86,x+52,y-70,x,y-52],colors[t],'#182236',3);
  }
}
export function weather(c,m,p,now){
  const {theme,w:W,h:H}=MAPS[m.map];
  if(theme==='lava'){
    for(const [x,y] of [[440,520],[1400,680],[920,280],[920,920]]){
      for(let i=0;i<5;i++){
        const t=(now/2100+i/5)%1;
        c.save();c.globalAlpha=.32*(1-t);
        oval(c,x+20*Math.sin(i+t*2),y-88*t,10+t*27,13+t*22,'#261926');c.restore();
      }
    }
  }
  if(theme==='kyrgyz'&&m.mode!=='duel'){
    for(const [x,y] of [[440,520],[1400,680],[680,600],[1160,600]]){
      c.save();c.globalAlpha=Math.hypot(p.x-x,p.y-y)<110?.24:.81;
      for(let i=0;i<9;i++){
        const dx=x+32*Math.sin(i*2),dy=y+22*Math.cos(i*3);
        oval(c,dx,dy,26,22,'#286536','#1e5932',2);oval(c,dx-3,dy-6,22,17,'#519636');
        oval(c,dx-6,dy-12,15,8,'#86bd3f');
      }
      c.restore();
    }
  }
  if(!m.storm&&theme!=='neon')return;
  const g=c.createRadialGradient(p.x,p.y,55,p.x,p.y,m.storm?365:320);
  const col=m.opt.modifier==='fog'?'#abbcca':m.storm?'#f8bf63':'#030826';
  g.addColorStop(0,col+'00');g.addColorStop(1,col+(m.storm?'cf':'bc'));
  c.fillStyle=g;c.fillRect(-200,-200,W+400,H+400);
  if(!m.storm&&p.hp){
    c.save();c.translate(p.x,p.y);c.rotate(p.a);
    const beam=c.createLinearGradient(0,0,510,0);
    beam.addColorStop(0,'#fff8bb75');beam.addColorStop(1,'#fffaad00');
    shape(c,[16,-10,510,-300,510,300,16,10],beam);c.restore();
  }
  if(m.opt.modifier==='fog')return;
  for(let i=0;i<240;i++){
    const x=(i*797+now*(m.storm?.6:.08))%W,y=(i*241+now*(m.storm?.04:.65))%H;
    line(c,x,y,x+(m.storm?32:4),y+(m.storm?1:17),2,m.storm?'#ffe3a557':'#8ebbff55');
  }
}
