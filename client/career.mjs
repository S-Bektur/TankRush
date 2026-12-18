import {TANKS} from '../shared/rules.mjs';
import {$,get,save} from './ui.mjs';

const items=[
  ['Заводская окраска',0],['Полярный лёд',120],['Песчаный камуфляж',200],
  ['Северное сияние',350],['Бирюзовые следы',150],['Искры выстрела',150]
];
const commanders=[
  ['Резерв','Стандартный танк'],['Айжан · инженер','+10 к броне'],
  ['Бек · наводчик','Перезарядка быстрее на 5%'],['Эмир · медик','Аптечка лечит на 15 больше']
];
const tabs=['Профиль','Командиры','Задания','Арсенал','Пропуск','Танки'];
const root=$('hq'), product='tankrush_pass_1';
const fresh=()=>({version:1,updated:0,xp:0,coins:0,rating:0,games:0,kills:0,wins:0,tanks:{},
  owned:[0],skin:0,commander:0,trail:false,flare:false,claimed:[],trial:0,daily:{},bonus:0});
let api,player,payments,offer,premium=false,pause,tab=0,busy=false,status='На устройстве',note='',key='career-v1';
let p=read(key),pending=Promise.resolve();
function read(k){
  try{return restore(JSON.parse(get(k,'null')))}catch{return fresh()}
}
function restore(data){
  if(data?.version!==1||!Array.isArray(data.owned)||!Array.isArray(data.claimed)||!data.daily||!data.tanks)return fresh();
  return {...fresh(),...data};
}
const now=()=>api?.serverTime?.()||Date.now();
function daily(){
  const date=new Date(now()).toISOString().slice(0,10);
  if(p.daily.date!==date)p.daily={date,games:0,kills:0,damage:0,claimed:[]};
  if(p.skin===3&&!p.owned.includes(3)&&p.trial<=now())p.skin=0;
}
function persist(){
  p.updated=now();
  const json=JSON.stringify(p);
  save(key,json);
  if(player){
    const dest=player;
    pending=pending.then(()=>dest.setData({rushV1:JSON.parse(json)},true))
      .catch(()=>{status='Облако недоступно · сохранено локально';refresh()});
  }
  refresh();
}
function refresh(){
  $('career').textContent='★ Штаб · '+(1+Math.floor(p.xp/250));
  if(root.open)render();
}
function action(parent,label,fn,disabled=false){
  const b=document.createElement('button');b.textContent=label;b.disabled=disabled||busy;
  b.onclick=fn;parent.append(b);return b;
}
function el(parent,tag,value=''){
  const e=document.createElement(tag);e.textContent=value;parent.append(e);return e;
}
function reward(fn){
  if(busy||!api?.adv)return;
  busy=true;pause(true);refresh();
  let done=false,closed=false;
  const close=error=>{
    if(closed)return;
    closed=true;busy=false;pause(false);
    note=done?'Награда получена':error?'Реклама недоступна':'Просмотр не завершён';refresh();
  };
  try{api.adv.showRewardedVideo({callbacks:{
    onRewarded(){if(!done&&!closed){done=true;fn();persist()}},
    onClose:()=>close(false),onError:()=>close(true)
  }})}catch{close(true)}
}
async function buy(){
  if(busy||premium||!offer)return;
  busy=true;pause(true);refresh();
  try{
    const receipt=await payments.purchase({id:product});
    premium=receipt?.productID===product||(await payments.getPurchases()).some(x=>x.productID===product);
    note=premium?'Пропуск открыт':'Покупка не подтверждена';
  }catch{note='Покупка отменена или недоступна'}
  finally{busy=false;pause(false);refresh()}
}
function render(){
  daily();
  const scroll=root.scrollTop;
  root.replaceChildren();
  const header=el(root,'header');
  el(header,'h2','Штаб');el(header,'strong','Ур. '+(1+Math.floor(p.xp/250))+'   •   '+p.coins+' монет');
  action(header,'Закрыть',()=>root.close());
  const nav=el(root,'nav');
  tabs.forEach((name,i)=>action(nav,name,()=>{tab=i;note='';render();root.scrollTop=0}).setAttribute('aria-pressed',tab===i));
  function row(name,detail){
    const r=el(root,'section'),label=el(r,'div');
    el(label,'b',name);el(label,'small',detail);return r;
  }
  if(tab===0){
    const league=['Бронза','Серебро','Золото','Алмаз','Легенда'][Math.min(4,Math.floor(p.rating/100))];
    row(league+'  ·  '+p.rating+' очков','Личная лига • победа +20, поражение −8. Только против людей.');
    row(p.xp+' опыта',p.games+' боёв   •   '+p.wins+' побед   •   '+p.kills+' уничтожений');
    const bar=el(root,'progress');bar.max=250;bar.value=p.xp%250;
    for(const [label,count,goal] of [['Первый трофей',p.kills,1],['Ас',p.kills,50],['Победитель',p.wins,10],['Коллекционер',Object.keys(p.tanks).length,8]])
      row((count>=goal?'★ ':'☆ ')+label,Math.min(goal,count)+' / '+goal);
    if(p.bonus&&api?.adv){
      const amount=p.bonus;
      action(row('Удвоить монеты последнего боя','Дополнительно '+amount+' монет'),'Смотреть видео',()=>reward(()=>{if(p.bonus===amount){p.coins+=amount;p.bonus=0}}));
    }
  }
  if(tab===1)commanders.forEach(([name,desc],i)=>{
    action(row(name,desc),p.commander===i?'Выбран':'Выбрать',()=>{p.commander=i;persist()},p.commander===i);
  });
  if(tab===2){
    el(root,'p','Обновление в 00:00 UTC. Завершайте матчи, чтобы получить прогресс.');
    for(const [id,name,max,n] of [['games','Завершить бой',1,30],['kills','Уничтожить 5 танков',5,50],['damage','Нанести 1000 урона',1000,80]]){
      const d=p.daily,taken=d.claimed.includes(id);
      action(row(name,Math.min(d[id],max)+' / '+max),taken?'Получено':'Забрать '+n,()=>{
        daily();if(p.daily!==d||d.claimed.includes(id)||d[id]<max)return refresh();
        d.claimed.push(id);p.coins+=n;persist();
      },taken||d[id]<max);
    }
  }
  if(tab===3){
    el(root,'p','Оформление меняет только внешний вид танка. Покупки за монеты сохраняются в профиле.');
    items.forEach(([name,cost],i)=>{
      const paid=p.owned.includes(i),trial=i===3&&p.trial>now()&&!paid;
      const slot=i<4?'skin':i===4?'trail':'flare',on=i<4?p.skin===i:p[slot];
      const r=row(name,paid?'В коллекции':trial?'Проба · '+Math.ceil((p.trial-now())/60000)+' мин':cost+' монет');
      if(i<4){const swatch=el(r,'i');swatch.style.background=['#70869b','#65d9ff','repeating-linear-gradient(125deg,#9a6734 0 6px,#fcd978 6px 12px)','#ce8bff'][i]}
      if(!paid)action(r,'Купить',()=>{if(p.coins>=cost&&!p.owned.includes(i)){p.coins-=cost;p.owned.push(i);persist()}},p.coins<cost);
      if(paid||trial)action(r,on?(i<4?'Выбрано':'Снять'):'Надеть',()=>{p[slot]=i<4?i:!on;persist()},i<4&&on);
      if(i===3&&!paid&&!trial&&api?.adv)action(r,'Видео · 15 мин',()=>reward(()=>{p.trial=now()+900000;p.skin=3}));
    });
  }
  if(tab===4){
    const r=row('Сезон 1 · Первый рубеж',premium?'Премиум активен':'Бесплатная линия открыта всем');
    if(!premium&&offer)action(r,'Премиум · '+offer.price,buy);
    for(let i=1;i<=10;i++){
      const tier=row('Этап '+i,Math.min(p.xp,i*100)+' / '+i*100+' опыта');
      for(const plus of [false,true]){
        if(plus&&!premium&&!offer)continue;
        const id=i+(plus?'p':'f'),n=plus?100:40,done=p.claimed.includes(id);
        action(tier,(plus?'★ ':'')+(done?'Получено':'+'+n+' монет'),()=>{
          if(p.claimed.includes(id)||p.xp<i*100||plus&&!premium)return;
          p.claimed.push(id);p.coins+=n;persist();
        },done||p.xp<i*100||plus&&!premium);
      }
    }
  }
  if(tab===5)TANKS.forEach((t,i)=>{
    const [k,d,a]=p.tanks[i]||[0,0,0];
    row(t.name,k+' уничтожено   •   '+d+' потерь   •   '+a+' урона');
  });
  el(root,'footer',note||status);root.scrollTop=scroll;
}
$('career').onclick=()=>{note='';root.showModal();render()};
root.oncancel=e=>{if(busy)e.preventDefault()};
refresh();
export const career={
  loadout(){
    daily();
    return {commander:p.commander,skin:p.skin,trail:p.trail,flare:p.flare};
  },
  finish(me,m){
    daily();
    const win=m.result.winners?.includes(me.id);
    const xp=25+me.kills*5+(win?35:0),coins=(10+me.kills*2+(win?15:0))*(m.opt.rewardFactor||1);
    p.games++;p.daily.games++;p.daily.kills+=me.kills;p.daily.damage+=me.damage;
    p.kills+=me.kills;p.xp+=xp;p.coins+=coins;p.bonus=coins;
    if(win)p.wins++;
    if(m.result.ranked?.includes(me.id)&&m.result.winners.length)p.rating=Math.max(0,p.rating+(win?20:-8));
    for(const [id,stats] of m.result.stats||[])if(id===me.id)for(const [kind,values] of Object.entries(stats)){
      const totals=p.tanks[kind]??=[0,0,0];values.forEach((v,i)=>totals[i]+=v);
    }
    persist();
    return '+'+xp+' опыта · +'+coins+' монет';
  },
  async platform(sdk,mute){
    api=sdk;pause=mute;
    const before=p.updated;
    try{
      const dest=await sdk.getPlayer(),account='career-v1-'+dest.getUniqueID();
      const remote=(await dest.getData(['rushV1'])).rushV1;
      const local=read(account);
      if(p.updated===before){
        key=account;player=dest;p=remote?.updated>local.updated?restore(remote):local;
        status='Яндекс Игры · облако';
        if(p.updated>(remote?.updated||0))persist();
      }
    }catch{status='Сохранение на устройстве'}
    refresh();
    try{
      payments=await sdk.getPayments({signed:false});
      const catalog=await payments.getCatalog();
      premium=(await payments.getPurchases()).some(x=>x.productID===product);
      offer=catalog.find(x=>x.id===product);refresh();
    }catch{/* Purchases are optional until the product is configured. */}
  }
};
