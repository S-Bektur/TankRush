import { W,H,CELL,COLS,ROWS } from '../shared/rules.mjs';

export const palettes={
  sand:{base:'#f1bc67',low:'#df964b',high:'#ffe094',ink:'#8c442a',side:'#bd5a2f',top:'#e88242',rim:'#ffb953',dark:'#ba6232',leaf:'#809442',shadow:'#80341c69'},
  grass:{base:'#82c74c',low:'#59ae44',high:'#b4e664',ink:'#23513e',side:'#216546',top:'#389845',rim:'#85d23e',dark:'#398045',leaf:'#308539',shadow:'#184a4175'},
  ice:{base:'#c0e3f4',low:'#91c9ef',high:'#ecfaff',ink:'#416ca3',side:'#519bd7',top:'#96dafc',rim:'#f5ffff',dark:'#679dc9',leaf:'#41a2bd',shadow:'#3564b052'}
};
export function rect(c,x,y,w,h,r,fill,stroke='',line=2){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke()}
}
export function shape(c,points,fill,stroke='',width=2){
  c.beginPath();c.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.closePath();c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
export function line(c,x,y,u,v,w,color){
  c.lineWidth=w;c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
export function oval(c,x,y,rx,ry,color,outline='',width=2){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();
  if(outline){c.strokeStyle=outline;c.lineWidth=width;c.stroke()}
}
const cache=new Map();
export function makeGround(map){
  if(cache.has(map.theme))return cache.get(map.theme);
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d',{alpha:false});
  c.lineCap=c.lineJoin='round';
  const ice=map.theme==='ice',forest=map.theme==='grass';
  const pal=palettes[map.theme];
  let seed=92082+(ice?635:forest?738:0);
  const ran=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const ri=n=>Math.floor(ran()*n);
  const cell=(x,y)=>x<0||y<0||x>=COLS||y>=ROWS?-1:map.cells[x+y*COLS];
  // Broad patches of terrain, worn paths, track marks, pebbles and plants.
  c.fillStyle=pal.base;c.fillRect(0,0,W,H);
  for(let i=0;i<750;i++){
    const x=ri(W),y=ri(H),size=ri(115)+15;
    c.globalAlpha=.08+ran()*.16;
    const points=[];
    for(let a=0;a<6.28;a+=.57){
      const r=(.72+ran()*.28)*size;
      points.push(x+Math.cos(a)*r,y+Math.sin(a)*r*.61);
    }
    shape(c,points,ran()>.45?pal.low:pal.high);
  }
  for(let j=0;j<5;j++){
    c.save();
    c.translate(ri(W),ri(H));c.rotate(ran()*Math.PI);
    const r=ri(380)+750,a=ran()+3;
    for(const h of [-19,19]){
      c.beginPath();c.arc(0,r,r+h,a,a+1.6);
      c.lineWidth=15;c.lineCap='butt';c.strokeStyle=pal.dark;c.setLineDash([5,4]);c.globalAlpha=.13;c.stroke();
    }
    c.restore();
  }
  c.globalAlpha=1;
  for(let i=0;i<5900;i++){
    const x=ri(W),y=ri(H),s=ri(4)+1;
    oval(c,x,y,s*1.6,s*.7,i%2?pal.high+'78':pal.dark+'38');
  }
  function plant(x,y,large){
    c.save();c.translate(x,y);
    const size=large?1.13:.52+ran()*.52;c.scale(size,size);
    const leaf=forest?'#48983a':ice?'#8bbce6':'#a1af32';
    oval(c,1,2,14,5,pal.shadow);
    for(let j=-2;j<=2;j++){
      const l=ri(14)+8;
      shape(c,[-3,1,j*7,-l+Math.abs(j)*3,5,1],leaf);
      shape(c,[0,0,j*7,-l+Math.abs(j)*3,1+j*3,-5],ice?'#f1ffff':'#c3df52');
    }
    if(forest&&large){
      for(let k=0;k<3;k++)oval(c,ri(18)-9,-ri(11)-4,3,3,k?'#fff9c2':'#fff');
    }
    c.restore();
  }
  for(let i=0;i<280;i++){
    const x=ri(W),y=ri(H);
    if(cell(x/CELL|0,y/CELL|0))continue;
    if(i%3===0||forest&&i%2)plant(x,y,i%6===0);
    else{
      for(let n=0;n<3;n++){
        const xx=x+ri(28),yy=y+ri(20),s=ri(5)+2;
        oval(c,xx+1,yy+2,s+1,s*.71,pal.dark+'63');
        oval(c,xx,yy,s,s*.76,ice?'#90bbdc':forest?'#94a773':'#cb8546');
        oval(c,xx-1,yy-1,s*.75,s*.43,pal.high);
      }
    }
  }
  // A striped curb is also the hard boundary of the arena.
  c.lineJoin='round';
  c.setLineDash([]);c.strokeStyle=pal.ink;c.lineWidth=16;c.strokeRect(0,0,W,H);
  c.lineWidth=10;c.setLineDash([28,22]);c.strokeStyle=pal.rim;c.strokeRect(0,0,W,H);c.setLineDash([]);
  function water(x,y){
    c.fillStyle='#2cbfdf';c.fillRect(0,0,CELL,CELL);
    for(let j=0;j<7;j++){
      const xx=ri(55)+5,yy=ri(64)+8;
      line(c,xx,yy,xx+ri(14)+2,yy,2.4,j%2?'#60e3ea':'#27abdb');
    }
    for(let k=0;k<4;k++){
      const dir=[[0,-1],[1,0],[0,1],[-1,0]][k];
      if(cell(x+dir[0],y+dir[1])!==3){
        c.fillStyle='#ccf78c';c.fillRect(0,0,CELL,3);
        c.fillStyle='#997443';c.fillRect(0,3,CELL,6);
        c.fillStyle='#167a9f';c.fillRect(0,9,CELL,4);
        for(let a=0;a<CELL;a+=15)oval(c,a+6,13,6,1.5,'#8af3ef');
      }
      c.translate(CELL,0);c.rotate(Math.PI/2);
    }
    if(ran()>.6){
      oval(c,34,35,12,10,'#198b9f');oval(c,34,32,12,10,'#83cf44');oval(c,46,44,6,5,'#b2e66a');
      oval(c,31,29,4,3,'#ffebbd');
    }
  }
  function rock(){
    const l=7+ri(10),r=ri(9)+8,b=ri(10)+8;
    const top=[3,l, l,2, 79-r,2, 77,r, 77,63-b, 77-b,63, 14,63, 3,54];
    const full=[3,l,l,2,79-r,2,77,r,77,74-b,77-b,76,14,76,3,67];
    shape(c,full,pal.side,pal.ink,3.4);
    shape(c,[4,l,17,19,14,74,4,66],pal.ink+'90');
    shape(c,[77,32,77,74-b,77-b,76,77-b,59],pal.ink+'70');
    shape(c,top,pal.top,pal.ink,1.35);
    shape(c,[4,l,l,3,78-r,3,73,9,l+3,10,10,l+4,4,52],pal.rim);
    shape(c,[13,61,58,53,69,45,76,23,76,63-b,77-b,62],pal.side+'ab');
    const x=ri(22)+21,y=ri(13)+26;
    shape(c,[x-12,y-7,x+8,y-12,x+17,y-2,x+10,y+4,x-8,y+3],pal.rim+'72');
    for(let i=0;i<5;i++){
      const xx=ri(49)+12,yy=ri(32)+18;
      line(c,xx,yy,xx+ri(6)+2,yy,ri(3)+1.5,pal.side+'85');
    }
    if(ran()>.51){
      shape(c,[22,63,25,52,20,49,32,41,25,49,31,51,27,63],pal.ink+'b0');
    }
    if(ice)shape(c,[3,l,l,2,79-r,2,77,r,71,26,56,18,37,22,18,20,5,34],pal.rim);
  }
  function tree(){
    oval(c,40,53,30,25,'#4e502c',pal.ink,3);
    oval(c,40,44,39,34,'#1e7043',pal.ink,3);
    const clusters=[[21,48,19],[54,51,21],[60,26,18],[18,24,17],[39,20,21],[35,35,21]];
    for(const [x,y,r] of clusters){
      oval(c,x,y+2,r+1,r,'#27753b');
      oval(c,x,y-2,r,r*.89,ran()>.57?'#459c32':'#48a937');
      oval(c,x-3,y-7,r*.77,r*.56,'#79c535');
      oval(c,x-7,y-11,r*.43,r*.23,'#aada42');
      if(ran()>.6)oval(c,x+2,y+5,3.5,3,'#d9ef50');
    }
  }
  function crate(){
    const edge=ice?'#2b446a':'#743717',hi=ice?'#d3eeff':'#ffd072',
      wood=ice?'#7291b7':'#d78532',inside=ice?'#46618b':'#9e5225';
    rect(c,3,4,74,72,6,inside,edge,3);
    rect(c,4,2,72,65,5,wood,edge,3);
    rect(c,12,11,56,48,1,inside,edge,2);
    for(let y=21;y<58;y+=12)line(c,14,y,66,y,2,edge+'a5');
    for(let i=0;i<2;i++){
      c.save();c.translate(40,35);c.rotate(i?.7:-.7);
      rect(c,-35,-6,70,12,2,wood,edge,2);
      line(c,-30,-4,30,-4,2,hi);c.restore();
    }
    line(c,7,5,72,5,3,hi);line(c,7,6,7,61,2,hi);
    for(let x of [9,71])for(let y of [8,60])oval(c,x,y,2.1,2.1,edge);
    if(ice){
      rect(c,6,53,68,9,2,'#202a40');
      for(let x=8;x<64;x+=12)shape(c,[x,61,x+4,54,x+10,54,x+6,61],'#ffc13d');
    }
  }
  for(const pass of [0,1,2]){
    map.cells.forEach((value,i)=>{
      if(!value)return;
      const x=i%COLS,y=Math.floor(i/COLS);
      c.save();c.translate(x*CELL,y*CELL);
      if(pass===0&&value===3)water(x,y);
      if(pass===1&&value!==3)rect(c,4,8,80,80,12,pal.shadow);
      if(pass===2&&value!==3){
        if(value===1){if(forest)tree();else rock()}
        if(value===2)crate();
        if(!cell(x,y+1)&&ran()>.53)plant(9+ri(55),78,true);
      }
      c.restore();
    });
  }
  cache.set(map.theme,canvas);
  return canvas;
}
