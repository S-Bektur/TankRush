const $=s=>document.querySelector(s),area=$('textarea');
let key='',revision;
function button(parent,label,fn){
  const b=document.createElement('button');b.textContent=label;b.onclick=fn;parent.append(b);
}
function edit(config){
  area.value=JSON.stringify(config,null,2);
  $('#switches').replaceChildren();
  for(const group of ['Карты','Режимы']){
    const box=document.createElement('details'),title=document.createElement('summary');
    title.textContent=group;box.append(title);$('#switches').append(box);
    for(const name of Object.keys(config[group])){
      const label=document.createElement('label'),input=document.createElement('input');
      input.type='checkbox';input.checked=config[group][name];label.append(input,name);box.append(label);
      input.onchange=()=>{
        try{const c=JSON.parse(area.value);c[group][name]=input.checked;area.value=JSON.stringify(c,null,2)}
        catch{input.checked=!input.checked;$('output').textContent='Исправьте JSON'}
      };
    }
  }
}
async function call(action,data={}){
  try{
    const r=await fetch('/admin/api',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({action,...data})});
    const a=await r.json();if(!r.ok)throw Error(a.error);
    $('form').hidden=true;$('main').hidden=false;
    if(revision===undefined||action==='balance'){revision=a.revision;edit(a.config)}
    $('strong').textContent='В сети '+a.online+' · комнат '+a.rooms.length;
    $('#rooms').replaceChildren();$('#blocks').replaceChildren();
    for(const room of a.rooms){
      const line=document.createElement('p');line.textContent=room.code+' · '+room.map+' · '+room.mode;
      for(const p of room.players)button(line,'Блокировать · '+p.name,()=>{if(confirm('Отключить и заблокировать устройство игрока '+p.name+'?'))call('ban',{session:p.session})});
      $('#rooms').append(line);
    }
    for(const device of a.blocked)button($('#blocks'),'Разблокировать '+device.slice(0,8),()=>call('unban',{device}));
    $('pre').textContent=a.log.join('\n')||'Ошибок не зарегистрировано';
    $('#active').textContent=a.event.until>Date.now()?a.event.name+' ×'+a.event.factor+' до '+new Date(a.event.until).toLocaleString():'Нет активного события';
    $('output').textContent='Готово · '+new Date().toLocaleTimeString();
  }catch(e){$('output').textContent=e.message}
}
$('form').onsubmit=e=>{e.preventDefault();key=$('form input').value;$('form input').value='';call('state')};
$('#sync').onclick=()=>call('state');
$('#publish').onclick=()=>call('notice',{message:$('#msg').value});
$('#event').onclick=()=>call('event',{name:$('#title').value,minutes:+$('#minutes').value,factor:+$('#factor').value});
$('#save').onclick=()=>{try{call('balance',{config:JSON.parse(area.value),revision})}catch{$('output').textContent='Ошибка JSON'}};
$('#export').onclick=()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([area.value],{type:'application/json'}));a.download='settings.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
