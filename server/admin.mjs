import {timingSafeEqual,randomUUID,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {initialSettings} from '../shared/rules.mjs';
import {applySettings} from '../shared/modes.mjs';

const hash=s=>createHash('sha256').update(s).digest();
export function controlRoom(rooms,peers,send,startConfig=initialSettings,clientConfig=(config)=>config){
  const key=process.env.ADMIN_TOKEN||'';
  const blocked=new Set(),log=[];
  let config=startConfig,revision=0,event={name:'',factor:1,until:0};
  function record(message){
    log.unshift(new Date().toISOString()+' '+String(message).slice(0,240));
    log.length=Math.min(60,log.length);
  }
  const snapshot=c=>({type:'settings',schema:1,config:clientConfig(config,c)});
  function command(m){
    switch(m.action){
      case 'state':break;
      case 'balance':
        if(m.revision!==revision)throw Error('Данные изменились. Обновите страницу.');
        if(rooms.size)throw Error('Дождитесь закрытия всех комнат.');
        applySettings(m.config);
        config=m.config;revision++;
        for(const c of peers)if(c.sentSettings)send(c,snapshot(c));
        break;
      case 'notice':{
        const message=String(m.message||'').trim().slice(0,180);
        if(!message)throw Error('Введите текст');
        for(const c of peers)send(c,{type:'notice',message});
        break;
      }
      case 'event':
        if(![1,2,3].includes(m.factor)||![0,15,60,1440].includes(m.minutes))throw Error('Проверьте событие');
        event={name:String(m.name||'Событие').slice(0,50),factor:m.factor,until:Date.now()+m.minutes*60000};
        for(const c of peers)send(c,{type:'notice',message:m.minutes?event.name+' · монеты ×'+event.factor:'Событие завершено'});
        break;
      case 'ban':{
        const c=[...peers].find(p=>p.session===m.session);
        if(!c)throw Error('Игрок уже вышел');
        if(c.device)blocked.add(c.device);
        c.socket.destroy();break;
      }
      case 'unban':blocked.delete(m.device);break;
      default:throw Error('Неизвестное действие');
    }
    return {revision,config,event,blocked:[...blocked],log,online:peers.size,
      rooms:[...rooms.values()].map(r=>({code:r.code,mode:r.opt.mode,map:r.map.name,players:
        [...peers].filter(c=>c.room===r).map(c=>({session:c.session,name:c.player.name}))}))};
  }
  async function handle(req,res,path){
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; style-src 'unsafe-inline'; base-uri 'none'");
    const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))};
    if(key.length<32)return reply(404,{error:'Панель выключена'});
    if(req.method==='GET'&&['/admin','/admin.js'].includes(path)){
      const js=path.endsWith('.js');
      res.writeHead(200,{'Content-Type':(js?'text/javascript':'text/html')+'; charset=utf-8'});
      return res.end(readFileSync(new URL(js?'./admin.js':'./admin.html',import.meta.url)));
    }
    if(req.method!=='POST'||path!=='/admin/api')return reply(404,{});
    if(!timingSafeEqual(hash(req.headers.authorization||''),hash('Bearer '+key)))return reply(401,{error:'Ключ не принят'});
    try{
      let data='';
      req.setEncoding('utf8');
      for await(const chunk of req){
        data+=chunk;if(data.length>100000)return reply(413,{error:'Слишком большой запрос'});
      }
      reply(200,command(JSON.parse(data)));
    }catch(e){record(e.message);reply(400,{error:e.message})}
  }
  return {handle,record,snapshot,identify(c,id){
    c.session??=randomUUID();
    if(!c.device&&typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id))c.device=hash(id).toString('hex');
    return !blocked.has(c.device);
  },get factor(){return Date.now()<event.until?event.factor:1}};
}
