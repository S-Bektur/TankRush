import { W,H,CELL,COLS,ROWS } from '../shared/rules.mjs';

export const palettes={
  sand:{base:'#f1bc67',low:'#df964b',high:'#ffe094',ink:'#8c442a',side:'#bd5a2f',top:'#e88242',rim:'#ffb953',dark:'#ba6232',leaf:'#809442',shadow:'#80341c69'},
  grass:{base:'#82c74c',low:'#59ae44',high:'#b4e664',ink:'#23513e',side:'#216546',top:'#389845',rim:'#85d23e',dark:'#398045',leaf:'#308539',shadow:'#184a4175'},
  ice:{base:'#c0e3f4',low:'#91c9ef',high:'#ecfaff',ink:'#416ca3',side:'#519bd7',top:'#96dafc',rim:'#f5ffff',dark:'#679dc9',leaf:'#41a2bd',shadow:'#3564b052'}
};
import {terrain} from '../shared/modes.mjs';
for(const [name,colors] of Object.entries({
 lava:'563540 392436 976051 241726 462331 754354 c57551 412430',
 city:'77838b 515e6e b4b8b1 2a3646 475463 9eabae ced0c9 4e5961',
 isles:'efce79 e5a455 fff8a1 514124 09684d 22aa63 75ef65 957346',
 factory:'68778a 485669 a4b4bd 172439 8a3827 da5630 ffc44f 324154',
 neon:'222844 171931 3d4272 090e2a 161737 343466 38e5ff 0e1631',
 egypt:'ecb758 cf893e fff4ab 88501e a5632d d89841 fce58b b77c3d',
 kyrgyz:'83be59 57934f c2df70 354846 546467 869590 c0d1c0 497841',
 dam:'688c77 3e645f 9ab397 203733 495c60 83928c d9dbb9 385955'
})){
 const p=palettes[name]={...palettes.sand,shadow:'#17203666'};
 colors.split(' ').forEach((v,i)=>p[['base','low','high','ink','side','top','rim','dark'][i]]='#'+v);
}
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
export function makeGround(map,scale=1){
  const {w:W,h:H,cols:COLS,rows:ROWS}=map;
  scale=Math.min(scale,Math.sqrt(6500000/(W*H)));
  const key=scale+':'+map.name+':'+W+':'+H+':'+map.cells.join('');
  if(cache.has(key))return cache.get(key);
  const canvas=document.createElement('canvas');
  canvas.width=W*scale;canvas.height=H*scale;
  const c=canvas.getContext('2d',{alpha:false});
  c.scale(canvas.width/W,canvas.height/H);
  c.lineCap=c.lineJoin='round';
  const ice=map.theme==='ice',forest=map.theme==='grass';
  if(map.points){
    atlasGround(c,map);
    cache.set(key,canvas);
    while(cache.size>38||[...cache.values()].reduce((n,v)=>n+v.width*v.height,0)>16000000)cache.delete(cache.keys().next().value);
    return canvas;
  }
  const pal=palettes[map.theme];
  let seed=92082+(ice?635:forest?738:0);
  const ran=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const ri=n=>Math.floor(ran()*n);
  function ramp(x,y,w,h,...colors){
    const g=c.createLinearGradient(x,y,x+w,y+h);
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
    return g;
  }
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
      c.lineWidth=15;c.lineCap='butt';c.strokeStyle=pal.dark;c.setLineDash([5,4]);c.globalAlpha=.21;c.stroke();
    }
    c.restore();
  }
  c.globalAlpha=1;
  for(let i=0;i<1900;i++){
    const x=ri(W),y=ri(H),s=ri(4)+1;
    oval(c,x,y,s*1.6,s*.7,i%2?pal.high+'78':pal.dark+'38');
  }
  const theme=map.theme,urban=['city','neon','factory'].includes(theme);
  function plant(x,y,large){
    c.save();c.translate(x,y);
    const size=large?1.13:.52+ran()*.52;c.scale(size,size);
    const leaf=ice?'#8bbce6':theme==='lava'?'#bb4032':forest||theme==='kyrgyz'?'#48983a':'#91af26';
    const tip=ice?'#ffffff':theme==='lava'?'#ffb530':'#e2ff68';
    oval(c,1,2,14,5,pal.shadow);
    if(large&&theme==='sand'&&ran()<.28){
      for(const [u,h] of [[-7,13],[7,17],[0,26]]){
        rect(c,u-4,-h,9,h,4,ramp(u-4,0,9,0,'#e2ee33','#80b51d','#34752f'),'#635227',1);
        for(let n=3;n<h;n+=5)line(c,u-1,-n,u,-n-1,1,'#fff891');
      }
      oval(c,0,-26,3.5,2.6,'#fc566a');oval(c,-1,-27,1.6,1.2,'#fff7a1');
      c.restore();return;
    }
    for(let j=-2;j<=2;j++){
      const l=ri(14)+8;
      shape(c,[-3,1,j*7,-l+Math.abs(j)*3,5,1],ramp(0,0,0,-l,'#475326',leaf,tip));
      shape(c,[0,0,j*7,-l+Math.abs(j)*3,1+j*3,-5],tip+'a8');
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
  if(urban){
    c.fillStyle=pal.base;c.fillRect(0,0,W,H);
    for(let i=0;i<W;i+=80)line(c,i,0,i,H,1,pal.dark+'66');
    for(let j=0;j<H;j+=80)line(c,0,j,W,j,1,pal.dark+'66');
    for(const y of [280,600,920]){
      rect(c,0,y-45,W,90,0,pal.low);
      c.setLineDash([24,22]);line(c,0,y,W,y,3,theme==='neon'?'#fe54e9':'#ffe89b');c.setLineDash([]);
      for(const s of [-42,42])line(c,0,y+s,W,y+s,3,pal.rim+'ab');
    }
    for(const x of [440,920,1400]){
      rect(c,x-45,0,90,H,0,pal.low);
      c.setLineDash([22,23]);line(c,x,0,x,H,3,pal.rim);c.setLineDash([]);
      for(const y of [280,600,920])for(let j=-3;j<=3;j++)rect(c,x+j*11,y+51,6,24,1,pal.high);
    }
  }
  // Draw broad highlights and microtexture once, underneath all solid objects.
  const dune=['sand','egypt','isles'].includes(theme);
  if(dune){
    for(let i=0;i<400;i++){
      c.save();c.translate(ri(W),ri(H));c.rotate(-.26+ran()*.26);
      const w=40+ri(146),h=ri(26)+6;
      c.beginPath();c.moveTo(-w,0);c.bezierCurveTo(-w*.39,4,-w*.22,-h,w,-h*.55);
      c.quadraticCurveTo(w*.16,-h*.7,-w,0);
      c.fillStyle=ramp(0,-h,0,h,pal.high+'02',pal.high+'aa',pal.high+'00');c.fill();
      c.translate(0,2);c.fillStyle=pal.dark+'19';c.fill();c.restore();
    }
  }
  if(urban){
    // Road wear, recessed utility covers and riveted industrial flooring.
    for(let y=0;y<H;y+=80)for(let x=0;x<W;x+=80){
      if(cell(x/80,y/80))continue;
      const road=[400,880,1360].includes(x)||[240,560,880].includes(y);
      if(!road){
        rect(c,x+2,y+2,76,76,3,ramp(x,y,55,72,pal.high+'5c',pal.base+'00',pal.ink+'44'));
        line(c,x+4,y+2,x+76,y+2,1,pal.high+'99');
        if(theme==='factory'){
          for(const i of [7,73])for(const j of [7,73])oval(c,x+i,y+j,1.9,1.9,pal.high,pal.ink,1);
          for(let a=14;a<=66;a+=10)for(let b=14;b<=66;b+=10)
            line(c,x+a,y+b,x+a+3,y+b+((a+b)%20?3:-3),1.6,pal.dark+'88');
        }else if(theme==='neon'){
          const glow=ran()>.5?'#f551ab':'#48e2ff';
          line(c,x+7,y+6,x+25,y+6,2,glow+'83');
          line(c,x+6,y+6,x+6,y+22,2,glow+'83');
          shape(c,[x+7,y+8,x+28,y+8,x+70,y+72,x+8,y+34],ramp(x,y,35,47,glow+'32',glow+'00'));
        }
      }else if(ran()<.34){
        const u=x+20+ri(41),v=y+ri(31)+25;
        for(let j=0;j<5;j++)oval(c,u+ri(26)-12,v+ri(12)-6,ri(13)+2,ri(9)+1,pal.ink+'30');
        line(c,u-9,v,u+7,v,1,pal.high+'77');
      }
    }
    for(let i=0;i<52;i++){
      const x=ri(COLS)*80+40,y=ri(ROWS)*80+40;
      if(cell(x/80|0,y/80|0))continue;
      rect(c,x-13,y-8,26,16,3,pal.dark,pal.high,1);
      for(let a=-10;a<12;a+=4)line(c,x+a,y-5,x+a,y+5,2,pal.ink);
    }
  }
  if(ice||theme==='lava'||urban){
    for(let i=0;i<120;i++){
      let x=ri(W),y=ri(H);
      for(let j=0;j<5;j++){
        const u=x+ri(24)-7,v=y+ri(16)-5;
        line(c,x,y,u,v,1.7,pal.dark+'65');
        line(c,x,y+1,u,v+1,.85,theme==='lava'?'#ff873aaf':pal.high+'aa');
        x=u;y=v;
      }
    }
  }
  if(forest||theme==='kyrgyz'){
    for(let i=0;i<820;i++){
      const x=ri(W),y=ri(H);
      for(let a=0;a<4;a++)line(c,x+3*a,y,x+3*a+ri(6)-2,y-ri(7)-2,1.5,a%2?pal.high:pal.low);
      if(i%8===0)oval(c,x+3,y-5,2.2,2.2,i%3?'#fff8c9':'#ff9e65');
    }
  }
  const grain=document.createElement('canvas');
  grain.width=grain.height=192;
  const gc=grain.getContext('2d'),pixels=gc.createImageData(192,192);
  for(let i=0;i<pixels.data.length;i+=4){
    const v=ri(2)?255:0;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;
    pixels.data[i+3]=ri(dune?19:15);
  }
  gc.putImageData(pixels,0,0);
  c.fillStyle=c.createPattern(grain,'repeat');c.fillRect(0,0,W,H);
  for(const p of terrain(map).lava){
    rect(c,p.x-40,p.y-40,80,80,9,ramp(p.x,p.y-40,0,80,'#ffcd34','#ef360a','#ff6f0a','#ffe44b'),'#ffbc33',3);
    for(let i=0;i<22;i++){
      const u=p.x+ri(60)-30,v=p.y+ri(60)-30,r=ri(6)+2;
      if(i%3===0){
        shape(c,[u-r,v,u-r/2,v-r,u+r,v-r*.6,u+r*.7,v+r,u-r*.3,v+r],pal.side,'#ff970d',2);
        line(c,u-r*.5,v-r,u+r,v-r*.6,1.5,'#ffcf5e');
      }else{
        oval(c,u,v,r,r*.7,'#ff8704','#ffcb23',1.4);
        oval(c,u-r*.25,v-r*.34,r*.55,r*.2,'#fffca2');
      }
    }
  }
  // A striped curb is also the hard boundary of the arena.
  c.lineJoin='round';
  c.setLineDash([]);c.strokeStyle=pal.ink;c.lineWidth=16;c.strokeRect(0,0,W,H);
  c.lineWidth=10;c.setLineDash([28,22]);c.strokeStyle=pal.rim;c.strokeRect(0,0,W,H);c.setLineDash([]);
  function water(x,y){
    c.fillStyle=ramp(0,0,80,80,'#26d9d0','#14a5cd','#187ebe','#26d9d0');c.fillRect(0,0,CELL,CELL);
    for(let j=0;j<7;j++){
      const xx=ri(55)+5,yy=ri(64)+8;
      line(c,xx,yy,xx+ri(14)+2,yy,2.4,j%2?'#60e3ea':'#27abdb');
    }
    for(let j=0;j<9;j++){
      const u=ri(54),v=ri(70)+4;
      line(c,u,v,u+12,v-3,1.2,'#dbffff7a');line(c,u+12,v-3,u+17,v,1,'#dbffff7a');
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
    shape(c,full,ramp(0,50,0,25,pal.ink,pal.side,pal.ink),pal.ink,3.4);
    for(let i=0;i<4;i++)line(c,15,65+i*2,55+ri(5),64+i*2,.9,pal.top+'ae');
    shape(c,[4,l,17,19,14,74,4,66],pal.ink+'90');
    shape(c,[77,32,77,74-b,77-b,76,77-b,59],pal.ink+'70');
    shape(c,top,ramp(13,2,24,59,pal.rim,pal.top,pal.top,pal.side),pal.ink,1.35);
    shape(c,[4,l,l,3,78-r,3,73,9,l+3,10,10,l+4,4,52],pal.rim);
    shape(c,[13,61,58,53,69,45,76,23,76,63-b,77-b,62],pal.side+'ab');
    shape(c,[6,l,l+1,5,48,4,l+8,10,10,l+6,5,42],'#fff7ba96');
    shape(c,[10,54,35,54-ri(13),74,21,62,48,43,57],pal.side+'73');
    line(c,20,52,47,44,1.1,pal.rim);
    const x=ri(22)+21,y=ri(13)+26;
    shape(c,[x-12,y-7,x+8,y-12,x+17,y-2,x+10,y+4,x-8,y+3],pal.rim+'72');
    for(let i=0;i<5;i++){
      const xx=ri(49)+12,yy=ri(32)+18;
      line(c,xx,yy,xx+ri(6)+2,yy,ri(3)+1.5,pal.side+'85');
    }
    if(ran()>.78){
      shape(c,[22,63,25,52,20,49,32,41,25,49,31,51,27,63],pal.ink+'b0');
    }
    c.save();shape(c,top,'#00000000');c.clip();
    for(let i=0;i<10;i++){
      const j=ri(60),u=ri(42);
      shape(c,[u,j,u+ri(22)+10,j-5,u+ri(46)+20,j-6,u+8,j],i%2?pal.rim+'85':pal.side+'57');
    }
    c.save();
    if(ran()>.53){c.translate(80,0);c.scale(-1,1)}
    if(ran()>.55){c.translate(80,0);c.rotate(Math.PI/2)}
    const z=20+ri(35),d=16+ri(21);
    const crack=[z-14,1,z-9,13,z,16,z+4,d,z+5,15,z-6,11,z-10,0];
    shape(c,crack,pal.ink+'d9');
    line(c,z+5,15,z+15,12,1,pal.ink);
    line(c,z+5,16,z+15,13,1,'#fff3b7b3');
    c.restore();
    line(c,l,4,57,4,1.4,'#fffdd5d6');line(c,5,l,5,39,1.5,'#ffefbc9f');
    line(c,17,61,73-b,61,1.2,pal.rim);
    for(let i=0;i<35;i++)oval(c,ri(76),ri(62),ran()*1.3+.2,.55,i%2?pal.ink+'77':'#ffffefae');
    c.restore();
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
      for(let j=0;j<16;j++){
        const a=ran()*6.28,dist=ran()*r*.83;
        const u=x+Math.sin(a)*dist,v=y+Math.cos(a)*dist;
        oval(c,u,v,4,2.8,v<y?'#95db3e':'#317a32');
        oval(c,u-1,v-1,3,1.6,v<y?'#cff268':'#72be35');
      }
      if(ran()>.6)oval(c,x+2,y+5,3.5,3,'#d9ef50');
    }
  }
  function crate(){
    const edge=ice?'#2b446a':'#743717',hi=ice?'#d3eeff':'#ffd072',
      wood=ice?'#7291b7':'#d78532',inside=ice?'#46618b':'#9e5225';
    rect(c,3,4,74,72,6,inside,edge,3);
    rect(c,4,2,72,65,5,wood,edge,3);
    rect(c,12,11,56,48,1,inside,edge,2);
    for(let y=11;y<58;y+=12){
      rect(c,12,y,56,12,1,ramp(0,y,0,12,inside,wood,inside),edge,1.1);
      line(c,13,y+1,65,y+1,.95,hi);
      for(let i=0;i<9;i++){
        const u=12+ri(36),v=y+ri(9)+2;
        line(c,u,v,u+ri(15)+5,v+ran()*2-1,.8,i%2?hi+'99':edge+'99');
      }
    }
    for(const x of [5,62])rect(c,x,7,11,56,1,ramp(x,0,11,0,hi,wood,inside),edge,1.5);
    for(let i=0;i<2;i++){
      c.save();c.translate(40,35);c.rotate(i?.7:-.7);
      rect(c,-35,-6,70,12,2,ramp(0,-6,0,12,hi,wood,wood,inside),edge,2);
      line(c,-31,3,22,2,1,inside);line(c,-13,-2,26,-1,.8,hi);
      line(c,-30,-4,30,-4,2,hi);c.restore();
    }
    line(c,7,5,72,5,3,hi);line(c,7,6,7,61,2,hi);
    for(let x of [10,70])for(let y of [9,60]){
      rect(c,x-6,y-6,12,12,3,ramp(x,y-6,0,12,'#ffedc1','#ae917c','#4b3c40'),edge,1.6);
      oval(c,x,y,3,3,'#505064','#362534',1);oval(c,x-.6,y-.9,2,1.5,'#fff6cf');
    }
    if(ice){
      rect(c,6,53,68,9,2,'#202a40');
      for(let x=8;x<64;x+=12)shape(c,[x,61,x+4,54,x+10,54,x+6,61],'#ffc13d');
    }
  }
  function landmark(v,x,y){
    const bronze=ramp(0,0,50,72,'#fffbad','#efb845','#a55723','#e28d31');
    const panel=ramp(0,0,25,60,pal.rim,pal.top,pal.side);
    if(theme==='dam'&&v===2){
      rect(c,3,4,74,72,6,'#424846','#1c302e',4);
      rect(c,7,7,66,60,4,ramp(0,0,20,75,'#eee4ae','#b5ac86','#716e59'),'#272f2d',3);
      for(const x of [8,61])rect(c,x,10,12,53,2,'#4a504a','#293733',2);
      rect(c,12,28,56,17,2,'#292b27');
      for(let i=13;i<60;i+=10)shape(c,[i,43,i+6,29,i+12,29,i+6,43],'#ffcb57');
      for(const x of [13,67])for(const y of [15,57])oval(c,x,y,2.3,2.3,'#eee4ae');
      return;
    }
    if(theme==='sand'&&v===2&&x%2===0){
      // Reinforced wooden barricade on a destructible tile.
      rect(c,3,3,74,74,6,'#653e25','#3c261f',3);
      for(let k=0;k<6;k++){
        const u=6+11.6*k;
        rect(c,u,5,10,69,2,k%2?'#c38041':'#e39d52');
        line(c,u+2,10,u+2,70,1,'#ffd389');
      }
      for(const y of [14,60]){
        rect(c,2,y,76,8,2,'#6d5143','#3c261f',2);
        for(const j of [9,39,69])oval(c,j,y+4,2,2,'#e8cd97');
      }
      line(c,9,57,70,25,8,'#6d4226');line(c,9,55,70,23,4,'#f1bb6a');
      return;
    }
    if(theme==='factory'&&v===2){
      rect(c,2,2,76,76,5,pal.side,pal.ink,3);
      for(const a of [18,40,62]){
        line(c,5,a,75,a,17,pal.ink);line(c,5,a,75,a,13,'#6d8291');line(c,5,a-4,75,a-4,4,'#b1c2cd');
        line(c,6,a+5,74,a+5,2,'#394457');
        for(const j of [14,63])rect(c,j,a-9,6,18,2,'#ffb539',pal.ink,1);
      }
      return;
    }
    if(urban){
      if(theme==='city'&&v===2){
        rect(c,11,3,58,73,12,ramp(12,0,55,0,'#652923','#e5754b','#be4c38','#672e24'),pal.ink,3);
        rect(c,15,16,50,44,7,'#25425a');rect(c,18,27,44,21,5,'#b04a39');
        for(const i of [16,52])rect(c,i,7,11,5,2,'#ffe4ab');
        for(const j of [13,61]){
          rect(c,j,63,6,8,2,'#ff4622',pal.ink,1);
          line(c,j+1,25,j+1,49,2,'#ffe3ba');
        }
        shape(c,[21,18,36,18,25,25,20,25],'#a0e1f9');
        line(c,20,29,59,29,2,'#ffb777');
        line(c,33,53,45,60,2,'#d9ebee');return;
      }
      const glow=theme==='neon'&&(x+y)%2?'#f54bb8':pal.rim;
      rect(c,1,2,78,76,6,pal.side,pal.ink,3);
      rect(c,3,1,74,63,5,panel,pal.ink,3);
      rect(c,9,6,62,51,3,pal.low,glow,3);
      if(theme==='factory'){
        for(let i=14;i<70;i+=10)line(c,i,10,i,54,5,pal.top);
        for(let i=6;i<68;i+=14)line(c,i,73,i+6,66,5,'#ffe153');
      }else{
        rect(c,16,14,29,29,3,pal.top);oval(c,30,28,10,10,pal.side,glow,2);
        for(let i=0;i<6;i++){
          const a=i*Math.PI/3;
          line(c,30,28,30+8*Math.cos(a),28+8*Math.sin(a),2,glow);
        }
        oval(c,30,28,3,3,pal.ink);
        for(let i=17;i<50;i+=8)line(c,51,i,62,i,3,pal.top);
        for(let i=8;i<70;i+=13)rect(c,i,67,8,5,1,glow);
        if(theme==='neon'){c.shadowColor=glow;c.shadowBlur=14;line(c,10,6,70,6,4,glow);c.shadowBlur=0}
      }return;
    }
    if(theme==='egypt'&&x%5===2){
      rect(c,4,5,72,70,9,'#9b5327',pal.ink,3);
      shape(c,[9,61,12,14,39,3,68,14,71,61,52,54,40,70,28,54],'#226779',pal.rim,3);
      for(let i=20;i<=53;i+=9)line(c,14,i,66,i,3,pal.rim);
      shape(c,[23,20,57,20,55,45,40,57,25,45],pal.rim,pal.ink,2);
      for(const j of [28,44])line(c,j,31,j+8,32,3,pal.ink);
      rect(c,36,47,8,18,2,'#24778a',pal.ink,2);return;
    }
    if(theme==='egypt'){
      rect(c,2,3,76,74,4,bronze,pal.ink,3);
      if(v===2||x%2){
        for(const r of [34,28,20])oval(c,40,36,r,r,bronze,pal.ink,2);
        for(let i=0;i<16;i++){
          const a=i*Math.PI/8;
          oval(c,40+31*Math.cos(a),36+31*Math.sin(a),1.6,1.6,'#ffef93');
        }
        shape(c,[40,14,50,36,40,55,30,36],'#169796',pal.rim,3);
      }else{
        shape(c,[5,5,75,5,40,33],pal.rim);shape(c,[5,5,40,33,5,72],pal.top);
        shape(c,[75,5,75,72,40,33],'#95572b');oval(c,40,33,6,6,'#fff4a2');
      }return;
    }
    if(theme==='kyrgyz'&&v===2){
      oval(c,40,43,38,34,'#cdb88b','#593c32',3);
      oval(c,40,35,37,32,ramp(15,10,40,55,'#fffdf0','#ffefcc','#bf8352'),'#674636',2);
      for(let j=0;j<12;j++)line(c,40,34,40+35*Math.cos(j*.524),34+30*Math.sin(j*.524),2,'#cfaf81');
      oval(c,40,35,32,27,'#ffffff12','#aa3922',2);
      for(let i=0;i<18;i++){
        const a=i*Math.PI/9;
        oval(c,40+29*Math.cos(a),35+24*Math.sin(a),1.8,1.6,'#b23d23');
      }
      oval(c,40,33,12,10,'#d75937','#954334',3);
      for(let j=-1;j<=1;j++){line(c,31,33+j*4,49,33+j*4,1.6,'#ffde88');line(c,40+j*4,26,40+j*4,40,1.6,'#ffde88')}
      rect(c,30,58,20,18,2,'#883c29','#e7bb6d',2);return;
    }
    if(theme==='isles'&&v===1){
      oval(c,39,45,38,33,'#207951','#15513a',3);
      for(let j=0;j<8;j++){c.save();c.translate(40,36);c.rotate(j*.785);shape(c,[0,0,15,-12,30,-9,40,1,23,-1,11,6],j%2?'#5fcd42':'#9ed843','#228549',2);
        line(c,0,0,30,-4,1.7,'#ddff79');
        for(let t=10;t<=28;t+=6)line(c,t,-3,t+2,-9,1.1,'#338946');
        c.restore()}
      oval(c,40,37,8,8,'#854625');return;
    }
    if(v===2)crate();else if(forest)tree();else rock();
  }
  if(theme==='dam'){
    // Permanent deck markings remain visible after the gate is removed.
    for(const [y,half] of [[320,69],[600,33],[880,69]]){
      rect(c,210,y-half,W-420,half*2,10,'#314945','#273e3a',3);
      c.setLineDash([16,19]);line(c,230,y,W-230,y,2,y===600?'#ffd278':'#d4ded098');c.setLineDash([]);
      for(const side of [-1,1]){
        line(c,217,y+side*(half-5),W-217,y+side*(half-5),2,'#c5ddc188');
      }
      if(y!==600){
        for(let x=846;x<W-840;x+=12)line(c,x,y-half+7,x,y+half-7,1,'#aec5b464');
        for(const x of [855,985])line(c,x,y-half+4,x,y+half-4,4,'#9ec5b5');
      }
    }
    for(const [x,tint] of [[120,'#61c8ff'],[W-120,'#ff715d']]){
      oval(c,x,600,64,64,'#18393f',tint,4);
      oval(c,x,600,50,50,tint+'20',tint+'80',2);
      for(let i=0;i<4;i++){
        c.save();c.translate(x,600);c.rotate(i*Math.PI/2);
        rect(c,-6,-61,12,17,2,tint);c.restore();
      }
    }
  }
  for(const pass of [0,1,2]){
    map.cells.forEach((value,i)=>{
      if(!value)return;
      const x=i%COLS,y=Math.floor(i/COLS);
      c.save();c.translate(x*CELL,y*CELL);
      if(pass===0&&value===3)water(x,y);
      if(pass===1&&value!==3){
        for(let i=0;i<3;i++)rect(c,4+i,7+i*2,77+i*2,76,11,'#23132319');
        rect(c,4,8,76,74,12,pal.shadow);
      }
      if(pass===2&&value!==3){
        landmark(value,x,y);
        if(!cell(x,y+1)&&!urban){
          if(dune||ice||theme==='lava')for(let j=0;j<5;j++){
            const u=ri(74),v=76+ri(12),r=ri(4)+1;
            oval(c,u+1,v+2,r+1,r*.68,pal.shadow);
            shape(c,[u-r,v,u,v-r,u+r,v-1,u+r*.6,v+2,u-r*.6,v+2],pal.side);
            shape(c,[u-r,v,u,v-r,u+r,v-1,u,v+1],pal.rim);
          }
          if(ran()>.58)plant(9+ri(55),80,true);
        }
      }
      c.restore();
    });
  }
  // Keep one full-resolution battlefield. Thumbnails already live in the menu.
  if(scale>=1){cache.clear();cache.set(key,canvas)}
  return canvas;
}


// Unique map art is entirely local vector drawing; collision uses the same tiles.
const visual={
 salt:['salt','salt slabs','⚓'],metal:['iron','furnace','▰'],alpine:['rock','pine','△'],
 rail:['iron','rail','Ⅱ'],marble:['stone','mosaic','◇'],basalt:['rock','broken','◆'],
 glass:['glass','fern','⬡'],night:['panel','neon','▱'],copper:['rock','gully','⌁'],
 tower:['iron','signal','⊙'],pond:['stone','lilies','✿'],cinder:['rock','ash','◈'],
 glacier:['glass','ice','❅'],brick:['brick','bastion','▦'],orbit:['panel','dock','▣'],
 cliff:['rock','surf','◔'],core:['panel','reactor','⏣'],festival:['stone','confetti','✦'],
 airfield:['iron','runway','⊕'],freight:['wood','pallets','▧'],bazaar:['cloth','awnings','▥']
};
function atlasGround(c,map){
  const {w,h,cols,rows,theme,palette,roads,points}=map;
  const [base,light,dark,accent]=palette,[material,motif,glyph]=visual[theme];
  let seed=[...map.name].reduce((n,s)=>Math.imul(n,31)+s.charCodeAt(0)|0,16411);
  const ran=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const isOpen=(x,y)=>map.cells[Math.floor(x/CELL)+cols*Math.floor(y/CELL)]===0;
  const grad=c.createLinearGradient(0,0,w,h);grad.addColorStop(0,base);grad.addColorStop(.72,base);grad.addColorStop(1,dark);
  c.fillStyle=grad;c.fillRect(0,0,w,h);
  c.save();
  for(let i=0;i<cols*rows*1.6;i++){
    const x=ran()*w,y=ran()*h,r=15+ran()*78;
    oval(c,x,y,r,r*.44,(i%3?light:dark)+['12','20','2a'][i%3]);
  }
  for(let x=0;x<w;x+=CELL)line(c,x,0,x,h,1,light+'25');
  for(let y=0;y<h;y+=CELL)line(c,0,y,w,y,1,light+'25');
  for(const road of roads){
    const path=()=>{c.beginPath();road.forEach(([x,y],i)=>i?c.lineTo(x*w/100,y*h/60):c.moveTo(x*w/100,y*h/60));};
    c.lineJoin=c.lineCap='round';
    for(const [color,l,dash] of [[dark+'b0',76,[]],[light+'75',62,[]],[accent+'a0',2,[16,12]]]){
      path();c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=l;c.stroke();
    }
    c.setLineDash([]);
  }
  for(let i=0;i<Math.floor(cols*rows*.75);i++){
    const x=ran()*w,y=ran()*h;if(!isOpen(x,y))continue;const a=ran()*8+4,ink=accent+'91',t=light+'88';
    switch(motif){
      case 'salt slabs':shape(c,[x-a,y+a,x,y-a,x+a,y,x+a/2,y+a],light+'6b',ink,1);break;
      case 'furnace':for(let j=0;j<3;j++)line(c,x-a,y+j*4,x+a,y+j*4,2,j===1?'#ff906b':dark);break;
      case 'pine':shape(c,[x-a,y+a,x,y-a*1.65,x+a,y+a],dark+'bc',t,1);break;
      case 'rail':line(c,x-a,y-3,x+a,y-3,2,ink);line(c,x-a,y+3,x+a,y+3,2,ink);line(c,x,y-6,x,y+6,3,dark);break;
      case 'mosaic':dottedTile(x,y,a,ink);break;
      case 'broken':line(c,x-a,y-a/2,x,y+a/2,2,dark);line(c,x,y+a/2,x+a,y-a,2,dark);break;
      case 'fern':for(let j=0;j<4;j++)oval(c,x+j*3,y+Math.sin(j)*5,a*.4,2,t);break;
      case 'neon':rect(c,x-a,y-2,a*2,4,1,i%2?'#ff78dd7a':'#87c3ff7a');break;
      case 'gully':line(c,x-a,y-a/2,x,y,3,dark+'99');line(c,x,y,x+a,y-a/1.5,3,dark+'99');break;
      case 'signal':oval(c,x,y,a,a,light+'33',ink,1);diskPoint(x,y,2,accent);break;
      case 'lilies':oval(c,x,y,a,a*.53,'#304c55',ink,1);diskPoint(x+1,y-1,2,accent);break;
      case 'ash':for(let j=0;j<4;j++)diskPoint(x+ran()*a,y+ran()*a,1.5,ink);break;
      case 'ice':line(c,x-a,y,x,y-a/1.5,1.5,ink);line(c,x,y-a/1.5,x+a,y+1,1.5,ink);break;
      case 'bastion':rect(c,x-a,y-4,2*a,8,1,light+'45',ink,1);break;
      case 'dock':line(c,x-a,y-a,x-a,y+a,2,ink);line(c,x-a,y+a,x+a,y+a,2,ink);break;
      case 'surf':c.beginPath();c.arc(x,y,a,.1,2.45);c.strokeStyle=ink;c.lineWidth=2;c.stroke();break;
      case 'reactor':c.beginPath();c.arc(x,y,a,a,a+3);c.strokeStyle=ink;c.lineWidth=2;c.stroke();break;
      case 'confetti':dottedTile(x,y,a,['#ffa58f','#e7c2ff','#9efacc',accent][i%4]);break;
      case 'runway':line(c,x-a,y,x+a,y,2,ink);diskPoint(x-a,y,3,accent);break;
      case 'pallets':rect(c,x-a,y-4,a*2,8,1,light+'28',ink,1);line(c,x,y-4,x,y+4,1,dark);break;
      case 'awnings':for(let j=0;j<3;j++)line(c,x+j*3,y-a,x+j*3,y+a,2,['#d96460',accent,'#73b6a5'][j]);break;
    }
  }
  function diskPoint(x,y,a,t){oval(c,x,y,a,a,t)}
  function dottedTile(x,y,a,t){shape(c,[x-a,y,x,y-a*.7,x+a,y,x,y+a*.7],t,dark,1)}
  // Home pads and landmarks are visual cues rather than hidden geometry.
  for(const key of ['S','F','B','H','V','E']){
    for(const [i,spot] of (points[key]||[]).entries()){
      const team=['S','F','B'].includes(key),color=team?(i?'#fb806b':'#60d2fa'):key==='E'?'#ed8a77':'#ffdc78';
      oval(c,spot.x,spot.y,46,37,dark+'c7',color,3);
      oval(c,spot.x,spot.y,37,29,color+'26',color+'9a',1.5);
      c.fillStyle=color;c.font='bold 25px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(key==='E'?'▲':glyph,spot.x,spot.y);
    }
  }
  for(let i=0;i<map.cells.length;i++){
    const t=map.cells[i];if(!t)continue;
    const x=i%cols*CELL,y=Math.floor(i/cols)*CELL;
    if(t===3){
      const water=theme==='glacier'?'#3987ad':theme==='pond'?'#427b8a':'#246781';
      rect(c,x,y,CELL,CELL,0,water);
      for(let j=0;j<5;j++){const xx=x+4+(2+j*17)%55;line(c,xx,y+7+j*13,xx+17,y+7+j*13,1.5,'#b0e8ed81')}
      if(i%cols===0||map.cells[i-1]!==3)line(c,x+1,y,x+1,y+CELL,2,accent+'aa');
      if(i%cols===cols-1||map.cells[i+1]!==3)line(c,x+CELL-2,y,x+CELL-2,y+CELL,2,accent+'aa');
      continue;
    }
    rect(c,x+6,y+9,73,72,8,'#14212b76');
    if(t===2){
      const edge=theme==='glass'?'#376a6f':theme==='orbit'?'#38465e':dark;
      rect(c,x+5,y+6,70,65,7,edge,accent,2);
      rect(c,x+11,y+9,58,53,5,base,light,2);
      for(let j=0;j<5;j++)line(c,x+14+j*10,y+47,x+22+j*10,y+36,4,'#ffe08d');
      rect(c,x+25,y+54,30,5,2,accent);continue;
    }
    const a=x+4,b=y+5;
    if(material==='rock'||material==='glass'){
      shape(c,[a,b+14,a+15,b,a+61,b+4,a+72,b+17,a+66,b+63,a+10,b+65],dark,accent+'ab',2.5);
      shape(c,[a+3,b+12,a+18,b+3,a+57,b+5,a+66,b+16,a+57,b+37,a+14,b+39],light,base,2);
      line(c,a+17,b+4,a+58,b+8,3,accent);
      if(material==='glass'){line(c,a+12,b+31,a+58,b+12,2,accent);line(c,a+35,b+34,a+59,b+24,1.5,accent);}
    }else{
      rect(c,a,b,72,67,6,dark,accent+'ad',2.5);
      rect(c,a+5,b+3,62,52,4,base,light,2);
      if(material==='cloth'){
        for(let j=0;j<7;j++)rect(c,a+6+j*8,b+3,8,53,1,['#a6504c',accent,'#6e9690'][j%3]);
      }else if(material==='brick'||material==='stone'){
        for(let j=0;j<3;j++){line(c,a+7,b+9+j*13,a+65,b+9+j*13,2,light);line(c,a+18+(j%2)*21,b+9+j*13,a+18+(j%2)*21,b+21+j*13,2,light);}
      }else if(material==='iron'||material==='wood'||material==='salt'){
        for(let j=0;j<6;j++)line(c,a+10+j*9,b+6,a+10+j*9,b+49,2,light);
      }else{
        rect(c,a+15,b+15,42,20,3,dark,accent,2);rect(c,a+20,b+23,30,4,2,accent);
      }
    }
  }
  c.strokeStyle=accent+'b3';c.lineWidth=5;c.strokeRect(2,2,w-4,h-4);c.restore();
}
