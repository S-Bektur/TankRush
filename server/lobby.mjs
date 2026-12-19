import {randomInt} from 'node:crypto';
import {MIRAGE} from '../shared/rules.mjs';

export function roomUnavailable(room,now){
  if(room.preGame?.launchAt!=null)return 'countdown';
  if(room.match.result)return 'vote';
  if(room.humans>=room.opt.cap)return 'full';
  if(room.opt.mode==='royale'&&room.match.start!==null&&now>=room.match.start)return 'started';
  return '';
}

export function quickRoom(rooms,{catalog,kind,now,modernTanks=false},pick=randomInt){
  let best=0;
  const tied=[];
  for(const r of rooms){
    if(r.catalog!==catalog||!modernTanks&&r.opt.kinds.includes(MIRAGE)||r.preGame||r.private||r.password||roomUnavailable(r,now)||r.humans<1||
      !r.opt.kinds.includes(kind)||r.opt.mode==='survival'||(r.opt.mode==='elimination'&&r.match.leg>0))continue;
    if(r.humans<best)continue;
    if(r.humans>best){best=r.humans;tied.length=0}
    tied.push(r);
  }
  return tied.length?tied[pick(tied.length)]:null;
}

export function openRooms(rooms,catalog,now,{staging=false,modernTanks=false}={}){
  return [...rooms].filter(r=>r.catalog===catalog&&(modernTanks||!r.opt.kinds.includes(MIRAGE))&&(!r.preGame||staging)&&!r.private&&r.humans>0)
    .reverse()
    .sort((a,b)=>Number(!!roomUnavailable(a,now))-Number(!!roomUnavailable(b,now))||b.humans-a.humans)
    .slice(0,80).map(r=>{
      const host=r.players.find(p=>!p.bot);
      return {code:r.code,classes:r.opt.classes,map:r.mapId,mode:r.opt.mode,cap:r.opt.cap,locked:!!r.password,
        count:r.humans,bots:r.players.length-r.humans,host:(r.preGame?r.players.find(p=>p.id===r.preGame.host):host)?.name||'',staging:!!r.preGame,unavailable:roomUnavailable(r,now)};
    });
}
