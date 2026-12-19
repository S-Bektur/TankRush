import { CLASSES, roster, settings, ULTS, TANKS } from '../shared/rules.mjs';

export const $=id=>document.getElementById(id);
const paths={
  chevron:'<path d="m9 5 7 7-7 7" stroke-width="3.2"/>',
  volume:'<path fill="currentColor" stroke="none" d="M2 8h4l6-5v18l-6-5H2Z"/><path d="M16 8q4 4 0 8M19 4q7 8 0 16"/>',
  mute:'<path fill="currentColor" stroke="none" d="M2 8h4l6-5v18l-6-5H2Z"/><path d="m16 9 6 6m0-6-6 6"/>',
  expand:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  shrink:'<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
  help:'<circle cx="12" cy="12" r="9.6"/><path d="M9 9q.3-2.5 3.1-2.5c3.2 0 4.1 3.4 1.1 5-1 .5-1.2.9-1.2 1.9m0 3.5v.05"/>',
  shield:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 1 22 5Q23 18 12 23 1 18 2 5ZM12 5v13q6-4 6-10Z"/>',
  power:'<path stroke="none" fill="currentColor" d="M11 0l3 7 7-4-2 8 5 2-7 3 2 7-7-4-7 4 1-7-6-3 6-4-2-6 6 4Z"/>',
  speed:'<path stroke-width="3.4" d="m4 5 7 7-7 7m10-14 7 7-7 7"/>',
  turret:'<circle cx="12" cy="12" r="5"/><path d="M12 12l8-8M4 7a9.4 9.4 0 1017 7M2 3l2 4 4-2"/>',
  reload:'<path d="M4 10a8.5 8.5 0 0114-4l2 3m0-5v5h-5M20 14a8.5 8.5 0 01-14 4l-2-3m0 5v-5h5"/>',
  user:'<circle cx="12" cy="7" r="4.7" fill="currentColor" stroke="none"/><path fill="currentColor" stroke="none" d="M3 20c0-9 18-9 18 0q0 1.5-1.6 1.5H4.6Q3 21.5 3 20Z"/>',
  dice:'<g transform="rotate(13,12,12)"><rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor" stroke="none"/><path stroke="#102342" stroke-width="2.8" d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/></g>',
  plus:'<path stroke-width="3.9" d="M4 12h16M12 4v16"/>',
  minus:'<path stroke-width="3.9" d="M4 12h16"/>',
  login:'<path stroke-width="2.8" d="M12 3h8v18h-8M2 12h12M9 7l5 5-5 5"/>',
  exit:'<path d="M12 3H4v18h8M9 12h13m-5-5 5 5-5 5"/>',
  play:'<path fill="currentColor" d="M6 4v16l14-8Z"/>',
  check:'<path stroke-width="4.3" d="m5 12 4.3 4.8L19 7"/>',
  hash:'<path d="M10 3 6 21M18 3l-4 18M4 9h17M3 15h17"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  cup:'<path d="M6 4h12v4c0 9-12 9-12 0ZM6 5H2q0 7 6 7m10-7h4q0 7-6 7m-4 3v5m-5 1h10"/>',
  people:'<circle cx="9" cy="8" r="4"/><path d="M2 20v-1c0-6 14-6 14 0v1M16 4q6 3.5 0 8m3 3q3 1 3 5"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M4 16H3V5q0-2 2-2h10v1"/>'
};
export const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">'+paths[k]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
export const tick='<span class="tick">'+icon('check')+'</span>';
export const art=i=>'art/'+i+'.webp';
const tones=['#1555bb','#ad1934','#34792b','#6016ab','#b43b10','#76510c','#2e7bb0','#283dcc','#932144','#566f29','#207687','#477b12','#694332','#006561','#a31959','#0f704b','#963b15','#965600','#612396','#077463','#a01a22','#134797','#507813','#9c4608','#9e7916','#6223a1','#59462e'];
export const tankShortcut=code=>['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Minus','Equal','Backspace','BracketLeft','BracketRight','Backslash','Semicolon'].indexOf(code);
export function tankButtons(root,onPick,available=roster){
  root.innerHTML=available.map(i=>{const tank=TANKS[i];return '<button type="button" class="choice" style="--glow:'+tank.color+';--dark:'+tones[i]+'" data-kind="'+i+'" title="'+tank.name+' · '+tank.group+(CLASSES.includes(tank.role)?'':' · '+tank.role)+'"><span class="burst"></span><img src="'+art(i)+'" alt=""><b>'+tank.name+'</b>'+tick+'</button>'}).join('');
  const buttons=[...root.children];
  for(const btn of buttons)btn.onclick=()=>onPick(Number(btn.dataset.kind));
  const filters=$(root.id+'Classes');
  filters.replaceChildren();
  function filter(group){
    for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.group===group));
    for(const b of buttons)b.hidden=!!group&&TANKS[b.dataset.kind].group!==group;
  }
  for(const group of ['',...CLASSES]){
    const ids=available.filter(i=>!group||TANKS[i].group===group);
    if(!ids.length)continue;
    const b=document.createElement('button');
    b.type='button';b.dataset.group=group;
    b.textContent=({'':'Все','Лёгкий':'Лёгкие','Средний':'Средние','Тяжёлый':'Тяжёлые'})[group]+' '+ids.length;
    b.onclick=()=>{
      filter(group);
      root.scrollLeft=0;
      if(root.id==='tanks'&&!buttons.some(btn=>!btn.hidden&&btn.getAttribute('aria-pressed')==='true'))onPick(ids[0]);
    };
    filters.append(b);
  }
  root.resetGroup=()=>filter('');
  filter('');
}
export function mark(root,chosen){
  if(root.id==='tanks'&&root.querySelector('[data-kind="'+chosen+'"]')?.hidden)root.resetGroup();
  for(const btn of root.children)btn.setAttribute('aria-pressed',String(Number(btn.dataset.kind)===chosen));
}
export function showTank(i){
  const t=TANKS[i];
  mark($('tanks'),i);
  const current=$('tanks').querySelector('[aria-pressed=true]');
  $('tanks').reveal?.(current);
  const u=ULTS[i],hint=$('skillInfo');
  hint.firstElementChild.style.color=t.color;
  hint.lastElementChild.textContent=u.info;
  $('tankName').textContent=t.name;
  $('role').textContent=t.group;
  hint.firstElementChild.textContent=(CLASSES.includes(t.role)?'':t.role+' · ')+(settings.ults?u.icon+' '+u.name+' · ПКМ':'Ульты отключены');
  if(!settings.ults)hint.lastElementChild.textContent='';
  $('hullRate').textContent=t.hullRate+'°/с';
  for(const key of ['accelTime','brakeTime']){
    $(key).textContent=t[key].toFixed(2).replace('.',',')+' с';
  }
  $('role').style.color=t.color;
  const hero=$('hero');
  hero.src=art(i);
  hero.dataset.kind=i;
  hero.alt=t.name;
  hero.classList.remove('pop');
  void hero.offsetWidth;
  hero.classList.add('pop');
  const stats=[
    ['shield','Броня',t.hp,236,'#46baff','ед.'],
    ['power','Урон',t.damage,90,'#ff664b',t.burst>1?'ед. за очередь':'ед. за выстрел'],
    ['speed','Скорость',t.speed,315,'#9ce83b','ед. в секунду'],
    ['reload','Темп огня',Math.round(60000/t.reload),209,'#ffce33',t.burst>1?'очередей в минуту':'выстрелов в минуту'],
      ['turret','Башня',t.turretSpeed,390,'#ce9bff','градусов в секунду']
  ];
  $('stats').innerHTML=stats.map(([key,name,n,max,c,unit])=>{
    const bits=Array.from({length:10},(_,j)=>'<i class="'+(j<Math.round(n/max*10)?'active':'')+'"></i>').join('');
    const count=t.volley.length*t.burst;
    const multi=key==='power'&&count>1;
    const value=key==='turret'?n+'°/с':multi?count+'×'+(n/count):n;
    return '<div class="stat" style="--bar:'+c+'" title="'+n+' '+unit+'">'+icon(key)+'<span>'+name+'</span><div class="meter">'+bits+'</div><b class="number'+(multi||key==='turret'?' multi':'')+'">'+value+'</b></div>';
  }).join('');
}
let toastTimer;
export function toast(text){
  $('toast').textContent=text;
  $('toast').hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').hidden=true,3400);
}
export function get(key,fallback){
  try{return localStorage.getItem('tankrush-'+key)??fallback}catch{return fallback}
}
export function save(key,value){try{localStorage.setItem('tankrush-'+key,value)}catch{}}
let ctx, noise, soundOn=get('sound','1')!=='0';
export function enableAudio(){
  if(!soundOn||!window.AudioContext)return;
  if(!ctx){
    ctx=new AudioContext();
    noise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.5),ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  }
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
}
function tone(from,to,secs,gain,type='sine',delay=0){
  if(!soundOn||!ctx||ctx.state!=='running')return;
  const t=ctx.currentTime+delay,volume=ctx.createGain();
  let source;
  if(type==='noise'){
    source=ctx.createBufferSource();
    source.buffer=noise;
    const filter=ctx.createBiquadFilter();
    filter.type='lowpass';
    filter.frequency.setValueAtTime(from,t);
    filter.frequency.exponentialRampToValueAtTime(to,t+secs);
    source.connect(filter).connect(volume);
  }else{
    source=ctx.createOscillator();
    source.type=type;
    source.frequency.setValueAtTime(from,t);
    source.frequency.exponentialRampToValueAtTime(to,t+secs);
    source.connect(volume);
  }
  volume.gain.setValueAtTime(.0001,t);
  volume.gain.linearRampToValueAtTime(gain,t+.005);
  volume.gain.exponentialRampToValueAtTime(.0001,t+secs);
  volume.connect(ctx.destination);
  source.start(t);source.stop(t+secs+.01);
}
export function sound(type,level=1) {
  if(type==='ready')[660,880,1320].forEach((f,i)=>tone(f,f,.22,.065,'sine',i*.08));
  if(type==='ultimate'){tone(85,550,.34,.12,'triangle');tone(1800,75,.42,.13,'noise')}
  if(type==='pick'){tone(410,750,.085,.08*level,'triangle');tone(800,1200,.1,.035,'sine',.04)}
  if(type==='fire'){tone(165,36,.24,.21*level);tone(4200,230,.16,.16*level,'noise')}
  if(type==='plasma')tone(1180,95,.27,.115*level,'triangle');
  if(type==='hornet'){tone(420,90,.09,.13*level,'triangle');tone(5300,580,.07,.11*level,'noise')}
  if(type==='volcano'){
    tone(145,35,.31,.23*level);
    tone(3800,165,.29,.21*level,'noise');
    tone(570,58,.18,.09*level,'triangle',.025);
  }
  if(type==='hit')tone(790,260,.09,.074*level,'triangle');
  if(type==='out'){tone(100,32,.45,.26*level);tone(2100,110,.49,.33*level,'noise')}
  if(type==='up'){[330,494,660].forEach((v,i)=>tone(v,v,.16,.065*level,'triangle',i*.066))}
}
function soundLabels(){
  $('sound').innerHTML=icon(soundOn?'volume':'mute');
  $('sound').title=soundOn?'Выключить звук':'Включить звук';
  $('sound').setAttribute('aria-pressed',String(soundOn));
  $('battleSound').innerHTML=icon(soundOn?'volume':'mute')+(soundOn?'Выключить звук':'Включить звук');
}
soundLabels();
$('sound').onclick=$('battleSound').onclick=()=>{
  soundOn=!soundOn;
  save('sound',soundOn?'1':'0');
  enableAudio();
  soundLabels();
  sound('pick');
};
document.addEventListener('pointerdown',enableAudio);
$('full').hidden=!document.fullscreenEnabled;
$('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{toast('Полный экран недоступен')}
};
document.addEventListener('fullscreenchange',()=>{
  $('full').innerHTML=icon(document.fullscreenElement?'shrink':'expand');
  $('full').title=document.fullscreenElement?'Свернуть':'На весь экран';
});
