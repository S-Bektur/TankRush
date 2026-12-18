const fs=require('fs'),root='dist/yandex/';
const read=n=>fs.readFileSync(n,'utf8').replaceAll('\r\n','\n'),put=(n,s)=>fs.writeFileSync(root+n,s.replaceAll('.mjs','.js'));
for(let d of ['','server','shared'])fs.mkdirSync(root+d,{recursive:true});
fs.cpSync('client/art',root+'art',{recursive:true});
for(let n of fs.readdirSync('client').filter(x=>x!=='art')){
let s=read('client/'+n).replaceAll('../shared/','./shared/');
if(n==='index.html')s=s.replace('name="game-server" content=""','name="game-server" content="wss://tankrush.onrender.com/ws/atlas"').replace('</head>','<script src="/sdk.js"></script></head>').replace('id="roomSubmit">Создать комнату</button>','id="roomSubmit">Бой по сети</button><button type="submit" id="offline" class="action">Тренировка с ботами</button>').replace('ссылку на комнату','код комнаты');
if(n==='ui.mjs')s=s.replace('let ctx,','let muted=false;export function platformMute(on){muted=on;if(on)ctx?.suspend().catch(()=>{});else if(ctx)enableAudio()}\nlet ctx,').replace('if(!soundOn||!window','if(muted||!soundOn||!window');
if(n==='battle.mjs')s=s.replace('get active(){return','get active(){return !window.platformPaused&&');
if(n==='main.mjs'){
s="import {Practice} from './practice.js';import {platformMute} from './ui.js';let pendingConfig,practice,ysdk,paused=false,playing=false;\n"+s;
s=s.replace(/^\s*history.replaceState.*$/gm,'').replaceAll('location.href','battle.info.code').replaceAll('Ссылка на комнату скопирована','Код комнаты скопирован')
.replace('if(!synced||!socket||','if(practice){practice.send(JSON.stringify(packet));return true}if(!synced||!socket||')
.replace('battle=null;','battle=null;practice=null;syncGame();if(pendingConfig){acceptSettings(pendingConfig);pendingConfig=null}')
.replace('battle=new Battle(m,send);',"battle=new Battle(m,send);$('invite').disabled=!!practice;syncGame();")
.replace('socket=new WebSocket(url);',"try{socket=new WebSocket(url)}catch{setConnected('off','Только тренировка');return}")
.replace(/socket.onmessage=e=>\{([\s\S]*?)\};\s*socket.onclose=/,(_,body)=>'socket.onmessage=e=>{if(!practice)receive(e);else {const m=JSON.parse(e.data);if(m.type==="settings"){clearTimeout(settingsTimer);pendingConfig=m}}};socket.onclose=')
.replace('function connect()', 'function receive(e){'+read('client/main.mjs').split('socket.onmessage=e=>{')[1].split('socket.onclose=')[0]+'\nfunction connect()')
.replace('clearTimeout(settingsTimer);synced=false;', 'clearTimeout(settingsTimer);synced=false;pendingConfig=null;')
.replace('if(battle){home();toast','if(battle&&!practice){home();toast')
.replace('waiting=send({kind','if(data.local){delete data.local;practice=new Practice();practice.onmessage=receive;data.bots=data.mode==="survival"?0:Math.min(data.cap-1,Math.max(1,data.bots))}waiting=send({kind')
.replace("enter({type:'create',","enter({type:'create',local:e.submitter?.id==='offline',")
.replace("$('pauseText').textContent='Комната '","$('pauseText').textContent=practice?'Тренировка приостановлена.':'Комната '")
.replace('modal.close();','modal.close();syncGame();').replace('modal.showModal();','modal.showModal();syncGame();');
s+=
"\nfunction syncGame(){window.platformPaused=paused||window.adPlaying||document.hidden;if(window.platformPaused)battle?.release();platformMute(window.platformPaused);const run=!!battle&&!modal.open&&!window.platformPaused;if(ysdk&&playing!==run){playing=run;ysdk.features.GameplayAPI?.[run?'start':'stop']()}}\n"+
"document.addEventListener('visibilitychange',syncGame);document.addEventListener('contextmenu',e=>{if(!e.target.closest('input'))e.preventDefault()});syncGame();\n"+
"window.YaGames?.init().then(api=>{ysdk=api;career.platform(api,on=>{window.adPlaying=on;syncGame()});document.documentElement.lang=['ru'].find(lang=>lang===api.environment.i18n.lang)||'ru';api.on('game_api_pause',()=>{paused=true;syncGame()});api.on('game_api_resume',()=>{paused=false;syncGame()});requestAnimationFrame(()=>{api.features.LoadingAPI.ready();syncGame()})}).catch(console.warn);\n";
}
put(n.replace('.mjs','.js'),s)}
for(const f of ['shared/atlas','shared/rules','shared/modes','server/dam-bots','server/atlas-bots','server/arena','server/weapons','server/match'])put(f+'.js',read(f+'.mjs').replace(/^import config .*$/m,()=> 'const config='+JSON.stringify(JSON.parse(read('shared/settings-atlas.json')))+';'));
put('practice.js',read('scripts/practice-client.mjs').replace('../shared/','./shared/').replace('../server/','./server/').replace('../client/','./').replace(/constructor\(\)[\s\S]*?send\(packet\)/,'constructor(){this.readyState=1} deliver(message){queueMicrotask(()=>this.onmessage({data:JSON.stringify(message)}))}\n  send(packet)').replace('const now=performance.now()','const now=this.now??performance.now()').replace('let last=now;','let last=this.now=now;').replace(/room.tick\(current,[\s\S]*?last=current;/,"const dt=Math.min((current-last)/1000,.04);last=current;if(window.platformPaused||document.hidden||$('modal').open)return;this.now+=dt*1000;room.tick(this.now,dt);").replace('room.snapshot(current)','room.snapshot(this.now)'));
for(const marker of ['function receive(e)','practice.onmessage=receive','if(practice){practice.send','acceptSettings(m)','pendingConfig=m','/sdk.js']){
  if(!(read(root+'main.js')+read(root+'index.html')).includes(marker))throw Error('Missing integration: '+marker);
}
for(const f of fs.readdirSync(root,{recursive:true}).filter(n=>n.endsWith('.js'))){
require('child_process').execFileSync(process.execPath,['--check',root+f]);
for(let [,dep] of read(root+f).matchAll(/from ['"]([^'"]+)['"]/g))if(!fs.existsSync(require('path').resolve(root,require('path').dirname(f),dep)))throw Error(f+' '+dep)}

