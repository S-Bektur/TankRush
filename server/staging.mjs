import {teams} from '../shared/modes.mjs';

export const PREMATCH_SECONDS=3;
export const makeStage=()=>({host:0,launchAt:null,announced:0});
export const stageSeconds=(launchAt,now)=>launchAt===null?0:Math.max(1,Math.min(PREMATCH_SECONDS,Math.ceil((launchAt-now)/1000)));
const pendingBots=room=>Math.min(room.opt.bots,Math.max(0,room.opt.cap-room.humans));
const teamCount=(room,team)=>room.players.filter(p=>!p.bot&&p.team===team).length;

export function startBlock(room){
  const {mode}=room.opt,bots=pendingBots(room);
  if(teams(mode)){
    const empty=Number(!teamCount(room,1))+Number(!teamCount(room,2));
    if(empty>bots)return 'Для старта нужен игрок или бот в каждой команде';
  }
  if((mode==='duel'||mode==='royale')&&room.humans+bots<2)return 'Нужно хотя бы два участника';
  return '';
}

export function stagePacket(room,player,now){
  const s=room.preGame;
  return {
    type:'preMatch',code:room.code,map:room.mapId,mode:room.opt.mode,cap:room.opt.cap,
    bots:pendingBots(room),private:room.private,teamBased:teams(room.opt.mode),host:s.host,
    you:player.id,people:room.players.filter(p=>!p.bot).map(({id,name,team})=>({id,name,team})),
    seconds:stageSeconds(s.launchAt,now),
    startBlock:startBlock(room)
  };
}

export function chooseTeam(room,player,team){
  if(!room?.preGame||!player)return 'Вы не в лобби';
  if(room.preGame.launchAt!==null)return 'Матч уже запускается';
  if(!teams(room.opt.mode)||![1,2].includes(team))return 'Выберите доступную команду';
  if(player.team===team)return '';
  if(teamCount(room,team)>=room.opt.cap/2)return 'В этой команде нет свободных мест';
  player.team=team;
  return '';
}

export function armStage(room,player,now){
  const s=room?.preGame;
  if(!s||!player||s.host!==player.id)return 'Матч может запустить только создатель комнаты';
  if(s.launchAt!==null)return '';
  const blocked=startBlock(room);
  if(blocked)return blocked;
  s.launchAt=now+PREMATCH_SECONDS*1000;
  s.announced=PREMATCH_SECONDS;
  return '';
}
export function leaveStage(room){
  const s=room.preGame;
  if(s.launchAt!==null){s.launchAt=null;s.announced=0}
  if(!room.players.some(p=>p.id===s.host&&!p.bot))s.host=room.players.find(p=>!p.bot)?.id??0;
}

export function launchStage(room,now){
  if(!room.preGame||room.preGame.launchAt===null||now<room.preGame.launchAt)return false;
  room.preGame=null;
  if(teams(room.opt.mode))for(const p of room.players)if(!p.bot)p.preferredTeam=p.team;
  room.addBots(pendingBots(room),now);
  if(room.opt.mode==='survival')return true; // Normal first tick spawns the opening wave.
  room.match.start=now;
  room.match.end=room.opt.minutes?now+room.opt.minutes*60000:0;
  // Elimination's first leg calls regroup itself. Other modes start at fresh spawn points.
  if(room.opt.mode!=='elimination')room.match.regroup(now);
  return true;
}
