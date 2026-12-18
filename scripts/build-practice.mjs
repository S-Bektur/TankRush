// Run from the project root with Node.js. This exports a single offline HTML
// document using native browser ES modules embedded in a local import map.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import {TANKS} from '../shared/rules.mjs';
const read=file=>readFileSync(file,'utf8').replace(/^\uFEFF/,'');
const url=file=>'data:image/'+(file.endsWith('.svg')?'svg+xml':'webp')+';base64,'+readFileSync('client/'+file).toString('base64');
const assets=s=>s.replace(/art\/(icon\.svg|logo\.svg|canyon\.webp|0\.webp)/g,link=>url(link));
const inline=(s)=>'data:text/javascript;base64,'+Buffer.from(s,'utf8').toString('base64');
const imports={};
const smartDam=process.argv.includes('--smart-dam');
const dam=smartDam||process.argv.includes('--dam');
const atlasBuild=process.argv.includes('--atlas');
for(const file of ['shared/atlas.mjs','shared/rules.mjs','shared/modes.mjs','server/match.mjs','server/dam-bots.mjs','server/atlas-bots.mjs','client/match-ui.mjs','server/arena.mjs','server/weapons.mjs','client/terrain.mjs','client/sprites.mjs',
    'client/career.mjs','client/tracks.mjs','client/replay.mjs','client/battle.mjs','client/ui.mjs','scripts/practice-client.mjs','client/main.mjs']){
  let source=read(file);
  if(file==='shared/rules.mjs'){
    source=source.replace(/^import config from .*$/m,()=> 'const config='+JSON.stringify(JSON.parse(read(atlasBuild?'shared/settings-atlas.json':'shared/settings.json')))+';');
  }
  if(file==='client/ui.mjs'){
    const sprites=TANKS.map((_,n)=>url('art/'+n+'.webp'));
    source=source.replace("export const art=i=>'art/'+i+'.webp';",
      'const images='+JSON.stringify(sprites)+';\nexport const art=i=>images[i];');
  }
  if(file==='client/main.mjs'){
    source=source.replace("$('quick').onclick=requestQuick;","$('quick').hidden=true;");
    source="import { Practice } from '../scripts/practice-client.mjs';\n"+source
      .replace(/  const configured=[\s\S]*?  socket=new WebSocket\(url\);/,'  socket=new Practice();')
      .replace(/history\.replaceState\([^\n]+/g,'')
      .replace(/^\$\('joinRoom'\).onclick=.*$/m,
        "$('joinRoom').onclick=()=>enter({type:'create',map:map<0?mapIds[0]:map,mode:'solo',bots:7,cap:8,minutes:3,destructible:true});")
      .replace(/const invite=new URLSearchParams[\s\S]+$/,'')
      .replace('Комната \'+battle.info.code+\' · Бой','Тренировка · Бой');
    if(atlasBuild)source=source.replace("$('quick').hidden=true;","globalThis.TANKRUSH_ATLAS=true;$('quick').onclick=()=>openDialog('create','Создать комнату');$('createRoom').hidden=true;$('joinRoom').hidden=true;$('destructible').checked=true;");
    if(smartDam)source=source.replace("$('quick').hidden=true;",
      "const launchDam=smartDam=>enter({type:'create',map:MAPS.findIndex(m=>m.theme==='dam'),mode:'flag',cap:6,bots:5,destructible:true,smartDam});$('quick').onclick=()=>launchDam(true);$('joinRoom').onclick=()=>launchDam(false);");
    else if(dam)source=source.replace("$('quick').hidden=true;",
      "$('quick').onclick=()=>enter({type:'create',map:MAPS.findIndex(m=>m.theme==='dam'),mode:'flag',cap:6,bots:5,destructible:true});");
    if(source.includes('new WebSocket')||!source.includes('new Practice()'))throw Error('Practice entry point missing');
  }
  source=source.replace(/from '(\.[^']+)'/g,(_,p)=>"from 'tankrush/"+basename(p)+"'");
  imports['tankrush/'+basename(file)]=inline(source);
}
let html=assets(read('client/index.html')).replace('<body>','<body data-local-room>').replace('<link rel="stylesheet" href="style.css">',
  '<style>'+assets(read('client/style.css'))+' #password{display:none}#invite{pointer-events:none}#invite>span:last-child,.private{display:none!important}</style>')
  .replace('Tank Rush — Танковая арена','Tank Rush — Тренировка')
  .replace('Создать комнату','Настроить бой').replace('Список комнат','Быстрый бой')
  .replace('data-icon="login"','data-icon="play"')
  .replace('id="invite" class="hudBox" title="Скопировать ссылку на комнату"','id="invite" class="hudBox" disabled style="opacity:1"')
  .replace('Пригласите друга по коду комнаты','Свободный заезд')
  .replace('Выйти из комнаты','Выйти в гараж')
  .replace(/Нажмите на код комнаты[^<]+/,'В этом файле доступна тренировка. Для игры с друзьями запустите сервер из архива и откройте его адрес в браузере.')
  .replace('<script type="module" src="main.mjs"></script>','<script type="importmap">'+JSON.stringify({imports})+'</script><script type="module">import "tankrush/main.mjs";</script>');
if(atlasBuild){
  html=html.replace('Tank Rush — Тренировка','Tank Rush — Атлас арен')
    .replace('Быстрый бой</span></button>','Выбрать арену</span></button>')
    .replace('</style>','#createRoom,#joinRoom{display:none!important} .atlas-tip{color:#bce7de;font-size:.9rem}</style>')
    .replace('Выбрать арену</span></button>','Выбрать арену</span></button><p class="atlas-tip">22 арены · 11 режимов · игра с ботами</p>');
}
if(smartDam){
  html=html.replace('Tank Rush — Тренировка','Tank Rush — Тест ботов на Дамбе')
    .replace(/(<button[^>]+id="quick"[^>]*>)[\s\S]*?<\/button>/,'$1<span data-icon="play"></span><span id="quickLabel">Новая тактика</span></button>')
    .replace(/(<button[^>]+id="joinRoom"[^>]*>)[\s\S]*?<\/button>/,'$1<span data-icon="play"></span>Обычные боты</button>')
    .replace('</style>','#createRoom{display:none!important}#menu .launch #joinRoom{grid-column:1/-1}.damNote{grid-column:1/-1;margin:.3rem 0;color:#cfe8e2;font:600 .82rem/1.3 system-ui}.damNote strong{color:#aef0cd}</style>')
    .replace('Обычные боты</button>','Обычные боты</button><p class="damNote"><strong>Бирюзовая дамба · 3 на 3.</strong> Уведи флаг: новый бот должен прикрыть тебя. Если на переправе их подбивают, они могут сменить путь. Три попадания открывают центральные ворота.</p>');
}else if(dam){
  html=html.replace('Tank Rush — Тренировка','Tank Rush — Бирюзовая дамба')
    .replace(/(<button[^>]+id="quick"[^>]*>)[\s\S]*?<\/button>/,'$1<span data-icon="play"></span>Испытать дамбу</button>')
    .replace(/<button id="(?:createRoom|joinRoom)".*?<\/button>/g,m=>m.replace('<button','<button hidden'))
    .replace('</style>','#createRoom,#joinRoom{display:none!important}.trial-tip{margin:.55rem 0 0;color:#cde8cf;font-size:.83rem;line-height:1.3}</style>')
    .replace('Испытать дамбу</button>','Испытать дамбу</button><p class="trial-tip">Захват флага · 5 ботов. Три попадания открывают путь через центральные ворота. Боковые переправы открыты с начала боя.</p>');
}
const dest=resolve(process.argv[2]||'TankRush-Practice.html');
writeFileSync(dest,html);
console.log('Created '+dest);
