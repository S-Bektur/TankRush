import {compileRules,installRules,initialSettings,TANKS,CLASSES,modeClasses,roster,mapIds,enabledKeys,settings,MAPS,MAX_PLAYERS,MIRAGE,COLS,ROWS,layout,center,cellOf} from './rules.mjs';

const catalog={
  solo:['Каждый сам за себя','Больше всего уничтожений к концу матча. Без таймера бой бесконечный.'],
  team:['Командный бой','Две команды. Первыми наберите 30 уничтожений. Союзники защищены от вашего огня.'],
  elimination:['На выбывание','Одна жизнь на раунд. Уничтожьте команду противника. До 3 побед, раунд длится 90 секунд.'],
  flag:['Захват флага','Заберите флаг соперника и привезите к своему флагу. До 3 захватов.'],
  hill:['Царь горы','Удерживайте круг в одиночку до 150 очков. Каждые 45 секунд круг меняет место.'],
  royale:['Королевская битва','Одна жизнь. Собирайте улучшения и оставайтесь внутри сужающегося круга.'],
  siege:['Уничтожение базы','Разрушьте вражеский штаб с 3000 HP. Обе базы охраняют турели.'],
  duel:['Дуэль','Арена 1 на 1. Выиграйте 5 раундов. Между раундами можно сменить танк.'],
  survival:['Выживание','От 1 до 4 игроков. Пройдите 10 волн, улучшайте танк. В волнах 5 и 10 вас ждёт босс.'],
  chaos:['Безумие','Случайные танки и бонусы. Ульта заряжается в 5 раз быстрее, перезарядка вдвое короче. До 30 уничтожений.'],
  race:['Гонка вооружений','Пройдите все разрешённые танки по порядку. Каждое уничтожение открывает следующий танк.']
};
const entries=Object.entries(catalog);
const modesFor=enabledKeys=>Object.fromEntries(enabledKeys('Режимы',entries.map(([,v])=>v[0])).map(i=>entries[i]));
const timesFor=settings=>[...new Set([3,5,10,settings.respawn])].sort((a,b)=>a-b);
export let MODES=modesFor(enabledKeys),respawnTimes=timesFor(settings);
export const FEATURES=['Песчаные коридоры и каменные укрытия','Островки воды и густые рощи','Ледяные стены и узкие проходы','Раскалённая лава отнимает броню','Перекрёстки и брошенные машины','Мосты разрушаются от выстрелов и восстанавливаются','Движущиеся платформы и взрывоопасные бочки','Фары, дождь и ограниченная видимость','Периодические песчаные бури','Юрты, река и скрытые тропы между скалами'];
export const teams=m=>['team','flag','siege','elimination'].includes(m);
export const ally=(a,b)=>!!a.team&&a.team===b.team;
export const limits=m=>m==='duel'?[2,2]:m==='survival'?[1,4]:m==='royale'?[10,20]:teams(m)?[4,10]:[2,MAX_PLAYERS];
export function allowedClasses(mode,source={modeClasses,roster,TANKS}){
  const name=catalog[mode][0],groups=source.modeClasses[name]??CLASSES;
  if(!Array.isArray(groups)||groups.some(g=>!CLASSES.includes(g)))throw Error('shared/settings.json — классы для '+name);
  const available=CLASSES.filter(g=>groups.includes(g)&&source.roster.some(i=>source.TANKS[i].group===g));
  if(!available.length)throw Error('shared/settings.json — нет доступных танков для '+name);
  return available;
}
for(const id of Object.keys(MODES))allowedClasses(id);
// Validate the entire snapshot before changing live bindings.
let signature=JSON.stringify(initialSettings);
export function applySettings(config){
  const key=JSON.stringify(config);
  if(signature===key)return false;
  const next=compileRules(config),modes=modesFor(next.enabledKeys);
  for(const id of Object.keys(modes))allowedClasses(id,next);
  installRules(next);
  MODES=modes;
  respawnTimes=timesFor(next.settings);
  signature=key;
  return true;
}
export function options(m={}){
  const mode=m.mode??Object.keys(MODES)[0];
  if(!Object.hasOwn(MODES,mode))throw Error('Режим отключён');
  const allowedRoster=m.modernTanks===false?roster.filter(i=>i!==MIRAGE):roster;
  const allowed=allowedClasses(mode,{modeClasses,roster:allowedRoster,TANKS}),classes=m.classes??allowed;
  if(!Array.isArray(classes)||!classes.length||classes.length>3||new Set(classes).size!==classes.length||
    classes.some(g=>!allowed.includes(g)))throw Error('Недоступный класс танков');
  const kinds=allowedRoster.filter(i=>classes.includes(TANKS[i].group));
  const [lo,hi]=limits(mode);
  const cap=m.cap??(mode==='royale'?12:mode==='duel'?2:mode==='survival'?4:8);
  if(!Number.isInteger(cap)||cap<lo||cap>hi||teams(mode)&&cap%2)throw Error('Некорректный размер комнаты');
  const bots=m.bots??0;
  if(!Number.isInteger(bots)||bots<0||bots>=cap||mode==='survival'&&bots)throw Error('Проверьте число ботов');
  const modifier=['fog','meteor','moon'].includes(m.modifier)?m.modifier:'normal';
  return {mode,classes,kinds,cap,bots,modifier,hunt:mode==='survival'&&m.hunt===true,destructible:m.destructible===true,minutes:[0,3,5,10,15].includes(m.minutes)?m.minutes:0,
    respawn:(respawnTimes.includes(m.respawn)?m.respawn:settings.respawn)*1000,
    heals:settings.heals&&m.heals!==false,ults:settings.ults&&m.ults!==false,level:[0,1,2].includes(m.level)?m.level:1};
}
export function mapsForMode(mode,catalog){
  return mapIds.filter(i=>{
    const owner=MAPS[i].atlasMode;
    if(catalog==='legacy')return !owner;
    if(catalog==='atlas')return owner===mode;
    return !owner||owner===mode;
  });
}
export function arenaMap(id,mode){
  if(!mapIds.includes(id))throw Error('Карта отключена');
  const src=MAPS[id],cells=src.cells.slice();
  if(src.atlasMode&&src.atlasMode!==mode&&(!mapIds.some(i=>!MAPS[i].atlasMode)||src.theme!=='dam'))throw Error('Карта не подходит для режима');
  if(mode!=='duel'||src.points)return {...src,cells,small:false};
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
    const edge=x<4||x>18||y<3||y>11;
    const dx=x-11,dy=y-7;
    const wall=(Math.abs(dx)===4&&Math.abs(dy)===2)||(Math.abs(dx)===2&&Math.abs(dy)<=1&&dy===Math.sign(dx)*(id%3-1))||
      (Math.abs(dx)===1&&Math.abs(dy)===3);
    cells[y*COLS+x]=edge?1:wall?2:0;
  }
  return {...layout(src.name,src.theme,cells,[center(11+4*COLS),center(11+10*COLS)]),small:true};
}
export const tiles=(...list)=>list.map(([x,y])=>center(x+y*COLS));
export function terrain(map){
  const t=map.theme;
  const bridges=t==='isles'?tiles([7,3],[7,7],[7,11],[15,3],[15,7],[15,11]):t==='kyrgyz'?tiles([11,3],[11,7],[11,11]):[];
  const lava=t==='lava'?tiles([4,5],[5,5],[5,6],[5,7],[6,7],[7,7],[10,3],[11,3],[12,11],[11,11],[18,9],[17,9],[17,8],[17,7],[16,7],[15,7]):[];
  const barrels=t==='factory'?tiles([5,4],[17,10],[9,7],[13,7],[14,4],[8,10]):[];
  const free=p=>!map.cells[cellOf(p.x,p.y,map.cols)];
  return {bridges:bridges.filter(free),lava:lava.filter(free),barrels:barrels.filter(free)};
}
