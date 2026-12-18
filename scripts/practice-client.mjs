// Only included in the downloadable practice build. The same rules, renderer,
// bot controller and respawn logic run locally without opening a network socket.
import { initialSettings } from '../shared/rules.mjs';
import { Arena, forViewer } from '../server/arena.mjs';
import { $ } from '../client/ui.mjs';

export class Practice {
  constructor(){
    this.readyState=1;
    queueMicrotask(()=>{
      this.onopen();
      $('connection').className='on';
      $('connection').lastElementChild.textContent='Тренировка';
      $('connection').title='Локальная игра с ботами';
    });
  }
  deliver(message){this.onmessage({data:JSON.stringify(message)})}
  send(packet){
    const m=JSON.parse(packet);
    if(m.type==='settings')return this.deliver({type:'settings',schema:1,config:initialSettings});
    const now=performance.now();
    if(m.type==='create'){
      if(!m.bots&&['duel','royale','elimination','team','flag','siege'].includes(m.mode)){
        queueMicrotask(()=>this.deliver({type:'error',message:'Для этого режима в тренировке добавьте хотя бы одного бота.'}));return;
      }
      let room;
      try{room=this.room=new Arena('Тренировка',m.map,false,m)}
      catch(e){queueMicrotask(()=>this.deliver({type:'error',message:e.message}));return;}
      room.previewOnly=room.map.theme==='dam'&&!globalThis.TANKRUSH_ATLAS;
      if(m.smartDam===true&&room.previewOnly)room.enableDamBots();
      if(!room.previewOnly)room.enableAtlasBots();
      const selected=room.opt.kinds.includes(m.kind)?m.kind:room.opt.kinds[0];
      this.player=room.add(m.name,selected,now,false,m);
      room.addBots(m.bots,now);
      this.deliver({type:'joined',kinds:room.opt.kinds,selected,mode:room.opt.mode,map:m.map,code:room.code,id:this.player.id});
      let last=now;
      this.timer=setInterval(()=>{
        const current=performance.now();
        room.tick(current,Math.min((current-last)/1000,.04));
        last=current;
        this.deliver(forViewer(room.snapshot(current),this.player.id));
      },1000/60);
      return;
    }
    if(!this.room)return;
    if(m.type==='vote'||m.type==='upgrade')this.room.match.action(this.player,m,now);
    if(m.type==='input')this.room.control(this.player,m,now);
    if(m.type==='select')this.room.select(this.player,m.kind,now);
    if(m.type==='leave'){
      clearInterval(this.timer);
      this.player=this.room=null;
    }
  }
}
