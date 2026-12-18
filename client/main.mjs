import { roster, mapIds, settings, TANKS, MAPS, MAX_PLAYERS, validTank, clamp } from '../shared/rules.mjs';
import { $, tick, tankButtons, tankShortcut, mark, showTank, toast, sound, get, save } from './ui.mjs';
import { makeGround } from './terrain.mjs';
import {career} from './career.mjs';
import { Battle } from './battle.mjs';

import {applySettings,allowedClasses,respawnTimes,MODES,FEATURES,limits,teams} from '../shared/modes.mjs';
let kind=Number(get('kind','0')),map=Number(get('map','0')),bots=3;
if(!validTank(kind))kind=roster[0];
if(!mapIds.includes(map))map=mapIds[0];
let synced=false,settingsTimer;
let socket,battle,dialog='',listTimer,waiting=false,retry=1;
const modal=$('modal');
const device=get('device','')||globalThis.crypto?.randomUUID?.()||'';
save('device',device);
const randomName=()=>['Пилот','Барс','Турбо','Тулпар','Комета','Беркут','Ракета','Буран'][Math.floor(Math.random()*8)]+'_'+Math.floor(100+Math.random()*900);
$('nick').value=get('nick','')||randomName();
$('shuffle').onclick=()=>{$('nick').value=randomName();sound('pick')};
$('nick').onchange=()=>save('nick',$('nick').value.trim());
function chooseTank(i){
  if(!validTank(i))return;
  kind=i;
  save('kind',kind);
  showTank(kind);
  sound('pick');
}
function stepTank(step){
  const list=[...$('tanks').children].filter(btn=>!btn.hidden).map(btn=>Number(btn.dataset.kind));
  chooseTank(list[(list.indexOf(kind)+step+list.length)%list.length]);
}
$('previousTank').onclick=()=>stepTank(-1);
$('nextTank').onclick=()=>stepTank(1);
const strip=$('tanks');
function updatePages(){
  $('backPage').disabled=strip.scrollLeft<1;
  $('nextPage').disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-1;
}
for(const [id,dir] of [['backPage',-1],['nextPage',1]]){
  $(id).onclick=()=>strip.scrollBy({left:dir*strip.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
strip.addEventListener('scroll',updatePages);
$('tanksClasses').addEventListener('click',updatePages);
strip.reveal=button=>{
  if(!button)return;
  const card=button.getBoundingClientRect(),view=strip.getBoundingClientRect();
  if(card.left<view.left||card.right>view.right)strip.scrollLeft+=card.left-view.left-(view.width-card.width)/2;
  updatePages();
};
new ResizeObserver(()=>strip.reveal(strip.querySelector('[aria-pressed=true]'))).observe(strip);
$('specs').onclick=()=>{
  const open=$('panel').classList.toggle('expanded');
  $('specs').setAttribute('aria-expanded',String(open));
};
tankButtons($('tanks'),chooseTank);
showTank(kind);
function chooseMap(i){
  map=i;
  if(i>=0)save('map',i);
  $('feature').textContent=FEATURES[i]||'Сервер выберет случайную доступную карту';
  $('randomMap').classList.toggle('picked',i<0);
  mark($('maps'),i);
  sound('pick');
}
function prepareMaps(){
  const root=$('maps');
  if(root.children.length)return;
  MAPS.forEach((world,i)=>{
    if(!mapIds.includes(i))return;
    const btn=document.createElement('button');
    btn.dataset.kind=i;
    btn.type='button';
    btn.className='mapPick';
    btn.innerHTML='<canvas width="460" height="300"></canvas><strong>'+world.name+'</strong>'+tick;
    const ctx=btn.firstChild.getContext('2d');
    const ground=makeGround(world,.25);
    ctx.drawImage(ground,0,0,460,300);
    btn.onclick=()=>chooseMap(i);
    root.append(btn);
  });
  mark(root,map);
  $('feature').textContent=FEATURES[map]||'Сервер выберет случайную доступную карту';
}
function changeBots(n){
  const max=$('mode').value==='survival'?0:Number($('cap').value)-1;
  bots=clamp(n,0,max);
  $('bots').textContent=bots;
  $('minus').disabled=bots===0;
  $('plus').disabled=bots===max;
  sound('pick');
}
$('minus').onclick=()=>changeBots(bots-1);
$('plus').onclick=()=>changeBots(bots+1);

function fillOptions(){
  const selected=$('mode').value;
  $('mode').replaceChildren();
  for(const id of ['ults','heals']){
    $(id).checked=settings[id];$(id).disabled=!settings[id];
  }
  $('respawn').replaceChildren(...respawnTimes.map(n=>new Option(n+' сек.',n,n===settings.respawn,n===settings.respawn)));
  for(const [id,[name]] of Object.entries(MODES))$('mode').add(new Option(name,id));
  if(Object.hasOwn(MODES,selected))$('mode').value=selected;
}
fillOptions();
const classLabels={'Лёгкий':'Лёгкие','Средний':'Средние','Тяжёлый':'Тяжёлые'};
const chosenClasses=()=>[...$('allowed').querySelectorAll('input:checked')].map(el=>el.value);
function refreshTank(preferred){
  const groups=chosenClasses(),mode=$('mode').value;
  const ids=roster.filter(i=>groups.includes(TANKS[i].group));
  const list=$('firstTank');
  list.replaceChildren(...ids.map(i=>new Option(TANKS[i].name,i)));
  if(ids.includes(preferred))list.value=String(preferred);
  list.hidden=['chaos','race'].includes(mode);
  if(mode==='race')$('goal').textContent='Пройдите все разрешённые танки по порядку. Доступно '+ids.length+'.';
}
function classSettings(mode){
  const allowed=allowedClasses(mode);
  const remembered=get('classes-'+mode,'').split('|').filter(g=>allowed.includes(g));
  $('allowed').replaceChildren();
  for(const g of allowed){
    const item=document.createElement('label'),box=document.createElement('input');
    box.type='checkbox';box.value=g;box.checked=!remembered.length||remembered.includes(g);
    item.append(box,classLabels[g]);$('allowed').append(item);
    box.onchange=()=>{
      if(!chosenClasses().length){box.checked=true;toast('Оставьте хотя бы один класс');return}
      save('classes-'+mode,chosenClasses().join('|'));
      refreshTank(Number($('firstTank').value));
    };
  }
  refreshTank(kind);
}
function modeChanged(){
  const mode=$('mode').value,[min,max]=limits(mode);
  $('goal').textContent=MODES[mode][1];
  $('huntLabel').hidden=mode!=='survival';
  classSettings(mode);
  $('cap').replaceChildren();
  for(let i=min;i<=max;i+=teams(mode)?2:1)$('cap').add(new Option(teams(mode)?i/2+' × '+i/2:String(i),i));
  $('cap').value=String(mode==='royale'?12:Math.min(max,8));
  $('respawn').disabled=['royale','survival','elimination'].includes(mode);
  $('bots').parentElement.parentElement.hidden=mode==='survival';
  changeBots(mode==='royale'?11:mode==='duel'?1:teams(mode)?7:3);
}
$('mode').onchange=modeChanged;
$('cap').onchange=()=>changeBots(teams($('mode').value)||$('mode').value==='royale'?Number($('cap').value)-1:bots);
$('randomMap').onclick=()=>chooseMap(-1);
modeChanged();
function fail(message){
  $('career').disabled=false;
  waiting=false;
  if(!modal.open) return toast(message);
  $('error').hidden=false;
  $('error').textContent=message;
}
function send(packet){
  if(!synced||!socket||socket.readyState!==1)return false;
  socket.send(JSON.stringify(packet));
  return true;
}
function setConnected(state,label){
  $('connection').className=state;
  $('connection').lastElementChild.textContent=label;
}
function home(){
  closeDialog();
  if(battle){
    const last=['race','chaos'].includes(battle.info.mode)?kind:battle.pending??battle.me?.kind;
    if(validTank(last)){kind=last;save('kind',last);showTank(last)}
    battle.destroy();
  }
  battle=null;
  $('game').hidden=true;
  $('menu').hidden=false;
  $('joinCode').value='';$('joinPassword').value='';$('password').value='';
  waiting=false;
  history.replaceState(null,'',location.pathname);
}
function start(m){
  closeDialog();
  waiting=false;
  $('career').disabled=false;
  $('menu').hidden=true;
  $('game').hidden=false;
  history.replaceState(null,'',location.pathname+'?room='+m.code);
  battle?.destroy();
  battle=new Battle(m,send);
  if(m.selected!==undefined&&m.selected!==kind&&!['race','chaos'].includes(m.mode))toast('Танк в этой комнате — '+TANKS[m.selected].name);
  sound('up');
}
function rooms(items){
  const root=$('rooms');
  root.replaceChildren();
  if(!items.length){
    const el=document.createElement('p');
    el.textContent='Открытых комнат пока нет. Создайте свою или введите код друга.';
    root.append(el);
    return;
  }
  for(const r of items){
    const btn=document.createElement('button');
    btn.type='button';
    btn.className='room';
    btn.innerHTML='<b></b><span></span><i></i>';
    btn.children[0].textContent=r.code;
    btn.children[1].textContent=MAPS[r.map].name;
    const s=document.createElement('small');
    s.textContent=(r.locked?'🔒 ':'')+MODES[r.mode][0]+' · '+r.host+(r.classes?.length<3?' · '+r.classes.map(g=>classLabels[g]).join(', '):'');
    btn.children[1].append(s);
    btn.children[2].textContent=r.count+' / '+r.cap;
    btn.disabled=r.count>=r.cap;
    btn.onclick=()=>{
      $('joinCode').value=r.code;
      if(r.locked&&!$('joinPassword').value)return $('joinPassword').focus();
      enter({type:'join',code:r.code,password:$('joinPassword').value});
    };
    root.append(btn);
  }
}
function acceptSettings(message){
  clearTimeout(settingsTimer);
  try{
    if(message.schema!==1)throw Error('schema');
    if(applySettings(message.config)){
      if(!validTank(kind))kind=roster[0];
      if(map!==-1&&!mapIds.includes(map))map=mapIds[0];
      tankButtons($('tanks'),chooseTank);
      showTank(kind);
      $('maps').replaceChildren();
      $('randomMap').classList.toggle('picked',map===-1);
      if(dialog==='create')prepareMaps();
      fillOptions();
      modeChanged();
      syncReplay(get('replay','1')!=='0');
      toast('Настройки боя обновлены');
    }
  }catch{
    setConnected('off','Обновите игру');
    return;
  }
  synced=true;
  retry=1;
  setConnected('on','В сети');
  if(dialog==='join'){send({type:'list'});$('error').hidden=true}
}
function connect(){
  const configured=document.querySelector('meta[name="game-server"]').content;
  const url=configured||((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');
  if(location.protocol==='file:' && !configured){
    setConnected('off','Нет сервера');
    fail('Для игры по сети запустите сервер и откройте его адрес.');
    return;
  }
  socket=new WebSocket(url);
  socket.onopen=()=>{
    setConnected('off','Синхронизация');
    settingsTimer=setTimeout(()=>socket.close(),8000);
    socket.send(JSON.stringify({type:'settings',device}));
  };
  socket.onmessage=e=>{
    const m=JSON.parse(e.data);
    switch(m.type){
      case 'notice':toast(m.message);break;
      case 'settings':if(!battle)acceptSettings(m);break;
      case 'joined':if($('hq').open)$('hq').close();start(m);break;
      case 'state':
        if(battle&&battle.round!==m.match.round)start({...battle.info,map:m.match.map,round:m.match.round});
        battle?.update(m);break;
      case 'left':home();break;
      case 'list':rooms(m.rooms);break;
      case 'error':fail(m.message);break;
    }
  };
  socket.onclose=()=>{
    clearTimeout(settingsTimer);synced=false;
    setConnected('off','Нет связи');
    $('career').disabled=false;
    waiting=false;
    if(battle){home();toast('Связь с сервером прервалась. Подключаемся снова…')}
    if(dialog==='join')fail('Нет связи с игровым сервером');
    setTimeout(connect,Math.min(retry++*850,6000));
  };
}
function enter(data){
  if(waiting)return;
  const name=$('nick').value.trim().replace(/[^\p{L}\p{N}_. -]/gu,'').trim();
  if(!name){closeDialog();$('nick').focus();return toast('Введите ник из букв или цифр')}
  $('nick').value=name;
  save('nick',name);
  waiting=send({kind,...data,name,device,...career.loadout()});
  $('career').disabled=waiting;
  if(!waiting)fail('Нет связи с сервером. Повторите через несколько секунд.');
}
function closeDialog(){
  clearInterval(listTimer);
  if(modal.open)modal.close();
  dialog='';
  $('error').hidden=true;
  battle?.release();
}
function openDialog(id,title){
  battle?.release();
  clearInterval(listTimer);
  $('error').hidden=true;
  dialog=id;
  $('dialogTitle').textContent=title;
  for(const k of ['create','join','guide','personal','pause','scores'])$(k).hidden=k!==id;
  if(id==='create'){prepareMaps();refreshTank(kind)}
  if(id==='join'){
    $('rooms').replaceChildren();
    send({type:'list'});
    listTimer=setInterval(()=>send({type:'list'}),1800);
  }
  if(id==='scores')battle?.scores();
  if(id==='pause')$('pauseText').textContent='Комната '+battle.info.code+' · Бой продолжается, пока открыто меню.';
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  if(id==='join')$('joinCode').focus();
  sound('pick');
}
$('createRoom').onclick=()=>openDialog('create','Настройка боя');
$('joinRoom').onclick=()=>openDialog('join','Войти в комнату');
$('preferences').onclick=()=>openDialog('personal','Настройки');
const defaultReplayNote=$('replayNote').textContent;
function syncReplay(on){
  for(const id of ['myReplay','pauseReplay']){
    $(id).disabled=!settings.replay;$(id).checked=settings.replay&&on;
  }
  if(settings.replay)$('replayNote').textContent=defaultReplayNote;
  else $('replayNote').textContent='Повтор отключён в настройках сервера.';
}
syncReplay(get('replay','1')!=='0');
for(const id of ['myReplay','pauseReplay'])$(id).onchange=()=>{
  const on=$(id).checked;
  syncReplay(on);save('replay',on?'1':'0');battle?.setReplay(on);
};
$('help').onclick=()=>openDialog('guide','Как играть');
$('close').onclick=$('resume').onclick=closeDialog;
modal.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
modal.addEventListener('click',e=>{
  if(e.target!==modal)return;
  const b=modal.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeDialog();
});
$('quick').onclick=()=>enter({type:'quick'});
$('create').onsubmit=e=>{
  e.preventDefault();
  const settings=Object.fromEntries(['cap','level','minutes','respawn'].map(k=>[k,Number($(k).value)]));
  enter({type:'create',classes:chosenClasses(),kind:Number($('firstTank').value),map:map<0?mapIds[Math.floor(Math.random()*mapIds.length)]:map,bots,...settings,mode:$('mode').value,
    modifier:$('modifier').value,destructible:$('destructible').checked,hunt:$('hunt').checked,ults:$('ults').checked,heals:$('heals').checked,password:$('password').value,private:$('private').checked});
};
$('joinCode').oninput=()=>{$('joinCode').value=$('joinCode').value.toUpperCase().replace(/[^A-Z0-9]/g,'')};
$('join').onsubmit=e=>{
  e.preventDefault();
  const code=$('joinCode').value.toUpperCase().trim();
  if(code.length!==5)return fail('Введите 5 символов кода');
  enter({type:'join',code,password:$('joinPassword').value});
};
$('invite').onclick=async()=>{
  try{
    await navigator.clipboard.writeText(location.href);
    toast('Ссылка на комнату скопирована');
  }catch{
    const input=document.createElement('input');
    input.value=location.href;document.body.append(input);input.select();
    let ok=false;
    try{ok=document.execCommand('copy')}catch{}
    input.remove();
    toast(ok?'Ссылка на комнату скопирована':'Код комнаты — '+battle.info.code);
  }
};
$('rank').onclick=()=>openDialog('scores','Счёт');
$('options').onclick=()=>openDialog('pause','Меню игры');
$('leave').onclick=()=>{send({type:'leave'});home()};
let holdingTab=false;
window.addEventListener('keydown',e=>{
  if(e.repeat||$('hq').open)return;
  if(e.code==='Tab'&&battle&&!modal.open){
    e.preventDefault();holdingTab=true;$('rank').click();return;
  }
  if(modal.open||e.target instanceof HTMLInputElement)return;
  if(e.code==='Escape'&&battle){
    e.preventDefault();
    $('options').click();
  }else if(!battle){
    if(e.code==='ArrowRight'||e.code==='ArrowLeft'){
      const step=e.code==='ArrowRight'?1:-1;
      e.preventDefault();stepTank(step);
    }
    const index=tankShortcut(e.code);
    if(validTank(index))chooseTank(index);
  }
});
window.addEventListener('keyup',e=>{
  if(e.code==='Tab'&&holdingTab){
    holdingTab=false;
    if(dialog==='scores')closeDialog();
  }
});
connect();
const invite=new URLSearchParams(location.search).get('room');
if(invite&&/^[a-z0-9]{5}$/i.test(invite)){
  $('joinCode').value=invite.toUpperCase();
  openDialog('join','Войти в комнату');
}
