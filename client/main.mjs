import { roster, mapIds, settings, TANKS, MAPS, MAX_PLAYERS, validTank, clamp } from '../shared/rules.mjs';
import { $, tick, tankButtons, tankShortcut, mark, showTank, toast, sound, get, save } from './ui.mjs';
import { makeGround } from './terrain.mjs';
import {career} from './career.mjs';
import { Battle } from './battle.mjs';

import {applySettings,allowedClasses,respawnTimes,MODES,FEATURES,limits,teams,mapsForMode} from '../shared/modes.mjs';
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
const localRoom=document.body.hasAttribute('data-local-room');
const roomAccess=$('create').querySelector('.roomAccess'), roomPracticeNote=$('create').querySelector('.roomPracticeNote');
if(localRoom){roomAccess.hidden=true;roomPracticeNote.hidden=false;$('roomSubmit').textContent='Начать тренировку'}
let shownMap=-1;
const arenaChoices=()=>mapsForMode($('mode').value);
function roomSummary(){
  const mode=$('mode').value, label=MODES[mode]?.[0]||'';
  const cap=Number($('cap').value), count=teams(mode)?cap/2+' × '+cap/2:cap+' мест';
  const parts=mode==='survival'?[label,count]:[label,count,bots===0?'без ботов':'ботов: '+bots];
  $('roomSummary').textContent=parts.join(' · ');
}
function drawRoomMap(){
  const choices=arenaChoices(),canvas=$('roomMapCanvas'),c=canvas.getContext('2d');
  if(!choices.includes(shownMap))shownMap=choices[0]??-1;
  const world=MAPS[shownMap],isRandom=map<0&&!!world;
  c.fillStyle='#12242c';c.fillRect(0,0,canvas.width,canvas.height);
  if(world){
    const ground=makeGround(world,.36),scale=Math.max(canvas.width/ground.width,canvas.height/ground.height);
    const width=ground.width*scale,height=ground.height*scale;
    c.drawImage(ground,(canvas.width-width)/2,(canvas.height-height)/2,width,height);
  }
  $('roomMapSize').textContent=world?world.cols+' × '+world.rows:'';
  $('roomMapSize').title='Размер в клетках';
  $('roomMapName').textContent=isRandom?'Случайная карта':world?.name||'Нет доступных карт';
  $('feature').textContent=isRandom?'Одна из '+choices.length+' карт этого режима':world?.feature||FEATURES[shownMap]||'Выберите другой режим';
  $('randomMap').ariaPressed=String(isRandom);
  $('randomMap').disabled=choices.length<2;
  $('mapPrev').disabled=$('mapNext').disabled=choices.length<2;
  $('roomSubmit').disabled=!choices.length;
  for(const btn of $('maps').children)btn.ariaPressed=String(Number(btn.dataset.kind)===map);
}
function chooseMap(i){
  const choices=arenaChoices();
  if(i!==-1&&!choices.includes(i))return;
  map=i;
  if(i>=0)shownMap=i;
  save('map-'+$('mode').value,i);
  drawRoomMap();sound('pick');
}
function prepareMaps(){
  const root=$('maps'),choices=arenaChoices(),key=choices.join(',');
  if(root.dataset.choices!==key){
    root.dataset.choices=key;
    root.replaceChildren(...choices.map(i=>{
      const btn=document.createElement('button');
      btn.type='button';btn.dataset.kind=i;btn.ariaLabel=MAPS[i].name;btn.title=MAPS[i].name;
      btn.onclick=()=>chooseMap(i);return btn;
    }));
  }
  drawRoomMap();
}
function cycleMap(step){
  const choices=arenaChoices();
  if(!choices.length)return;
  chooseMap(choices[(choices.indexOf(shownMap)+step+choices.length)%choices.length]);
}
$('mapPrev').onclick=()=>cycleMap(-1);
$('mapNext').onclick=()=>cycleMap(1);
function changeBots(n){
  const max=$('mode').value==='survival'?0:Number($('cap').value)-1;
  bots=clamp(n,0,max);
  $('bots').textContent=bots;
  $('minus').disabled=bots===0;
  $('plus').disabled=bots===max;
  roomSummary();
}
$('minus').onclick=()=>{changeBots(bots-1);sound('pick')};
$('plus').onclick=()=>{changeBots(bots+1);sound('pick')};

function fillOptions(){
  const selected=$('mode').value;
  $('mode').replaceChildren();
  for(const id of ['ults','heals']){
    $(id).checked=settings[id];$(id).disabled=!settings[id];
  }
  $('respawn').replaceChildren(...respawnTimes.map(n=>new Option(n+' сек.',n,n===settings.respawn,n===settings.respawn)));
  for(const [id,[name]] of Object.entries(MODES))$('mode').add(new Option(name,id));
  const preferred=selected||get('room-mode','flag');
  if(Object.hasOwn(MODES,preferred))$('mode').value=preferred;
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
  save('room-mode',mode);
  const choices=arenaChoices(),preferred=Number(get('map-'+mode,String(choices[0]??-1)));
  map=preferred===-1||choices.includes(preferred)?preferred:choices[0]??-1;
  shownMap=map>=0?map:choices[0]??-1;
  if(dialog==='create')prepareMaps();
  $('goal').textContent=MODES[mode][1];
  $('huntLabel').hidden=mode!=='survival';
  classSettings(mode);
  $('cap').replaceChildren();
  for(let i=min;i<=max;i+=teams(mode)?2:1)$('cap').add(new Option(teams(mode)?i/2+' × '+i/2:String(i),i));
  const suggested=mode==='royale'?12:teams(mode)?6:Math.min(max,8);
  const savedCap=get('room-cap-'+mode,String(suggested));
  $('cap').value=[...$('cap').options].some(o=>o.value===savedCap)?savedCap:String(suggested);
  $('roomCapLabel').textContent=teams(mode)?'Команды':'Игроки';
  $('respawn').disabled=['royale','survival','elimination'].includes(mode);
  $('create').querySelector('.botRow').hidden=mode==='survival';
  changeBots(Number(get('room-bots-'+mode,String(mode==='duel'?1:teams(mode)||mode==='royale'?Number($('cap').value)-1:3))));
}
$('mode').onchange=()=>{modeChanged();sound('pick')};
$('cap').onchange=()=>{save('room-cap-'+$('mode').value,$('cap').value);changeBots(bots);sound('pick')};
$('randomMap').onclick=()=>chooseMap(map<0?shownMap:-1);
modeChanged();
function fail(message){
  searchState(false);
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
  preMatchState=null;$('stageCountdown').hidden=true;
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
  preMatchState=null;$('stageCountdown').hidden=true;
  searchState(false);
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
let lobbyTab='open',lastLobby='',searching=false,searchTimer=0,lobbyUpdate=0;
const lobbyTabs={open:$('lobbyTabOpen'),code:$('lobbyTabCode')};
function searchState(on){
  searching=on;
  clearTimeout(searchTimer);
  $('quick').disabled=$('quickRetry').disabled=on;
  if(!localRoom)$('quickLabel').textContent=on?'Ищем комнату…':'Быстрый бой';
  if(on)searchTimer=setTimeout(()=>{if(searching)fail('Сервер не ответил. Попробуйте снова.')},8000);
}
function requestQuick(){
  if(waiting||searching)return;
  searchState(true);
  if(!enter({type:'quick',lobby:1}))searchState(false);
}
function switchLobbyTab(tab,focus){
  lobbyTab=tab;
  for(const [name,button] of Object.entries(lobbyTabs)){
    const selected=tab===name;
    button.ariaSelected=String(selected);button.tabIndex=selected?0:-1;
  }
  $('lobbyOpen').hidden=tab!=='open';
  $('lobbyCode').hidden=tab!=='code';
  $('joinSubmit').disabled=tab!=='code';
  $('error').hidden=true;
  if(tab==='open'&&dialog==='join')requestRoomList();
  if(focus)lobbyTabs[tab].focus();
}
for(const [name,button] of Object.entries(lobbyTabs)){
  button.onclick=()=>switchLobbyTab(name);
  button.onkeydown=e=>{
    const next=e.key==='Home'?'open':e.key==='End'?'code':['ArrowRight','ArrowLeft'].includes(e.key)?(name==='open'?'code':'open'):null;
    if(next){e.preventDefault();switchLobbyTab(next,true)}
  };
}
function requestRoomList(){
  if(dialog!=='join'||lobbyTab!=='open')return;
  const now=performance.now();
  if(now-lobbyUpdate<300&&lobbyUpdate!==0)return;
  lobbyUpdate=now;
  if(!send({type:'list'}))$('lobbyStatus').textContent='Пока нет связи с сервером.';
}
$('lobbyRefresh').onclick=()=>{requestRoomList();sound('pick')};
$('quickRetry').onclick=requestQuick;
$('quickBots').onclick=()=>enter({type:'quickBots'});
function rooms(items){
  if(dialog!=='join'||!Array.isArray(items))return;
  const root=$('rooms'),good=items.filter(r=>MAPS[r.map]&&MODES[r.mode]),key=JSON.stringify(good);
  $('lobbyCount').textContent=good.length;
  $('lobbyCount').hidden=!good.length;
  $('lobbyStatus').textContent=good.length?'Выберите комнату':'Открытых комнат пока нет.';
  if(lastLobby===key)return;
  lastLobby=key;
  const focused=document.activeElement?.dataset?.room;
  root.replaceChildren();
  for(const r of good){
    const btn=document.createElement('button');
    btn.type='button';btn.className='room';btn.dataset.room=r.code;
    const name=document.createElement('strong'),body=document.createElement('span'),desc=document.createElement('small'),count=document.createElement('i');
    name.textContent=MAPS[r.map].name;
    desc.textContent=MODES[r.mode][0]+' · '+r.host+(r.staging?' · сбор игроков':'')+(r.locked?' · с паролем':'');
    body.append(name,desc);
    const state={full:'ПОЛНАЯ',vote:'ГОЛОСОВАНИЕ',started:'УЖЕ НАЧАЛАСЬ',countdown:'ОТСЧЁТ'}[r.unavailable];
    count.textContent=state||(r.count+' / '+r.cap);
    const labels=document.createElement('small');
    labels.textContent=state?r.count+' / '+r.cap:'игроки';
    count.append(labels);
    btn.disabled=!!state||r.count>=r.cap;
    btn.append(body,count);
    btn.onclick=()=>{
      $('joinCode').value=r.code;$('joinPassword').value='';
      if(r.locked){
        switchLobbyTab('code');$('joinHint').textContent='Для этой открытой комнаты нужен пароль от хозяина.';
        $('joinPassword').focus();return;
      }
      enter({type:'join',code:r.code,password:''});
    };
    root.append(btn);
    if(focused===r.code&&!btn.disabled)btn.focus({preventScroll:true});
  }
}
function quickEmpty(m){
  if(!searching)return;
  waiting=false;$('career').disabled=false;searchState(false);
  openDialog('join','Список комнат');
  $('quickFallback').hidden=false;$('quickBots').hidden=!m.canPractice;
  $('quickFallback').querySelector('p').textContent=m.canPractice?'Можно начать отдельный бой с ботами или попробовать поиск ещё раз.':'Открытые комнаты появляются здесь. Попробуйте поиск ещё раз.';
  rooms(m.rooms);
}
let preMatchState=null;
function fitStageArt(canvas,world,previewScale){
  const art=makeGround(world,previewScale),ctx=canvas.getContext('2d');
  const s=Math.max(canvas.width/art.width,canvas.height/art.height);
  ctx.drawImage(art,(canvas.width-art.width*s)/2,(canvas.height-art.height*s)/2,art.width*s,art.height*s);
}
function teamCard(stage,label,color,team){
  const players=team?stage.people.filter(p=>p.team===team):stage.people;
  const limit=team?stage.cap/2:stage.cap;
  const mine=players.some(p=>p.id===stage.you);
  const card=document.createElement('div');card.className='stageTeam';card.dataset.team=color;
  card.classList.toggle('mySide',!!team&&mine);
  const head=document.createElement('div'),title=document.createElement('strong'),count=document.createElement('span');
  head.className='stageTeamHead';title.textContent=label;count.textContent=players.length+' / '+limit;
  head.append(title,count);card.append(head);
  const list=document.createElement('ol');list.className='stageTeamList';
  for(const p of players){
    const row=document.createElement('li'),initial=document.createElement('b'),tag=document.createElement('span');
    initial.textContent=p.name[0]?.toUpperCase()||'•';tag.textContent=p.name;
    row.append(initial,tag);
    if(p.id===stage.host||p.id===stage.you){
      const badge=document.createElement('small');badge.textContent=p.id===stage.host?'Создатель':'Это ты';
      row.append(badge);
    }
    if(p.id===stage.you)row.className='isMe';
    list.append(row);
  }
  for(let i=0;i<Math.min(3,limit-players.length);i++){
    const row=document.createElement('li');row.className='stageVacant';row.textContent='Свободное место';list.append(row);
  }
  card.append(list);
  if(team){
    const btn=document.createElement('button');btn.type='button';btn.dataset.side=team;
    btn.textContent=mine?'✓ Ты здесь':players.length>=limit?'Нет мест':team===1?'За синих':'За красных';
    btn.disabled=mine||players.length>=limit;btn.ariaPressed=String(mine);
    btn.onclick=()=>{if(!send({type:'preMatchTeam',team}))fail('Нет связи с сервером');else sound('pick')};
    card.append(btn);
  }
  return card;
}
function showPreMatch(stage){
  if(battle||!MAPS[stage.map]||!MODES[stage.mode])return;
  const old=preMatchState,world=MAPS[stage.map];
  preMatchState=stage;waiting=false;$('career').disabled=false;
  if($('hq').open)$('hq').close();
  if(!old||old.code!==stage.code){
    $('stageMode').textContent=MODES[stage.mode][0];
    $('stageMapName').textContent=world.name;$('stageMapSize').textContent=world.cols+' × '+world.rows;
    $('stageRoomInfo').textContent=(stage.teamBased?(stage.cap/2+' на '+stage.cap/2):stage.cap+' мест')+(stage.private?' · вход по коду':' · открытая комната');
    $('stageCode').textContent=stage.code;
    fitStageArt($('stageMapArt'),world,.43);
    fitStageArt($('stageBattleBackdrop'),world,.72);
    $('stageCountdownMode').textContent=MODES[stage.mode][0];$('stageCountdownMap').textContent=world.name;
  }
  $('stagePopulation').textContent=stage.people.length+' / '+stage.cap+' игроков';
  const host=stage.people.find(p=>p.id===stage.host),isHost=stage.you===stage.host;
  if(!old||JSON.stringify(old.people)!==JSON.stringify(stage.people)||old.host!==stage.host){
    const focused=document.activeElement?.dataset?.side;
    $('stageListTitle').textContent=stage.teamBased?'Выбор команды':'Игроки';
    $('stageTeams').classList.toggle('withSides',stage.teamBased);
    $('stageTeams').replaceChildren(...(stage.teamBased?[teamCard(stage,'Синие','blue',1),teamCard(stage,'Красные','red',2)]:[teamCard(stage,'Участники','neutral',0)]));
    if(focused)$('stageTeams').querySelector('[data-side="'+focused+'"]:enabled')?.focus({preventScroll:true});
  }
  $('stageBots').hidden=!stage.bots;
  $('stageBots').textContent='После старта боты займут свободные места: '+stage.bots;
  $('stageStart').disabled=!isHost||!!stage.startBlock||!!stage.seconds;
  $('stageStart').textContent=isHost?'Начать бой':'Ждём старта';
  $('stageStatus').textContent=stage.startBlock||(!isHost?'Запускает: '+(host?.name||'создатель комнаты'):'После нажатия начнётся отсчёт: 3… 2… 1…');
  if(stage.seconds){
    if(modal.open)modal.close();
    dialog='stageCountdown';
    $('stageCountValue').textContent=String(stage.seconds);
    $('stageCountdown').hidden=false;
    if(stage.seconds!==old?.seconds)sound('pick');
  }else{
    $('stageCountdown').hidden=true;
    if(dialog!=='preMatch'||!modal.open)openDialog('preMatch','Лобби матча');
  }
}
$('stageStart').onclick=()=>{if(!send({type:'preMatchStart'}))fail('Нет связи с сервером')};
$('stageLeave').onclick=()=>{if(!send({type:'leave'}))home()};
$('stageInvite').onclick=async()=>{
  if(!preMatchState)return;
  const code=preMatchState.code,url=new URL(location.href);
  url.search='';url.searchParams.set('room',code);
  try{await navigator.clipboard.writeText(url.href);toast('Ссылка скопирована')}
  catch{
    const field=document.createElement('textarea');field.value=url.href;modal.append(field);field.select();
    let ok=false;try{ok=document.execCommand('copy')}catch{}field.remove();
    toast(ok?'Ссылка скопирована':'Код комнаты: '+code);
  }
};
function acceptSettings(message){
  clearTimeout(settingsTimer);
  try{
    if(message.schema!==1)throw Error('schema');
    if(applySettings(message.config)){
      if(!validTank(kind))kind=roster[0];
      if(map!==-1&&!mapIds.includes(map))map=mapIds[0];
      tankButtons($('tanks'),chooseTank);
      showTank(kind);
      $('maps').dataset.choices='';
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
  const url=configured||((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws/atlas');
  if(location.protocol==='file:' && !configured){
    setConnected('off','Нет сервера');
    fail('Для игры по сети запустите сервер и откройте его адрес.');
    return;
  }
  socket=new WebSocket(url);
  socket.onopen=()=>{
    setConnected('off','Синхронизация');
    settingsTimer=setTimeout(()=>socket.close(),8000);
    socket.send(JSON.stringify({type:'settings',device,roomsV2:1,mirageV1:1}));
  };
  socket.onmessage=e=>{
    const m=JSON.parse(e.data);
    switch(m.type){
      case 'notice':toast(m.message);break;
      case 'settings':if(!battle)acceptSettings(m);break;
      case 'joined':if($('hq').open)$('hq').close();start(m);break;
      case 'preMatch':showPreMatch(m);break;
      case 'state':
        if(battle&&battle.round!==m.match.round)start({...battle.info,map:m.match.map,round:m.match.round});
        battle?.update(m);break;
      case 'left':home();break;
      case 'list':rooms(m.rooms);break;
      case 'quickEmpty':quickEmpty(m);break;
      case 'error':fail(m.message);break;
    }
  };
  socket.onclose=()=>{
    clearTimeout(settingsTimer);synced=false;searchState(false);
    setConnected('off','Нет связи');
    $('career').disabled=false;
    waiting=false;
    if(battle||preMatchState){home();toast('Связь с сервером прервалась. Подключаемся снова…')}
    if(dialog==='join')fail('Нет связи с игровым сервером');
    setTimeout(connect,Math.min(retry++*850,6000));
  };
}
function enter(data){
  if(waiting)return false;
  const name=$('nick').value.trim().replace(/[^\p{L}\p{N}_. -]/gu,'').trim();
  if(!name){closeDialog();$('nick').focus();toast('Введите ник из букв или цифр');return false}
  $('nick').value=name;
  save('nick',name);
  waiting=send({kind,...data,name,device,...career.loadout()});
  $('career').disabled=waiting;
  if(!waiting)fail('Нет связи с сервером. Повторите через несколько секунд.');
  return waiting;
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
  for(const k of ['create','join','guide','personal','pause','scores','preMatch'])$(k).hidden=k!==id;
  if(id==='create'){$('roomAdvanced').open=false;prepareMaps();refreshTank(kind)}
  if(id==='join'){
    $('rooms').replaceChildren();lastLobby='';lobbyUpdate=0;$('lobbyCount').hidden=true;
    $('quickFallback').hidden=true;$('lobbyStatus').textContent='Обновляем список…';
    $('joinHint').textContent='Попросите у друга код из пяти символов. Закрытые комнаты не видны в общем списке.';
    switchLobbyTab('open');
    listTimer=setInterval(requestRoomList,1800);
  }
  if(id==='scores')battle?.scores();
  if(id==='pause')$('pauseText').textContent='Комната '+battle.info.code+' · Бой продолжается, пока открыто меню.';
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  if(id==='join')lobbyTabs.open.focus();
  if(id==='preMatch')$('stageInvite').focus();
  sound('pick');
}
$('createRoom').onclick=()=>openDialog('create','Создать комнату');
$('joinRoom').onclick=()=>{openDialog('join','Список комнат');$('joinCode').value='';$('joinPassword').value=''};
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
modal.addEventListener('cancel',e=>{e.preventDefault();if(!preMatchState)closeDialog()});
modal.addEventListener('click',e=>{
  if(e.target!==modal||preMatchState)return;
  const b=modal.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeDialog();
});
$('quick').onclick=requestQuick;
$('create').onsubmit=e=>{
  e.preventDefault();
  const settings=Object.fromEntries(['cap','level','minutes','respawn'].map(k=>[k,Number($(k).value)]));
  const mode=$('mode').value, options=mapsForMode(mode);
  if(!options.length)return fail('Нет доступных карт для этого режима');
  save('room-bots-'+mode,bots);
  enter({type:'create',preMatch:!localRoom,classes:chosenClasses(),kind:Number($('firstTank').value),map:options.includes(map)?map:options[Math.floor(Math.random()*options.length)],bots,...settings,mode,
    modifier:$('modifier').value,destructible:$('destructible').checked,hunt:$('hunt').checked,ults:$('ults').checked,heals:$('heals').checked,password:$('password').value,private:$('private').checked});
};
$('joinCode').oninput=()=>{$('joinCode').value=$('joinCode').value.toUpperCase().replace(/[^A-Z0-9]/g,'')};
$('join').onsubmit=e=>{
  e.preventDefault();
  if(lobbyTab!=='code')return;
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
  openDialog('join','Список комнат');switchLobbyTab('code');$('joinCode').focus();
}
