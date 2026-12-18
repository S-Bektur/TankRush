'use strict';
const $=s=>document.querySelector(s);
const types=['Лёгкий','Средний','Тяжёлый'],classes='Классы по режимам';
const tabs=['Игра','Танки','Карты','Режимы','Сервер'];
const limits={
  'Интервал серии (сек)':[1,60,false],'Неудержимый (убийств)':[4,100],
  'Защита при появлении (сек)':[0,30,false],'Возрождение по умолчанию (сек)':[3,30],
  'Броня':[1,10000],'Скорость':[1,900],'Урон за снаряд':[1,10000],
  'Перезарядка (мс)':[60,60000],'Поворот башни':[1,1440],'Поворот корпуса':[1,1440],
  'Разгон (сек)':[.01,30,false],'Торможение (сек)':[.01,30,false],
  "Скорость зарядки (×)":[0, 10, false],
  "Длительность (сек)":[0.1, 120, false],
  "Скорость танка (×)":[0.1, 4, false],
  "Скорострельность (×)":[0.25, 5, false],
  "Поворот башни (×)":[0.1, 5, false],
  "Поворот корпуса (×)":[0.1, 5, false],
  "Разгон (×)":[0.1, 10, false],
  "Лечение":[0, 10000],
  "Снижение урона (%)":[0, 100],
  "Урон":[0, 10000],
  "Урон (×)":[0.1, 5, false],
  "Количество":[1, 36],
  "Скорость снаряда":[1, 3000],
  "Время полёта (мс)":[50, 8000],
  "Шаг веера (рад)":[0, 1, false],
  "Урон огня":[0, 10000],
  "Интервал (мс)":[100, 10000],
  "Время действия зоны (сек)":[0.1, 90, false],
  "Радиус":[30, 900],
  "Поворот ракеты (°/с)":[1, 1440],
  "Вампиризм (%)":[0, 100],
  "Дальность установки":[50, 350],
  "Задержка (мс)":[0, 10000],
  "Скорость снаряда (×)":[0.25, 3, false],
  "Интервал облаков (мс)":[100, 4000],
  "Разброс":[0, 200],
  "Замедление (сек)":[0.1, 30, false],
  "Замедление (%)":[0, 95],
  "Снятие заряда (%)":[0, 100],
  "Смещение":[0, 300],
};
let key='',revision,base,draft,section=tabs[0],selected,query='',filter='',busy=false,stale=false,dirty=false;
const root=$('#editor');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fmt=v=>Array.isArray(v)?v.join(', '):typeof v==='boolean'?(v?'Вкл':'Выкл'):v??'—';
function el(parent,tag,text='',css=''){
  const node=document.createElement(tag);
  if(css)node.className=css;
  node.textContent=text;parent.append(node);return node;
}
function button(parent,text,fn,css=''){
  const b=el(parent,'button',text,css);b.type='button';b.onclick=fn;return b;
}
function info(message,error=false){
  const target=$('main').hidden?$('#loginError'):$('#status');
  target.hidden=!message;target.textContent=message;target.classList.toggle('error',error);
}
function fields(obj,path=[],out=[]){
  for(const [k,v] of Object.entries(obj)){
    const trail=[...path,k];
    if(v&&typeof v==='object'&&!Array.isArray(v))fields(v,trail,out);
    else out.push(trail);
  }
  return out;
}
const read=(obj,path)=>path.reduce((o,k)=>o?.[k],obj);
function validate(c,template){
  if(!c||typeof c!=='object'||Array.isArray(c))return 'Ожидается файл настроек Tank Rush';
  for(const path of fields(template)){
    const v=read(c,path),name=path.at(-1),label=path.join(' / '),original=read(template,path);
    if(Array.isArray(original)){
      if(!Array.isArray(v)||!v.length||v.some(t=>!types.includes(t))||new Set(v).size!==v.length)return label+' · укажите доступные классы';
    }else if(typeof original==='number'){
      const [min,max,integer=true]=limits[name];
      if(!Number.isFinite(v)||v<min||v>max||integer&&!Number.isInteger(v))return label+' · '+(integer?'целое число ':'')+'от '+min+' до '+max;
    }else if(typeof v!==typeof original||name==='Класс'&&!types.includes(v))return 'Проверьте поле «'+label+'»';
  }
  if(fields(c).some(path=>read(template,path)===undefined))return 'В файле есть неизвестные поля';
  const enabled=Object.values(c.Танки).filter(t=>t.Включён);
  if(!enabled.length)return 'Включите хотя бы один танк';
  for(const group of ['Карты','Режимы'])if(!Object.values(c[group]).some(Boolean))return group+' · включите хотя бы один вариант';
  for(const [mode,on] of Object.entries(c.Режимы)){
    if(on&&!enabled.some(t=>c[classes][mode]?.includes(t.Класс)))return mode+' · нет танков доступных классов';
  }
  return '';
}
function changes(){
  const diff=$('#diff');diff.replaceChildren();
  let count=0;
  for(const path of fields(base)){
    const old=read(base,path),v=read(draft,path);
    if(same(old,v))continue;
    count++;
    const line=el(diff,'p',path.join(' / ')+'  ');
    el(line,'b',fmt(old)+' → '+fmt(v));
  }
  dirty=count>0;
  $('#changes summary').textContent=dirty?'Изменено полей · '+count:'Изменений нет';
  $('#changes').hidden=!dirty;
  const problem=validate(draft,base);
  $('#save').disabled=busy||!dirty||!!problem||stale;
  $('#export').disabled=!!problem;
  $('#reset').disabled=busy||!dirty&&!stale;
  $('#reset').textContent=stale?'Загрузить с сервера':'Отменить правки';
  info(stale?'Серверные настройки изменились. Скачайте свои правки перед обновлением.':problem||(dirty?'Применение доступно после закрытия всех комнат':'Настройки синхронизированы'),stale||!!problem);
}
function toggle(parent,label,obj,name,after){
  const row=el(parent,'label','','switch');
  el(row,'span',label);
  const box=el(row,'input');box.type='checkbox';box.role='switch';box.checked=obj[name];
  box.onchange=()=>{obj[name]=box.checked;changes();after?.()};
}
function control(parent,obj,original,name){
  if(typeof original[name]==='boolean')return toggle(parent,name,obj,name);
  const label=el(parent,'label','','number');
  el(label,'span',name);
  const selector=name==='Класс',input=el(label,selector?'select':'input');
  if(selector){
    for(const t of types)input.add(new Option(t,t));
  }else{
    const [min,max,whole=true]=limits[name];
    Object.assign(input,{type:'number',min,max,step:whole?'1':'any',required:true});
    el(label,'small',min+' – '+max);
  }
  input.value=obj[name]??'';
  label.classList.toggle('changed',obj[name]!==original[name]);
  input.oninput=()=>{
    obj[name]=selector?input.value:input.value===''?null:input.valueAsNumber;
    label.classList.toggle('changed',obj[name]!==original[name]);
    changes();
    if(section==="Танки")renderList();
  };
}
function group(parent,title,obj,original){
  const box=el(parent,'section','','card stack');
  el(box,'h2',title);
  const grid=el(box,'div','','grid');
  for(const k of Object.keys(original))control(grid,obj,original,k);
}
function renderList(){
  const list=$('#list');list.replaceChildren();
  Object.keys(base.Танки).forEach((name,i)=>{
    const tank=draft.Танки[name];
    if(!name.toLowerCase().includes(query.toLowerCase().trim())||filter&&tank.Класс!==filter)return;
    const b=button(list,'',()=>{selected=name;renderList();renderTank()});
    b.setAttribute('aria-pressed',selected===name);
    b.classList.toggle('off',!tank.Включён);
    Object.assign(el(b,'img'),{src:'/art/'+i+'.webp',alt:''});
    el(b,'span',name);
    if(!tank.Включён)el(b,'small','Выкл');
    else if(!same(tank,base.Танки[name])||!same(draft.Ультимейты[name],base.Ультимейты[name]))el(b,'small','●');
  });
  if(!list.children.length)el(list,'p','Ничего не найдено');
}
function renderTank(){
  const details=$('#details');details.replaceChildren();
  const name=selected,tank=draft.Танки[name];
  const top=el(details,'div','','row card'),hero=el(top,'div','','inline');
  Object.assign(el(hero,'img','','hero'),{src:'/art/'+Object.keys(base.Танки).indexOf(name)+'.webp',alt:''});
  el(hero,'h2',name);
  toggle(top,'В игре',tank,'Включён',renderList);
  const card=el(details,'div','','card stack');
  el(card,'h3','Характеристики');
  const grid=el(card,'div','','grid');
  for(const k of Object.keys(base.Танки[name]))if(k!=='Включён')control(grid,tank,base.Танки[name],k);
  group(details,'Ультимейт',draft.Ультимейты[name],base.Ультимейты[name]);
  button(details,'Отменить правки танка «'+name+'»',()=>{
    for(const k of ['Танки','Ультимейты'])draft[k][name]=structuredClone(base[k][name]);
    renderTank();renderList();changes();
  });
}
function render(){
  const nav=$('nav');nav.replaceChildren();root.replaceChildren();
  for(const t of tabs)button(nav,t,()=>{section=t;render()}).setAttribute('aria-pressed',section===t);
  $('#service').hidden=section!=='Сервер';
  $('#files').hidden=section==='Сервер';
  if(section==='Сервер')return;
  if(section==='Игра')return group(root,'Правила игры',draft.Игра,base.Игра);
  if(section==='Танки'){
    const split=el(root,'div','','split'),aside=el(split,'aside','','card stack');
    const search=el(aside,'input');Object.assign(search,{id:'search',type:'search',placeholder:'Поиск танка',value:query});
    search.setAttribute('aria-label','Поиск танка');
    search.oninput=()=>{query=search.value;renderList()};
    const sel=el(aside,'select');sel.id='filter';sel.setAttribute('aria-label','Класс танка');
    for(const t of ['',...types])sel.add(new Option(t||'Все классы',t));
    sel.value=filter;sel.onchange=()=>{filter=sel.value;renderList()};
    el(aside,'div').id='list';el(split,'div','','stack').id='details';
    renderList();renderTank();return;
  }
  const groupData=draft[section],modes=section==='Режимы';
  const heading=el(root,'div','','heading');
  const title=el(heading,'h2');
  const count=()=>title.textContent=section+' · '+Object.values(groupData).filter(Boolean).length+' из '+Object.keys(groupData).length;
  count();
  button(heading,'Включить все',()=>{for(const k of Object.keys(groupData))groupData[k]=true;render();changes()});
  if(modes)el(root,'p','Выберите доступные классы танков для каждого режима.');
  const grid=el(root,'div','','grid');
  if(modes)grid.style.gridTemplateColumns='repeat(auto-fit,minmax(min(310px,100%),1fr))';
  for(const name of Object.keys(groupData)){
    const card=modes?el(grid,'div','','mode'):grid;
    toggle(card,name,groupData,name,count);
    if(!modes)continue;
    const opts=el(card,'div','','inline');
    for(const t of types){
      const chip=button(opts,t,()=>{
        const allowed=draft[classes][name];
        if(allowed.length===1&&allowed.includes(t))return info('Оставьте хотя бы один класс',true);
        draft[classes][name]=types.filter(v=>allowed.includes(v)!==(v===t));
        chip.setAttribute('aria-pressed',draft[classes][name].includes(t));changes();
      },'chip');
      chip.setAttribute('aria-pressed',draft[classes][name].includes(t));
    }
  }
}
function summary(a){
  $('#online').textContent='В сети '+a.online+' · комнат '+a.rooms.length;
  $('#rooms').replaceChildren();$('#blocks').replaceChildren();
  if(!a.rooms.length)el($('#rooms'),'p','Открытых комнат нет');
  for(const r of a.rooms){
    const line=el($('#rooms'),'p',r.code+' · '+r.map+' · '+r.mode+' ');
    for(const p of r.players)button(line,'Блокировать · '+p.name,()=>{
      if(confirm('Отключить и заблокировать устройство игрока '+p.name+'?'))call('ban',{session:p.session});
    },'danger');
  }
  for(const device of a.blocked)button($('#blocks'),'Разблокировать '+device.slice(0,8),()=>call('unban',{device}));
  $('pre').textContent=a.log.join('\n')||'Ошибок нет';
  $('#active').textContent=a.event.until>Date.now()?a.event.name+' ×'+a.event.factor+' до '+new Date(a.event.until).toLocaleString():'Нет активного события';
}
async function call(action,data={},reload=false){
  if(busy)return;
  busy=true;document.querySelector('main').inert=true;$('#sync').disabled=true;
  info('Подключение…');
  try{
    const response=await fetch('/admin/api',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({action,...data})});
    const a=await response.json();
    if(!response.ok)throw Error(a.error||'Ошибка сервера');
    $('#auth').hidden=true;$('main').hidden=$('#account').hidden=false;
    if(!dirty||reload||action==='balance'){
      base=a.config;draft=structuredClone(base);revision=a.revision;stale=false;
      selected??=Object.keys(base.Танки)[0];render();
    }else stale=revision!==a.revision||!same(base,a.config);
    summary(a);
    busy=false;changes();
    if(!stale)info(({balance:'Настройки применены до перезапуска сервера',notice:'Объявление отправлено',event:'Событие обновлено'})[action]||'Обновлено · '+new Date().toLocaleTimeString());
    if(action==='notice')$('#msg').value='';
  }catch(error){info(error.message,true)}
  finally{busy=false;$('main').inert=false;$('#sync').disabled=false}
}
$('#auth').onsubmit=e=>{e.preventDefault();if(busy)return;key=$('#token').value.trim();$('#token').value='';call('state')};
$('#sync').onclick=()=>call('state');
$('#logout').onclick=()=>location.reload();
$('#publish').onclick=()=>call('notice',{message:$('#msg').value});
$('#event').onclick=()=>call('event',{name:$('#title').value,minutes:+$('#minutes').value,factor:+$('#factor').value});
$('#save').onclick=()=>{if(!validate(draft,base)&&!stale&&dirty)call('balance',{config:draft,revision})};
$('#reset').onclick=()=>{
  if(dirty&&!confirm('Отменить все несохранённые правки?'))return;
  if(stale)return call('state',{},true);
  draft=structuredClone(base);render();changes();
};
$('#import').onclick=()=>$('#file').click();
$('#file').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  try{
    if(file.size>100000)throw Error('Файл больше 100 КБ');
    const next=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
    const problem=validate(next,base);
    if(problem)throw Error(problem);
    if(dirty&&!confirm('Заменить несохранённые правки настройками из файла?'))return;
    draft=next;render();changes();
  }catch(err){info(err instanceof SyntaxError?'Некорректный JSON':err.message,true)}
};
$('#export').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:'application/json'}));
  a.download='settings.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
