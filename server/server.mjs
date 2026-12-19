import http from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import WS from './vendor/node_modules/faye-websocket/lib/faye/websocket.js';
import {controlRoom} from './admin.mjs';
import { MAPS,initialSettings,validTank,MAX_PLAYERS,MIRAGE } from '../shared/rules.mjs';
import { MODES,applySettings,mapsForMode } from '../shared/modes.mjs';
import { Arena, forViewer } from './arena.mjs';
import {openRooms,quickRoom,roomUnavailable} from './lobby.mjs';
import {makeStage,stagePacket,chooseTeam,armStage,leaveStage,launchStage,stageSeconds} from './staging.mjs';
import atlasConfig from '../shared/settings-atlas.json' with {type:'json'};


const mime={'.json':'application/json; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode=()=>Array.from({length:5},()=>chars[randomInt(chars.length)]).join('');
function clean(raw) {
  return typeof raw==='string'?raw.replace(/[^\p{L}\p{N}_. -]/gu,'').trim().slice(0,16).trim():'';
}
function originAllowed(req) {
  const origin=req.headers.origin;
  if(!origin)return true;
  try {
    const u=new URL(origin);
    return (['http:','https:'].includes(u.protocol) && u.host===req.headers.host)
      || (process.env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).includes(u.origin);
  } catch{return false}
}

export function createGameServer({dual=process.env.TANKRUSH_ATLAS==='1'}={}) {
  const rooms=new Map(), peers=new Set();
  // Old cached clients and released store builds use /ws; they cannot decode
  // any of the new map names or dimensions. Keep the two catalogs isolated.
  const config=dual?{...initialSettings,Карты:Object.fromEntries(MAPS.map(m=>[m.name,m.atlasMode?atlasConfig.Карты[m.name]:initialSettings.Карты[m.name]]))}:initialSettings;
  if(dual)applySettings(config);
  function clientConfig(active,c){
    if(!c)return active;
    const projected={...active};
    if(dual){
      const maps=c.catalog==='atlas'?MAPS:MAPS.filter(m=>!m.atlasMode);
      projected.Карты=Object.fromEntries(maps.map(m=>[m.name,c.catalog==='atlas'&&!m.atlasMode?false:!!active.Карты[m.name]]));
    }
    if(!c.modernTanks)for(const key of ['Танки','Ультимейты']){
      projected[key]={...active[key]};delete projected[key].Мираж;
    }
    return projected;
  }
  const admin=controlRoom(rooms,peers,send,config,clientConfig);
  const paths=new Map();
  function publish(dir,root){
    for(const item of readdirSync(dir,{withFileTypes:true})){
      const relative=root+item.name;
      if(item.isDirectory())publish(new URL(item.name+'/',dir),relative+'/');
      else if(item.isFile()&&Object.hasOwn(mime,extname(item.name)))paths.set(relative,new URL(item.name,dir));
    }
  }
  if(process.env.SERVE_CLIENT!=='0'){
    publish(new URL('../client/',import.meta.url),'/');
    publish(new URL('../shared/',import.meta.url),'/shared/');
    paths.set('/',paths.get('/index.html'));
  }
  const cache=new Map();
  const server=http.createServer((req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','no-cache');
    if(req.url.startsWith('/admin')){admin.handle(req,res,req.url.split('?')[0]).catch(e=>{admin.record(e.message);res.destroy()});return}
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
    const path=req.url.split('?')[0];
    if(path==='/health'){
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify({ok:true,rooms:rooms.size,players:[...rooms.values()].reduce((sum,r)=>sum+r.humans,0)}));
      return;
    }
    const url=paths.get(path);
    if(!url){res.writeHead(404);res.end('Not found');return}
    try {
      if(!cache.has(url) || process.env.NODE_ENV!=='production')cache.set(url,readFileSync(url));
      const data=cache.get(url);
      res.writeHead(200,{'Content-Type':mime[extname(url.pathname)],'Content-Length':data.length});
      res.end(req.method==='HEAD'?undefined:data);
    }catch(e){admin.record(e.message);res.writeHead(500);res.end('Asset unavailable')}
  });

  function send(c,msg) {
    if(c.ws.readyState!==1)return;
    if(c.socket.writableLength>512*1024){c.socket.destroy();return}
    c.ws.send(typeof msg==='string'?msg:JSON.stringify(msg));
  }
  function entered(c){
    const r=c.room,p=c.player;
    send(c,{type:'joined',kinds:r.opt.kinds,selected:p.kind,mode:r.opt.mode,map:r.mapId,code:r.code,id:p.id});
  }
  function publishStage(room,now){
    for(const peer of peers)if(peer.room===room&&peer.player)send(peer,stagePacket(room,peer.player,now));
  }
  function leave(c){
    const room=c.room,player=c.player;
    c.room=c.player=null;
    if(!room)return;
    room.remove(player);
    if(!room.humans)rooms.delete(room.code);
    else if(room.preGame){leaveStage(room);publishStage(room,performance.now())}
  }
  function handle(c,m,now) {
    const error=message=>send(c,{type:'error',message});
    const compatible=kind=>validTank(kind)&&(kind!==MIRAGE||c.modernTanks);
    if(!admin.identify(c,m.device)){send(c,{type:'error',message:'Устройство заблокировано'});return}
    switch(m.type){
      case 'vote':case 'upgrade':
        if(c.room&&!c.room.preGame)c.room.match.action(c.player,m,now);
        break;
      case 'input':
        if(c.room&&!c.room.preGame)c.room.control(c.player,m,now);
        break;
      case 'select':
        if(c.room&&!c.room.preGame)c.room.select(c.player,m.kind,now);
        break;
      case 'settings':
        if(!c.sentSettings){c.staging=c.catalog==='atlas'&&m.roomsV2===1;c.modernTanks=c.catalog!=='legacy'&&m.mirageV1===1;c.sentSettings=true;send(c,admin.snapshot(c))}
        break;
      case 'preMatchTeam':{
        const problem=chooseTeam(c.room,c.player,m.team);
        if(problem)return error(problem);
        publishStage(c.room,now);break;
      }
      case 'preMatchStart':{
        const problem=armStage(c.room,c.player,now);
        if(problem)return error(problem);
        publishStage(c.room,now);break;
      }
      case 'ping':send(c,{type:'pong'});break;
      case 'list':
        if(now-c.lastList<250)return;
        c.lastList=now;
        send(c,{type:'list',rooms:openRooms(rooms.values(),c.catalog,now,{staging:c.staging,modernTanks:c.modernTanks}),updated:true});
        break;
      case 'leave':leave(c);send(c,{type:'left'});break;
      case 'quick':{
        if(c.room)return error('Вы уже в комнате');
        if(!clean(m.name)||!compatible(m.kind))return error('Укажите ник и выберите танк');
        const found=quickRoom(rooms.values(),{catalog:c.catalog,kind:m.kind,now,modernTanks:c.modernTanks});
        if(found)return handle(c,{...m,type:'join',code:found.code,password:''},now);
        // Explicit opt-in keeps already open beta.3 tabs and old Yandex clients
        // working: they do not understand the new empty-search message.
        if(c.catalog==='atlas'&&m.lobby===1){
          const roomsList=openRooms(rooms.values(),c.catalog,now,{staging:c.staging,modernTanks:c.modernTanks});
          return send(c,{type:'quickEmpty',canPractice:!!MODES.solo&&mapsForMode('solo',c.catalog).length>0,rooms:roomsList});
        }
        if(!MODES.solo)return error('Быстрый бой временно отключён');
        return handle(c,{...m,type:'create',mode:'solo',map:-1,cap:8,bots:7,minutes:3,destructible:true,private:false,password:'',preMatch:false},now);
      }
      case 'quickBots':{
        if(c.catalog!=='atlas'||!MODES.solo||!mapsForMode('solo',c.catalog).length)return error('Бой с ботами временно недоступен');
        return handle(c,{...m,type:'create',mode:'solo',map:-1,cap:8,bots:7,minutes:3,destructible:true,private:true,password:'',preMatch:false},now);
      }
      case 'join':
      case 'create':{
        if(c.room)return error('Вы уже в комнате');
        const name=clean(m.name);
        if(!name || !compatible(m.kind))return error('Укажите ник и выберите танк');
        let room;
        if(m.type==='create'){
          if(rooms.size>=100)return error('Все комнаты заняты');
          const choices=mapsForMode(m.mode??Object.keys(MODES)[0],c.catalog);
          if(!choices.length)return error('Нет доступных карт для этого режима');
          if(m.map===-1)m.map=choices[randomInt(choices.length)];
          if(!Number.isInteger(m.map)||!choices.includes(m.map)||!Number.isInteger(m.bots)||
            m.mode!==undefined&&(typeof m.mode!=='string'||!Object.hasOwn(MODES,m.mode))||
            m.password!==undefined&&(typeof m.password!=='string'||m.password.length>32))return error('Проверьте параметры боя');
          let code;
          do code=makeCode(); while(rooms.has(code));
          try{room=new Arena(code,m.map,m.private===true,{...m,catalog:c.catalog,modernTanks:!!c.modernTanks})}
          catch{return error('Проверьте размер комнаты и число ботов')}
          if(c.catalog==='atlas')room.enableAtlasBots();
          room.opt.rewardFactor=admin.factor;
          room.password=m.password||'';
          if(c.staging&&m.preMatch===true){room.preGame=makeStage();room.manualTeams=true}
          rooms.set(code,room);
        }else{
          if(typeof m.code!=='string')return error('Введите код комнаты');
          room=rooms.get(m.code.trim().toUpperCase());
          if(!room||room.catalog!==c.catalog)return error('Комната не найдена в этой версии игры.');
          if(room.opt.kinds.includes(MIRAGE)&&!c.modernTanks)return error('В комнате есть новый танк. Обновите игру, чтобы войти.');
          if(room.password&&room.password!==m.password)return error('Введите верный пароль комнаты');
          if(room.preGame&&!c.staging)return error('Обновите страницу, чтобы войти в лобби');
          const unavailable=roomUnavailable(room,now);
          if(unavailable==='countdown')return error('Бой уже запускается. Попробуйте войти после отсчёта');
          if(unavailable==='vote')return error('Идёт голосование. Дождитесь следующего матча');
          if(unavailable==='started')return error('Битва уже началась. Дождитесь следующего матча');
          if(unavailable==='full')return error('В комнате нет свободных мест');
        }
        const selected=room.opt.kinds.includes(m.kind)?m.kind:room.opt.kinds[0];
        c.player=room.add(name,selected,now,false,m);
        if(!c.player)return error('В комнате нет свободных мест');
        c.room=room;
        if(room.preGame){
          if(!room.preGame.host)room.preGame.host=c.player.id;
          publishStage(room,now);
        }else{
          if(m.type==='create')room.addBots(m.bots,now);
          entered(c);
        }
        break;
      }
    }
  }

  server.on('upgrade',(req,socket,head)=>{
    const atlas=req.url==='/ws/atlas';
    if((req.url!=='/ws'&&!(dual&&atlas))||!WS.isWebSocket(req)||req.headers['sec-websocket-version']!=='13'
      ||!originAllowed(req)||peers.size>=450){socket.destroy();return}
    const ws=new WS(req,socket,head,[],{maxLength:1024});
    const c={ws,socket,catalog:dual?(atlas?'atlas':'legacy'):undefined,room:null,player:null,budget:100,prev:performance.now(),lastList:-Infinity,alive:true};
    peers.add(c);
    ws.on('message',e=>{
      const now=performance.now();
      c.budget=Math.min(100,c.budget+(now-c.prev)*.075)-1;
      c.prev=now;
      if(c.budget<0||typeof e.data!=='string'){socket.destroy();return}
      let m;
      try{m=JSON.parse(e.data)}catch{return}
      if(m&&typeof m==='object'&&!Array.isArray(m))handle(c,m,now);
    });
    const free=()=>{leave(c);peers.delete(c)};
    ws.on('close',free);
    socket.on('close',free);
    ws.on('error',e=>{admin.record(e.message);socket.destroy()});
  });
  const heart=setInterval(()=>{
    for(const c of peers){
      if(!c.alive){c.socket.destroy();continue}
      c.alive=false;
      c.ws.ping('tr',()=>{c.alive=true});
    }
  },15000);

  let previous=performance.now(),sent=0;
  const timer=setInterval(()=>{
    const now=performance.now(),dt=Math.min(.04,(now-previous)/1000);
    previous=now;
    for(const room of rooms.values()){
      if(room.preGame){
        const s=room.preGame;
        if(launchStage(room,now)){
          for(const c of peers)if(c.room===room)entered(c);
        }else{
          if(s.launchAt!==null){
            const seconds=stageSeconds(s.launchAt,now);
            if(seconds!==s.announced){s.announced=seconds;publishStage(room,now)}
          }
          continue;
        }
      }
      if(!room.match.result)room.opt.rewardFactor=admin.factor;
      room.tick(now,dt);
    }
    if(now-sent<45)return;
    sent=now;
    const packets=new Map();
    for(const c of peers)if(c.room&&!c.room.preGame){
      if(!packets.has(c.room))packets.set(c.room,c.room.snapshot(now));
      send(c,forViewer(packets.get(c.room),c.player.id));
    }
  },1000/60);
  function stop(){
    clearInterval(heart);
    clearInterval(timer);
    for(const c of peers)c.socket.destroy();
    return new Promise(resolve=>server.close(resolve));
  }
  return {server,rooms,stop};
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const port=Number(process.env.PORT||8080), host=process.env.HOST||'0.0.0.0';
  const game=createGameServer({dual:process.env.TANKRUSH_ATLAS!=='0'});
  game.server.listen(port,host,()=>console.log('Tank Rush  |  http://localhost:'+game.server.address().port+'  |  '+host));
  for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>game.stop());
}
