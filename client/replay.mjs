// Keep only the last three seconds of the local player's visible canvas.
// Reuse downsampled canvases to bound memory even on high-DPI screens.
const duration=3000,step=1000/15,capacity=46;
export class Replay{
  constructor(root,source){
    this.root=root;this.source=source;
    this.screen=root.querySelector('canvas');
    this.progress=root.querySelector('i');
    this.pool=[];this.queue=[];this.stop();
  }
  stop(){
    this.playing=false;this.root.hidden=true;
    this.pool.push(...this.queue.splice(0));
    this.last=-Infinity;this.shown=null;
  }
  record(now){
    if(this.playing||now-this.last<step)return;
    const src=this.source;
    if(!src.width||!src.height)return;
    while(this.queue.length&&(this.queue[0].time<now-duration||this.queue.length>=capacity))
      this.pool.push(this.queue.shift());
    const f=this.pool.pop()||{canvas:document.createElement('canvas')};
    const scale=Math.min(1,Math.sqrt(180000/(src.width*src.height)));
    const w=Math.max(1,Math.round(src.width*scale)),h=Math.max(1,Math.round(src.height*scale));
    if(f.canvas.width!==w||f.canvas.height!==h){f.canvas.width=w;f.canvas.height=h}
    f.canvas.getContext('2d',{alpha:false}).drawImage(src,0,0,w,h);
    f.time=this.last=now;this.queue.push(f);
  }
  start(now,killer,canChange){
    if(this.queue.length<2||now-this.last>350){this.stop();return}
    this.playing=true;this.startTime=now;
    this.begin=Math.max(this.queue[0].time,now-duration);
    this.root.querySelector('span').textContent=killer?'Вас уничтожил '+killer:'Последние секунды боя';
    this.root.querySelector('button').textContent=canChange?'Пропустить и выбрать танк':'Пропустить';
    this.root.hidden=false;this.draw(now);
  }
  draw(now){
    if(!this.playing)return;
    const time=this.begin+now-this.startTime;
    if(time>=this.startTime){this.stop();return}
    const frame=this.queue.findLast(f=>f.time<=time)||this.queue[0];
    if(frame===this.shown)return;
    this.shown=frame;
    this.screen.width=frame.canvas.width;this.screen.height=frame.canvas.height;
    this.screen.getContext('2d',{alpha:false}).drawImage(frame.canvas,0,0);
    this.progress.style.transform='scaleX('+Math.max(0,(time-this.begin)/(this.startTime-this.begin))+')';
  }
}
