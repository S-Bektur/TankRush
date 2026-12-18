import { CELL, COLS, TANKS } from '../shared/rules.mjs';
import { palettes } from './terrain.mjs';

const lifetime=6000, batchMs=125;

// One pair of impressions per link, in world space. The fractional distance
// belongs to the current vehicle view and is reset when that vehicle respawns.
export class Tracks {
  constructor(map){
    this.batches=[];
    this.colors=palettes[map.theme]??{ink:map.palette[2]};
    this.ground=new Path2D();
    const COLS=map.cols;
    for(const i of map.open)this.ground.rect(i%COLS*CELL,Math.floor(i/COLS)*CELL,CELL,CELL);
  }
  move(q,x,y,now){
    const dx=q.x-x,dy=q.y-y,len=Math.hypot(dx,dy);
    if(!len)return;
    const scale=TANKS[q.kind].radius/25;
    const pitch=6.62*scale;
    if(len>60){q.tread=0;return}
    let step=pitch-q.tread*scale;
    q.tread=(q.tread+len/scale)%6.62;
    if(step>len)return;
    let b=this.batches.at(-1);
    if(!b||b.trail!==q.target?.trail||now-b.time>=batchMs){
      b={trail:q.target?.trail,time:now,soil:new Path2D(),links:new Path2D()};
      this.batches.push(b);
    }
    const ux=dx/len,uy=dy/len;
    for(;step<=len;step+=pitch){
      const cx=x+ux*step,cy=y+uy*step;
      // Match the two 12-unit belts at +/-20 on the hull sprite.
      for(const offset of [-20,20]){
        const px=cx-uy*offset*scale,py=cy+ux*offset*scale;
        const vx=ux*scale,vy=uy*scale;
        const stamp=(path,half,width)=>{
          path.moveTo(px-vx*half+vy*width,py-vy*half-vx*width);
          path.lineTo(px+vx*half+vy*width,py+vy*half-vx*width);
          path.lineTo(px+vx*half-vy*width,py+vy*half+vx*width);
          path.lineTo(px-vx*half-vy*width,py-vy*half+vx*width);
          path.closePath();
        };
        stamp(b.soil,3.32,6);
        stamp(b.links,1.95,5.5);
      }
    }
  }
  draw(c,now){
    while(this.batches.length&&now-this.batches[0].time>=lifetime)this.batches.shift();
    if(!this.batches.length)return;
    c.save();
    c.clip(this.ground);
    c.fillStyle=this.colors.ink;
    for(const b of this.batches){
      c.fillStyle=b.trail?'#2fffe7':this.colors.ink;
      const age=(now-b.time)/lifetime;
      const fade=1-age*age*(3-2*age);
      c.globalAlpha=.13*fade;
      c.fill(b.soil);
      c.globalAlpha=.34*fade;
      c.fill(b.links);
    }
    c.restore();
  }
}
