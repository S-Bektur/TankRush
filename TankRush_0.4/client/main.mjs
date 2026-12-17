import { TANKS, MAPS, MAX_PLAYERS, validTank, clamp } from '../shared/rules.mjs';
import { $, tick, tankButtons, tankShortcut, mark, showTank, toast, sound, get, save } from './ui.mjs';
import { makeGround } from './terrain.mjs';
import { Battle } from './battle.mjs';

let kind=Number(get('kind','0')),map=Number(get('map','0')),bots=3;
if(!validTank(kind))kind=0;
if(!MAPS[map])map=0;
let socket,battle,dialog='',listTimer,waiting=false,retry=1;
const modal=$('modal');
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
tankButtons($('tanks'),chooseTank);
showTank(kind);
function chooseMap(i){
  map=i;
  save('map',i);
  mark($('maps'),i);
  sound('pick');
}
function prepareMaps(){
  const root=$('maps');
  if(root.children.length)return;
  MAPS.forEach((world,i)=>{
    const btn=document.createElement('button');
    btn.type='button';
    btn.className='mapPick';
    btn.innerHTML='<canvas width="460" height="300"></canvas><strong>'+world.name+'</strong>'+tick;
    const ctx=btn.firstChild.getContext('2d');
    const ground=makeGround(world);
    ctx.drawImage(ground,0,0,460,300);
    btn.onclick=()=>chooseMap(i);
    root.append(btn);
  });
  mark(root,map);
}
function changeBots(n){
  bots=clamp(n,0,5);
  $('bots').textContent=bots;
  $('minus').disabled=bots===0;
  $('plus').disabled=bots===5;
  sound('pick');
}
$('minus').onclick=()=>changeBots(bots-1);
$('plus').onclick=()=>changeBots(bots+1);

function fail(message){
  waiting=false;
  if(!modal.open) return toast(message);
  $('error').hidden=false;
  $('error').textContent=message;
}
function send(packet){
  if(!socket||socket.readyState!==1)return false;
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
    const last=battle.pending??battle.me?.kind;
    if(validTank(last)){kind=last;save('kind',last);showTank(last)}
    battle.destroy();
  }
  battle=null;
  $('game').hidden=true;
  $('menu').hidden=false;
  $('joinCode').value='';
  waiting=false;
  history.replaceState(null,'',location.pathname);
}
function start(m){
  closeDialog();
  waiting=false;
  $('menu').hidden=true;
  $('game').hidden=false;
  history.replaceState(null,'',location.pathname+'?room='+m.code);
  battle=new Battle(m,send);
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
    s.textContent=r.host;
    btn.children[1].append(s);
    btn.children[2].textContent=r.count+' / '+MAX_PLAYERS;
    btn.disabled=r.count>=MAX_PLAYERS;
    btn.onclick=()=>enter({type:'join',code:r.code});
    root.append(btn);
  }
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
    retry=1;
    setConnected('on','В сети');
    if(dialog==='join'){send({type:'list'});$('error').hidden=true}
  };
  socket.onmessage=e=>{
    const m=JSON.parse(e.data);
    switch(m.type){
      case 'joined':start(m);break;
      case 'state':battle?.update(m);break;
      case 'left':home();break;
      case 'list':rooms(m.rooms);break;
      case 'error':fail(m.message);break;
    }
  };
  socket.onclose=()=>{
    setConnected('off','Нет связи');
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
  waiting=send({...data,kind,name});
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
  for(const k of ['create','join','guide','pause','scores'])$(k).hidden=k!==id;
  if(id==='create')prepareMaps();
  if(id==='join'){
    $('rooms').replaceChildren();
    send({type:'list'});
    listTimer=setInterval(()=>send({type:'list'}),1800);
  }
  if(id==='scores')battle?.scores();
  if(id==='pause')$('pauseText').textContent='Комната '+battle.info.code+' · Бой продолжается, пока открыто меню.';
  if(!modal.open)modal.showModal();
  if(id==='join')$('joinCode').focus();
  sound('pick');
}
$('createRoom').onclick=()=>openDialog('create','Выбор карты');
$('joinRoom').onclick=()=>openDialog('join','Войти в комнату');
$('help').onclick=()=>openDialog('guide','Как играть');
$('close').onclick=$('resume').onclick=closeDialog;
modal.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
modal.addEventListener('click',e=>{
  if(e.target!==modal)return;
  const b=modal.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeDialog();
});
$('create').onsubmit=e=>{
  e.preventDefault();
  enter({type:'create',map,bots,private:$('private').checked});
};
$('joinCode').oninput=()=>{$('joinCode').value=$('joinCode').value.toUpperCase().replace(/[^A-Z0-9]/g,'')};
$('join').onsubmit=e=>{
  e.preventDefault();
  const code=$('joinCode').value.toUpperCase().trim();
  if(code.length!==5)return fail('Введите 5 символов кода');
  enter({type:'join',code});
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
  if(e.repeat)return;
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
      chooseTank((kind+step+TANKS.length)%TANKS.length);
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
