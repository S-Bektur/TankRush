import config from './settings.json' with {type:'json'};
import {atlas} from './atlas.mjs';

export const MIRAGE=26;
export const cloaked=(p,now)=> (p.kind===3||p.kind===MIRAGE)&&p.activeUntil>now;
export const CLASSES=['Лёгкий','Средний','Тяжёлый'];
function bad(key,expected){throw Error('shared/settings.json — '+key+' (ожидается '+expected+')')}
function keys(obj,names,label){
  if(!obj||typeof obj!=='object'||Array.isArray(obj))bad(label,'объект');
  for(const k of Object.keys(obj))if(!names.includes(k))bad(label+' / '+k,'известное поле');
}
function flag(obj,key,label='Игра'){
  if(typeof obj[key]!=='boolean')bad(label+' / '+key,'true или false');
  return obj[key];
}
function num(obj,key,min,max,whole=true,label='Игра'){
  const n=obj[key];
  if(!Number.isFinite(n)||n<min||n>max||(whole&&!Number.isInteger(n)))bad(label+' / '+key,(whole?'целое ':'')+min+'…'+max);
  return n;
}
export function compileRules(config){
  function enabledKeys(section,names){
    const group=config[section];
    keys(group,names,section);
    const ids=names.flatMap((name,i)=>flag(group,name,section)?[i]:[]);
    if(!ids.length)bad(section,'хотя бы один включённый вариант');
    return ids;
  }
  keys(config,['Игра','Танки','Режимы','Карты','Ультимейты','Классы по режимам'],'Настройки');
  const game=config['Игра'];
  keys(game,['Ульты','Аптечки','Камера смерти','Серии убийств','Интервал серии (сек)','Неудержимый (убийств)','Защита при появлении (сек)','Возрождение по умолчанию (сек)'],'Игра');
  const settings={
    ults:flag(game,'Ульты'),heals:flag(game,'Аптечки'),replay:flag(game,'Камера смерти'),
    streaks:flag(game,'Серии убийств'),comboMs:1000*num(game,'Интервал серии (сек)',1,60,false),
    unstoppable:num(game,'Неудержимый (убийств)',4,100),
    shield:1000*num(game,'Защита при появлении (сек)',0,30,false),
    respawn:num(game,'Возрождение по умолчанию (сек)',3,30)
  };
  const modeClasses=config['Классы по режимам']??{};
  const fields=['Включён','Класс','Броня','Урон за снаряд','Скорость','Перезарядка (мс)','Поворот башни','Поворот корпуса','Разгон (сек)','Торможение (сек)'];
  if(!config['Танки'])bad('Танки','объект');
  // Rules and geometry are shared. Only the server advances the simulation.
  const TANKS = [
    {name:'Шторм', role:'Средний', radius:25, color:'#44baff'},
    {name:'Титан', role:'Тяжёлый', radius:29, color:'#ff6757',
      volley:[[-10,0],[10,0]]},
    {name:'Искра', role:'Лёгкий', radius:22, color:'#b6f442'},
    {name:'Фантом', role:'Плазма', radius:24, color:'#ce8bff'},
    {name:'Вулкан', role:'Залп веером', radius:26, color:'#ffad42',
      volley:[[-8,-.145],[0,0],[8,.145]], preferredDistance:125},
    {name:'Шершень', role:'Очередь', radius:23, color:'#ffda26',
      burst:3, burstGap:110, preferredDistance:270},
    {name:'Ледник',role:'Криопушка',radius:27,color:'#90edff'},
    {name:'Зевс',role:'Цепной разряд',radius:24,color:'#68aaff'},
    {name:'Жнец',role:'Вампир',radius:23,color:'#ff5476'},
    {name:'Сапёр',role:'Гранатомёт',radius:27,color:'#cfda69'},
    {name:'Зеркало',role:'Рикошет',radius:25,color:'#5fffe3'},
    {name:'Химера',role:'Яд',radius:25,color:'#98ff33'},
    {name:'Голиаф',role:'Артиллерия',radius:30,color:'#ffac71',preferredDistance:430},
    {name:'Вихрь',role:'Перехватчик',radius:23,color:'#22eddb',volley:[[-7,0],[7,0]],preferredDistance:225},
    {name:'Стриж',role:'Разведчик',radius:21,color:'#ff639d',burst:2,burstGap:85,preferredDistance:175},
    {name:'Медик',role:'Поддержка',radius:25,color:'#35eb8b',preferredDistance:230},
    {name:'Бастион',role:'Штурмовой',radius:30,color:'#ff8b31',preferredDistance:155},
    {name:'Разряд',role:'Диверсант',radius:21,color:'#ffe338',volley:[[-5,0],[5,0]]},
    {name:'Тень',role:'Снайпер',radius:22,color:'#cd79ff',preferredDistance:380},
    {name:'Сокол',role:'Связной',radius:22,color:'#50f5bb',preferredDistance:180},
    {name:'Фурия',role:'Пулемёт',radius:25,color:'#ff4841',burst:3,burstGap:80},
    {name:'Эхо',role:'Акустика',radius:25,color:'#36ccff',preferredDistance:150},
    {name:'Кобра',role:'Ракетчик',radius:26,color:'#b3ec25',volley:[[-9,-.04],[9,.04]]},
    {name:'Таран',role:'Прорыв',radius:30,color:'#ff9017',preferredDistance:95},
    {name:'Страж',role:'Защитник',radius:29,color:'#ffde70',preferredDistance:185},
    {name:'Орион',role:'Гравитация',radius:29,color:'#bd5aff',preferredDistance:155},
    {name:'Мираж',role:'Диверсант',radius:22,color:'#e3bd7c',preferredDistance:192}
  ].filter((_,i)=>i!==MIRAGE||Object.hasOwn(config['Танки'],'Мираж')).map(spec=>{
    const t={volley:[[0,0]],burst:1,burstGap:0,...spec};
    const label='Танки / '+t.name;
    const v=config['Танки'][t.name];
    const number=(key,min,max,whole=true)=>num(v,key,min,max,whole,label);
    if(!v||!CLASSES.includes(v['Класс']))bad(label+' / Класс',CLASSES.join(', '));
    const result={...t,enabled:flag(v,'Включён',label),group:v['Класс'],
      hp:number('Броня',1,10000),speed:number('Скорость',1,900),
      damage:number('Урон за снаряд',1,10000)*t.volley.length*t.burst,
      reload:number('Перезарядка (мс)',60,60000),turretSpeed:number('Поворот башни',1,1440),
      hullRate:number('Поворот корпуса',1,1440),accelTime:number('Разгон (сек)',.01,30,false),
      brakeTime:number('Торможение (сек)',.01,30,false),
      velocity:t.name==='Голиаф'?0:t.name==='Зевс'?840:number('Скорость снаряда',1,3000)};
    keys(v,fields.concat(result.velocity&&t.name!=='Зевс'?['Скорость снаряда']:[]),label);
    return result;
  });
  keys(config['Танки'],TANKS.map(t=>t.name),'Танки');
  // Each ability declares only the parameters that its simulation consumes.
  const parameters={
    charge:["Скорость зарядки (×)", 0, 10, false],
    ms:["Длительность (сек)", 0.1, 120, false],
    speed:["Скорость танка (×)", 0.1, 4, false],
    rate:["Скорострельность (×)", 0.25, 5, false],
    turret:["Поворот башни (×)", 0.1, 5, false],
    turn:["Поворот корпуса (×)", 0.1, 5, false],
    accel:["Разгон (×)", 0.1, 10, false],
    heal:["Лечение", 0, 10000],
    resist:["Снижение урона (%)", 0, 100],
    damage:["Урон", 0, 10000],
    power:["Урон (×)", 0.1, 5, false],
    count:["Количество", 1, 36],
    velocity:["Скорость снаряда", 1, 3000],
    life:["Время полёта (мс)", 50, 8000],
    spread:["Шаг веера (рад)", 0, 1, false],
    burn:["Урон огня", 0, 10000],
    interval:["Интервал (мс)", 100, 10000],
    linger:["Время действия зоны (сек)", 0.1, 90, false],
    radius:["Радиус", 30, 900],
    guidance:["Поворот ракеты (°/с)", 1, 1440],
    drain:["Вампиризм (%)", 0, 100],
    range:["Дальность установки", 50, 350],
    delay:["Задержка (мс)", 0, 10000],
    speedShot:["Скорость снаряда (×)", 0.25, 3, false],
    gap:["Интервал облаков (мс)", 100, 4000],
    spacing:["Разброс", 0, 200],
    duration:["Замедление (сек)", 0.1, 30, false],
    slow:["Замедление (%)", 0, 95],
    steal:["Снятие заряда (%)", 0, 100],
    force:["Смещение", 0, 300]
  };
  keys(config['Ультимейты'],TANKS.map(t=>t.name),'Ультимейты');
  const ULTS=[
    ['Перегрузка','ϟ','charge ms speed rate turret','{ms} с. Скорость ×{speed}, стрельба ×{rate}, поворот башни ×{turret}.'],
    ['Крепость','⬡','charge ms speed heal resist','+{heal} HP. Защита {resist}%, скорость ×{speed} на {ms} с.'],
    ['Форсаж','»','charge ms speed accel turn damage','{ms} с. Скорость ×{speed}, разгон ×{accel}, поворот ×{turn}. Таран — {damage} урона.'],
    ['Призрак','◐','charge ms speed power','Невидимость на {ms} с, скорость ×{speed}. Первый выстрел снимает её и наносит урон ×{power}.'],
    ['Огненный шторм','✹','charge ms count damage velocity life spread burn interval linger radius','{count} огненных шаров по {damage}. Огонь наносит {burn} урона каждые {interval} мс в течение {linger} с.'],
    ['Ракетный рой','✦','charge ms count damage velocity life interval guidance','{count} самонаводящихся ракет по {damage} урона с интервалом {interval} мс.'],
    ['Абсолютный ноль','❄','charge ms radius','Замораживает врагов в радиусе {radius} на {ms} с.'],
    ['Гроза','ϟ','charge ms damage interval radius','{ms} с. Бьёт ближайшего врага в радиусе {radius} на {damage} каждые {interval} мс.'],
    ['Жажда крови','♦','charge ms drain power','На {ms} с вампиризм растёт до {drain}%, урон ×{power}.'],
    ['Минное поле','✹','charge count damage radius range delay linger','До {count} мин по {damage} урона на {linger} с. Взвод через {delay} мс.'],
    ['Отражение','◇','charge ms power speedShot','На {ms} с возвращает снаряды отправителю. Урон ×{power}, скорость ×{speedShot}.'],
    ['Заражение','☣','charge ms radius damage interval gap linger','{ms} с оставляет облака на {linger} с. Яд наносит {damage} урона каждые {interval} мс.'],
    ['Бомбардировка','⌖','charge ms count damage radius delay interval spacing','{count} ударов по {damage} в точку прицела через стены. Радиус взрыва {radius}.'],
    ['Циклон','🌀','charge ms radius damage interval','{ms} с отклоняет снаряды и наносит {damage} урона каждые {interval} мс в радиусе {radius}. Стены защищают.'],
    ['Шквал','➤','charge count damage velocity life','{count} снарядов по кругу, по {damage} урона. Скорость {velocity}.'],
    ['Ремонтный импульс','✚','charge heal radius','Восстанавливает до {heal} HP себе и союзникам в радиусе {radius}. Не воскрешает.'],
    ['Ударная волна','◉','charge damage radius duration slow','Наносит {damage} урона в радиусе {radius} и замедляет на {slow}% на {duration} с.'],
    ['ЭМИ','ϟ','charge damage radius steal','Снимает до {steal}% заряда ульты и наносит {damage} урона врагам в радиусе {radius}.'],
    ['Пробой','✧','charge damage velocity life','Сквозной выстрел на {damage} урона по каждому танку до первой стены. Скорость {velocity}.'],
    ['Попутный ветер','»','charge ms radius speed','Ускоряет себя и союзников в радиусе {radius} в {speed} раза на {ms} с.'],
    ['Раскалённые стволы','✹','charge ms rate power speed','На {ms} с стрельба ×{rate}, урон ×{power}, скорость ×{speed}.'],
    ['Звуковой удар','◎','charge damage radius force','Наносит {damage} урона и отбрасывает врагов на {force} в радиусе {radius}.'],
    ['Каскад','✦','charge count damage velocity life spread','Запускает веер из {count} снарядов по {damage} урона. Скорость {velocity}.'],
    ['Прорыв','»','charge ms speed accel turn damage resist','На {ms} с скорость ×{speed}, защита {resist}%. Таран — {damage} урона каждому врагу один раз.'],
    ['Эгида','⬡','charge ms radius resist','На {ms} с снижает входящий урон на {resist}% себе и союзникам в радиусе {radius}.'],
    ['Сингулярность','◉','charge ms radius damage interval force','{ms} с притягивает врагов в радиусе {radius} и наносит {damage} урона каждые {interval} мс.'],
    ['Двойник','◐','charge ms','Мираж сразу скрывается на {ms} с. Двойник не стреляет и исчезает от первого попадания или через {ms} с. Если Мираж несёт флаг, он его роняет.']
  ].slice(0,TANKS.length).map(([name,icon,spec,description],i)=>{
    const tank=TANKS[i].name, label='Ультимейты / '+tank;
    const values=config['Ультимейты'][tank], fields=spec.split(' ');
    keys(values,fields.map(f=>parameters[f][0]),label);
    const u={name,icon,ms:0};
    for(const f of fields){
      const [key,min,max,integer=true]=parameters[f];
      u[f]=num(values,key,min,max,integer,label);
    }
    u.info=description.replace(/{(\w+)}/g,(_,f)=>String(u[f]).replace('.',','));
    for(const f of ['ms','linger','duration'])if(f in u)u[f]=Math.round(u[f]*1000);
    return u;
  });
  const roster=TANKS.flatMap((t,i)=>t.enabled?[i]:[]);
  if(!roster.length)bad('Танки','включите хотя бы один танк');

  const mapIds=enabledKeys('Карты',MAPS.map(m=>m.name));
  return {settings,modeClasses,TANKS,ULTS,roster,mapIds,enabledKeys};
}

export const CELL=80, COLS=23, ROWS=15, W=COLS*CELL, H=ROWS*CELL;
export const MAX_PLAYERS=20;
export const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
export const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
export const cellOf=(x,y,cols=COLS)=>Math.floor(x/CELL)+cols*Math.floor(y/CELL);
export const center=(i,cols=COLS)=>({x:(i%cols+.5)*CELL,y:(Math.floor(i/cols)+.5)*CELL});
export const validTank=i=>Number.isInteger(i)&&roster.includes(i);

// Rotation rates are in degrees per second. World angles are radians.
export function turnTurret(current,target,kind,dt){
  return rotateToward(current,target,TANKS[kind].turretSpeed,dt);
}
export function rotateToward(current,target,rate,dt){
  const limit=rate*Math.PI/180*dt;
  const diff=Math.atan2(Math.sin(target-current),Math.cos(target-current));
  const next=current+clamp(diff,-limit,limit);
  return Math.atan2(Math.sin(next),Math.cos(next));
}

// A half-turn symmetry keeps both sides equally accessible. Rock, crate, water.
function arena(name, theme, blocks, heals) {
  const cells = Array(COLS*ROWS).fill(0);
  for (const [x,y,w,h,t=1] of blocks) {
    for(let i=x;i<x+w;i++) for(let j=y;j<y+h;j++){
      const n=i+j*COLS;
      cells[n]=cells[cells.length-1-n]=t;
    }
  }
  return layout(name,theme,cells,heals.map(([x,y])=>center(x+y*COLS)));
}
export function layout(name,theme,cells,heals,cols=COLS,rows=ROWS){
  const open=[], exits=[];
  cells.forEach((type,i)=>{
    exits[i]=[];
    if(type) return;
    open.push(i);
    for(const j of [i-1,i+1,i-cols,i+cols])
      if(cells[j]===0 && Math.abs(i%cols-j%cols)<=1) exits[i].push(j);
  });
  return {name,theme,cells,open,exits,heals,cols,rows,w:cols*CELL,h:rows*CELL};
}

function atlasArena(info){
  const {cols,rows}=info,cells=Array(cols*rows).fill(0);
  const grid=(x,y)=>clamp(Math.floor(x*cols/100),0,cols-1)+cols*clamp(Math.floor(y*rows/60),0,rows-1);
  for(const [x,y,w,h,type] of info.blocks){
    const a=grid(x,y),b=grid(x+w-.01,y+h-.01);
    // The artwork fills each obstacle's footprint, but a single barricade
    // must cover just one cell along its short axis or it becomes a double lock.
    const endX=type===2?a%cols:b%cols;
    for(let j=Math.floor(a/cols);j<=Math.floor(b/cols);j++)for(let i=a%cols;i<=endX;i++)cells[i+j*cols]=type;
  }
  const markers=Object.fromEntries(Object.entries(info.markers).map(([k,v])=>[k,v.map(([x,y])=>grid(x,y))]));
  for(const v of Object.values(markers))for(const i of v)cells[i]=0;
  const visit=()=>{
    const start=cells.findIndex(x=>!x),q=[start],seen=new Set(q);
    for(const i of q)for(const j of [i-1,i+1,i-cols,i+cols])
      if(cells[j]===0&&Math.abs(i%cols-j%cols)<=1&&!seen.has(j)){seen.add(j);q.push(j)}
    return seen;
  };
  // Single-cell art wedges created by rounding must never become spawns.
  // If rounding closes a genuine region, open the lowest-cost separator.
  for(let attempt=0;attempt<cols*rows;attempt++){
    const seen=visit(), missing=cells.findIndex((v,i)=>!v&&!seen.has(i));
    if(missing<0)break;
    const q=[missing],via=new Map([[missing,-1]]);
    for(let n=0;n<q.length;n++){
      const i=q[n];if(seen.has(i)){
        for(let j=i;j!==-1;j=via.get(j))cells[j]=0;
        break;
      }
      const adjacent=[i-1,i+1,i-cols,i+cols].filter(j=>j>=0&&j<cells.length&&Math.abs(i%cols-j%cols)<=1&&!via.has(j));
      for(const j of adjacent.sort((a,b)=>cells[a]-cells[b])){via.set(j,i);q.push(j)}
    }
  }
  const opens=cells.map((v,i)=>v?-1:i).filter(i=>i>=0);
  const nearest=(x,y)=>opens.reduce((best,i)=>distance(center(i,cols),{x,y})<distance(center(best,cols),{x,y})?i:best,opens[0]);
  const pickup=[[.30,.30],[.70,.70],[.30,.70],[.70,.30]].map(([x,y])=>center(nearest(x*cols*CELL,y*rows*CELL),cols));
  return {...info,...layout(info.name,info.theme,cells,pickup,cols,rows),points:Object.fromEntries(Object.entries(markers).map(([k,v])=>[k,v.map(i=>center(i,cols))]))};
}

export const MAPS=[
  arena('Рыжий каньон','sand',[
    [2,2,3,1],[2,3,1,1,2],[6,1,1,1,2],[8,2,1,3],[9,2,1,1],
    [12,1,1,2,2],[15,2,3,1],[20,1,1,3],[18,4,2,1,2],
    [0,6,2,1],[4,5,2,1,2],[5,6,1,2],[8,7,2,1,2],
    [10,5,3,1],[14,5,1,1,2],[16,6,2,1],[20,7,1,1,2]
  ],[[3,7],[19,7],[11,3],[11,11]]),
  arena('Изумрудный остров','grass',[
    [0,0,2,1,3],[0,1,1,1,3],[4,0,2,3,3],[5,3,2,2,3],
    [0,5,3,2,3],[2,3,1,1,2],[3,8,1,3],[4,9,1,2,2],
    [8,1,1,2],[10,2,3,1,2],[9,5,2,1],[13,4,2,2,3],
    [15,4,2,1,3],[14,1,2,1],[18,2,3,1],[19,3,1,2],
    [5,6,2,1,2],[7,6,1,2],[10,7,3,1,3],[15,6,1,1]
  ],[[3,4],[19,10],[11,4],[11,10]]),
  arena('Полярная база','ice',[
    [1,2,2,2,2],[5,1,1,5],[3,5,2,1],[7,2,3,1],
    [8,4,1,3],[9,4,1,1,2],[11,0,1,2],[12,3,3,1],
    [12,4,1,1],[16,1,2,1,2],[19,2,1,4],[20,3,1,1,2],
    [0,7,3,1],[4,8,3,1,2],[6,7,1,1],[10,7,3,1],
    [14,6,3,1,2],[16,4,1,1],[21,6,2,1]
  ],[[2,6],[20,8],[11,5],[11,9]]),
  arena('Вулканическая долина','lava',[
    [2,2,3,2],[6,5,2,2],[9,0,1,4],[12,3,2,2],[2,9,3,1],[8,9,1,3],[11,6,1,1,2],[15,6,2,1]
  ],[[1,5],[21,9],[11,2],[11,12]]),
  arena('Заброшенный город','city',[
    [1,1,3,2],[6,1,2,2],[9,1,2,4],[13,1,3,2],[18,1,4,2],
    [2,5,2,2],[6,5,2,2],[13,5,3,2],[18,5,2,2],[4,9,1,1,2],[12,4,1,1,2]
  ],[[5,3],[17,11],[1,7],[21,7]]),
  arena('Тропический архипелаг','isles',[
    [7,0,1,3,3],[7,4,1,3,3],[7,8,1,3,3],[7,12,1,3,3],
    [2,1,3,2],[3,5,2,1,2],[9,3,2,2],[12,6,1,2],[1,9,3,2],[10,0,3,1]
  ],[[5,7],[17,7],[11,2],[11,12]]),
  arena('Военный завод','factory',[
    [2,2,4,1],[2,3,1,2],[8,1,1,4],[10,3,3,1],[15,1,3,2],[19,4,2,2],
    [4,6,2,1,2],[1,10,2,1],[8,9,3,1,2],[14,5,2,1,2]
  ],[[1,7],[21,7],[11,1],[11,13]]),
  arena('Ночной мегаполис','neon',[
    [1,2,4,2],[4,4,1,2],[7,2,2,4],[10,0,1,3],[12,4,1,3],[15,2,1,3],
    [18,1,2,2],[18,5,4,1],[2,8,1,3],[6,8,2,1,2]
  ],[[5,7],[17,7],[11,3],[11,11]]),
  arena('Египетские руины','egypt',[
    [3,2,2,2],[7,1,1,1],[7,4,1,2],[9,4,1,2],[13,1,3,2],[18,3,1,3],
    [20,1,1,1],[1,5,2,1],[5,7,1,1],[11,2,1,1],[12,7,1,1,2]
  ],[[4,5],[18,9],[11,4],[11,10]]),
  arena('Кыргызские горы','kyrgyz',[
    [11,0,1,3,3],[11,4,1,3,3],[2,1,3,2],[5,3,1,3],[7,1,2,1,2],
    [1,6,2,1],[3,9,2,3],[6,8,2,1,2],[8,5,2,1],[9,9,1,3],[6,12,2,1]
  ],[[4,7],[18,7],[10,3],[12,11]]),
  arena('Бирюзовая дамба','dam',[
    // Water separates the two halves. North and south crossings stay open.
    [11,0,1,3,3],[11,5,1,2,3],[11,7,1,1,2],
    // Mirrored permanent cover along the banks and back approaches.
    [4,2,2,1],[5,5,1,1],[4,8,2,1],[4,11,1,2],
    [8,1,1,2],[8,5,1,1],[8,9,1,1],[8,12,1,2],
    [2,4,1,1],[2,10,1,1]
  ],[[6,3],[16,11],[6,11],[16,3]]),
  ...atlas.slice(1).map(atlasArena)
];
Object.assign(MAPS.find(m=>m.theme==='dam'),{atlasMode:'flag',feature:atlas[0].feature});

export function touches(map,x,y,r,projectile=false) {
  const {cols=COLS,rows=ROWS,w=W,h=H}=map;
  if(x<r || y<r || x>w-r || y>h-r) return true;
  for(let j=Math.max(0,Math.floor((y-r)/CELL));j<=Math.min(rows-1,Math.floor((y+r)/CELL));j++){
    for(let i=Math.max(0,Math.floor((x-r)/CELL));i<=Math.min(cols-1,Math.floor((x+r)/CELL));i++){
      const t=map.cells[j*cols+i];
      if(t===0 || (t===3 && projectile))continue;
      const dx=x-clamp(x,i*CELL,(i+1)*CELL), dy=y-clamp(y,j*CELL,(j+1)*CELL);
      if(dx*dx+dy*dy<r*r) return true;
    }
  }
  return false;
}

// Steering sets a heading. Speed is measured along the hull, never sideways.
export function move(map, player, x, y, dt, others, boosted=false, slowed=false) {
  const {radius,speed,hullRate,accelTime,brakeTime}=TANKS[player.kind];
  const boost=boosted?ULTS[player.kind]:null;
  const turbo=boost?.accel;
  const throttle=Math.min(1,Math.hypot(x,y));
  let target=0;
  if(throttle>0){
    const heading=Math.atan2(y,x);
    player.body=rotateToward(player.body,heading,hullRate,dt*(turbo?boost.turn:1));
    // Slow down in tight turns and brake before driving in the opposite direction.
    const alignment=Math.max(0,Math.cos(heading-player.body));
    target=speed*(1+(player.boost?.speed||0)*.12)*(slowed?(player.slowFactor??.7):1)*Math.max(boost?.speed??1,player.haste??0)*throttle*alignment*alignment;
  }
  const before=player.driveSpeed;
  if(!before&&!target)return;
  const rate=speed*(player.moon?.42:1)/(target>before?accelTime/(turbo?boost.accel:1):brakeTime);
  const ramp=Math.min(dt,Math.abs(target-before)/rate);
  player.driveSpeed=before+clamp(target-before,-rate*dt,rate*dt);
  // Integrate the ramp, including a possible stop partway through the tick.
  const travel=(before+player.driveSpeed)*.5*ramp+target*(dt-ramp);
  const dx=Math.cos(player.body)*travel,dy=Math.sin(player.body)*travel;
  const blocked=(a,b)=>touches(map,a,b,radius)||others.some(p=>p!==player && p.hp>0 &&
    (p.x-a)**2+(p.y-b)**2 < (TANKS[p.kind].radius+radius)**2);
  const canX=Math.abs(dx)>1e-9&&!blocked(player.x+dx,player.y);
  if(canX)player.x+=dx;
  const canY=Math.abs(dy)>1e-9&&!blocked(player.x,player.y+dy);
  if(canY)player.y+=dy;
  if(!canX&&!canY)player.driveSpeed=0;
}

export let settings,modeClasses,TANKS,ULTS,roster,mapIds,enabledKeys,RESPAWN,SHIELD;
export function installRules(next){
  ({settings,modeClasses,TANKS,ULTS,roster,mapIds,enabledKeys}=next);
  RESPAWN=settings.respawn*1000;
  SHIELD=settings.shield;
}
installRules(compileRules(config));
export const initialSettings=config;
