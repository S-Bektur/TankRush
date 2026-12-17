// Rules and geometry are shared. Only the server advances the simulation.
export const ULTS=[
  {name:'Перегрузка',icon:'ϟ',ms:15000,speed:1.3,info:'Удвоенная скорострельность, +30% к скорости и +50% к повороту башни на 15 с.'},
  {name:'Крепость',icon:'⬡',ms:15000,speed:.6,info:'+40 здоровья, на 15 с урон снижен на 80%, скорость — на 40%.'},
  {name:'Форсаж',icon:'»',ms:10000,speed:1.8,info:'На 10 с скорость +80%, разгон ×3, поворот +70%. Таран наносит 35 урона каждому врагу один раз.'},
  {name:'Призрак',icon:'◐',ms:15000,speed:1.25,info:'Невидимость и +25% к скорости на 15 с. Выстрел наносит двойной урон и снимает маскировку.'},
  {name:'Огненный шторм',icon:'✹',ms:5000,info:'12 огненных шаров по 15 урона. Огонь наносит 10 урона в секунду в течение 4 с.'},
  {name:'Ракетный рой',icon:'✦',ms:2000,info:'6 самонаводящихся ракет по 18 урона. От них можно уйти за укрытие.'},
  {name:'Абсолютный ноль',icon:'❄',ms:3000,info:'Снаряды замедляют на 30%. Ульта замораживает врагов в радиусе 235 на 3 с.'},
  {name:'Гроза',icon:'ϟ',ms:8000,info:'Разряд бьёт до трёх целей. Ульта автоматически поражает ближайшего врага каждую секунду в течение 8 с.'},
  {name:'Жажда крови',icon:'♦',ms:10000,info:'Возвращает 25% урона в виде здоровья. На 10 с вампиризм растёт до 75%, урон — на 40%.'},
  {name:'Минное поле',icon:'✹',ms:0,info:'Гранаты бьют по площади. Ульта рассыпает 12 мин по 45 урона на 25 с.'},
  {name:'Отражение',icon:'◇',ms:7000,info:'Снаряды дважды отскакивают от стен. На 7 с возвращает входящие снаряды отправителю.'},
  {name:'Заражение',icon:'☣',ms:10000,info:'Снаряды отравляют на 4 с. В течение 10 с танк оставляет за собой облака яда.'},
  {name:'Бомбардировка',icon:'⌖',ms:3000,info:'Стреляет через стены в точку прицела. Ульта вызывает 15 ударов вокруг неё.'}
];
export const TANKS = [
  {name:'Шторм', hullRate:180, accelTime:0.55, brakeTime:0.3, turretSpeed:240, role:'Средний', hp:135, speed:218, damage:28, reload:525, velocity:655, radius:25, color:'#44baff'},
  {name:'Титан', hullRate:100, accelTime:0.95, brakeTime:0.55, turretSpeed:120, role:'Тяжёлый', hp:205, speed:152, damage:80, reload:915, velocity:1200, radius:29, color:'#ff6757',
    volley:[[-10,0],[10,0]]},
  {name:'Искра', hullRate:270, accelTime:0.32, brakeTime:0.16, turretSpeed:360, role:'Лёгкий', hp:95, speed:302, damage:15, reload:288, velocity:605, radius:22, color:'#b6f442'},
  {name:'Фантом', hullRate:145, accelTime:0.65, brakeTime:0.35, turretSpeed:180, role:'Плазма', hp:110, speed:195, damage:58, reload:1090, velocity:905, radius:24, color:'#ce8bff'},
  {name:'Вулкан', hullRate:160, accelTime:0.75, brakeTime:0.2, turretSpeed:210, role:'Залп веером', hp:155, speed:200, damage:90, reload:760, velocity:575, radius:26, color:'#ffad42',
    volley:[[-8,-.145],[0,0],[8,.145]], preferredDistance:125},
  {name:'Шершень', hullRate:225, accelTime:0.42, brakeTime:0.22, turretSpeed:300, role:'Очередь', hp:115, speed:262, damage:42, reload:840, velocity:735, radius:23, color:'#ffda26',
    burst:3, burstGap:110, preferredDistance:270},
  {name:'Ледник',role:'Криопушка',hp:160,speed:185,damage:31,reload:810,velocity:580,radius:27,hullRate:132,accelTime:.72,brakeTime:.38,turretSpeed:165,color:'#90edff'},
  {name:'Зевс',role:'Цепной разряд',hp:125,speed:225,damage:26,reload:700,velocity:840,radius:24,hullRate:195,accelTime:.47,brakeTime:.26,turretSpeed:285,color:'#68aaff'},
  {name:'Жнец',role:'Вампир',hp:120,speed:240,damage:24,reload:610,velocity:710,radius:23,hullRate:208,accelTime:.46,brakeTime:.23,turretSpeed:265,color:'#ff5476'},
  {name:'Сапёр',role:'Гранатомёт',hp:175,speed:190,damage:46,reload:1010,velocity:430,radius:27,hullRate:136,accelTime:.74,brakeTime:.38,turretSpeed:155,color:'#cfda69'},
  {name:'Зеркало',role:'Рикошет',hp:165,speed:195,damage:29,reload:720,velocity:650,radius:25,hullRate:157,accelTime:.66,brakeTime:.33,turretSpeed:230,color:'#5fffe3'},
  {name:'Химера',role:'Яд',hp:145,speed:210,damage:19,reload:660,velocity:605,radius:25,hullRate:172,accelTime:.59,brakeTime:.29,turretSpeed:250,color:'#98ff33'},
  {name:'Голиаф',role:'Артиллерия',hp:190,speed:135,damage:75,reload:1750,velocity:0,radius:30,hullRate:87,accelTime:1.1,brakeTime:.63,turretSpeed:95,color:'#ffac71',preferredDistance:430}
].map(spec=>({volley:[[0,0]],burst:1,burstGap:0,...spec}));
export const CELL=80, COLS=23, ROWS=15, W=COLS*CELL, H=ROWS*CELL;
export const RESPAWN=5000, SHIELD=2000, MAX_PLAYERS=20;
export const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
export const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
export const cellOf=(x,y)=>Math.floor(x/CELL)+COLS*Math.floor(y/CELL);
export const center=i=>({x:(i%COLS+.5)*CELL,y:(Math.floor(i/COLS)+.5)*CELL});
export const validTank=i=>Number.isInteger(i)&&i>=0&&i<TANKS.length;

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
export function layout(name,theme,cells,heals){
  const open=[], exits=[];
  cells.forEach((type,i)=>{
    exits[i]=[];
    if(type) return;
    open.push(i);
    for(const j of [i-1,i+1,i-COLS,i+COLS])
      if(cells[j]===0 && Math.abs(i%COLS-j%COLS)<=1) exits[i].push(j);
  });
  return {name,theme,cells,open,exits,heals};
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
  ],[[4,7],[18,7],[10,3],[12,11]])
];

export function touches(map,x,y,r,projectile=false) {
  if(x<r || y<r || x>W-r || y>H-r) return true;
  for(let j=Math.max(0,Math.floor((y-r)/CELL));j<=Math.min(ROWS-1,Math.floor((y+r)/CELL));j++){
    for(let i=Math.max(0,Math.floor((x-r)/CELL));i<=Math.min(COLS-1,Math.floor((x+r)/CELL));i++){
      const t=map.cells[j*COLS+i];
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
  const turbo=boosted&&player.kind===2;
  const throttle=Math.min(1,Math.hypot(x,y));
  let target=0;
  if(throttle>0){
    const heading=Math.atan2(y,x);
    player.body=rotateToward(player.body,heading,hullRate,dt*(turbo?1.7:1));
    // Slow down in tight turns and brake before driving in the opposite direction.
    const alignment=Math.max(0,Math.cos(heading-player.body));
    target=speed*(1+(player.boost?.speed||0)*.12)*(slowed?.7:1)*(boost?.speed??1)*throttle*alignment*alignment;
  }
  const before=player.driveSpeed;
  if(!before&&!target)return;
  const rate=speed/(target>before?accelTime/(turbo?3:1):brakeTime);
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
