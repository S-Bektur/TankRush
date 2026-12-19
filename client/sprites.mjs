import { TANKS } from '../shared/rules.mjs';
import { oval, rect, shape, line } from './terrain.mjs';

const outline='#10182d';
const palettes=[
  ['#1165e3','#45bfff','#1145a0','#dffaff','#ffc220'],
  ['#df2c30','#ff6851','#94253a','#fff6b8','#ff8a13'],
  ['#77c920','#cdff44','#387d35','#feee49','#d7ff5a'],
  ['#8c38d4','#cd70ff','#4b2693','#42f5ff','#47f2ff'],
  ['#ff7210','#ffbe3a','#b93409','#fff5cd','#ff6111'],
  ['#ffce08','#fff470','#ad6104','#152033','#4dfbff'],
  ['#e4fbff','#fff','#538ac3','#6beeff','#99faff'],
  ['#164ca8','#579cff','#112364','#c6fdff','#66dbff'],
  ['#472039','#b52541','#27192d','#ff1549','#ff365e'],
  ['#707c32','#bace56','#343e22','#ffcc31','#ffb222'],
  ['#bccfde','#ffffff','#578295','#14cecf','#43fff5'],
  ['#293526','#597638','#17231d','#c6ff00','#aaff13'],
  ['#515663','#9ca9b5','#313542','#ff952d','#ffe9ad'],
  ['#00aaa9','#43ffea','#075671','#eeffff','#35fff6'],
  ['#ef2679','#ff9fcf','#8d1559','#fff6ff','#ff71bd'],
  ['#109d53','#64fa84','#125246','#ffffff','#81ff7a'],
  ['#38466d','#8899ca','#141f3c','#ffb421','#ff8a1b'],
  ['#ffa409','#ffee48','#925517','#442f2e','#ffef65'],
  ['#8739bd','#dd8bff','#482362','#f6e0ff','#e074ff'],
  ['#12b27e','#91ffce','#075345','#ffffff','#77ffbd'],
  ['#e71c15','#ff7453','#7b1519','#ffffff','#ff5323'],
  ['#1145ce','#55bfff','#102774','#7ffaff','#25eaff'],
  ['#81ba04','#d6ff46','#335803','#faffd3','#c9ff28'],
  ['#414351','#979aa4','#222535','#ff8c11','#ffa11c'],
  ['#ebedf2','#ffffff','#928164','#ffc518','#ffdf63'],
  ['#492475','#bc56fc','#24142e','#f299ff','#dd55ff'],
  ['#9b7950','#d8b47d','#554433','#fae6b8','#f7d891']
];
export const barrelLengths=[39,34,34,46,34,44,40,36,43,31,43,36,32,42,44,36,35,35,49,39,41,34,32,36,38,36,34];
export const shotColors=palettes.map(p=>p[4]);
function star(c){
  const arr=[];
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,r=i%2===0?9.3:4.5;
    arr.push(Math.cos(a)*r,Math.sin(a)*r);
  }
  shape(c,arr,'#fff');
}
// Metallic surfaces use local coordinates, so details follow each pivot.
function enamel(c,x,y,w,h,...colors){
  const g=c.createLinearGradient(x,y,x+w,y+h);
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
  return g;
}
function rivet(c,x,y,r=1.35){
  oval(c,x,y,r,r,'#aabacb','#162138',.75);
  oval(c,x-.27,y-.45,r*.65,r*.38,'#ffffff');
}
function flare(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color+'bf');g.addColorStop(.38,color+'61');g.addColorStop(1,color+'00');
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
export function tank(c,p,time,own){
  const {kind:k,x,y,a,body}=p;
  const [color,light,shade,mark,ammo]=palettes[k];
  const sc=TANKS[k].radius/25;
  c.save();
  c.translate(x,y);
  if(own){
    oval(c,0,0,38*sc,38*sc,'#7fffe518','#f4ffdebd',2.6);
    oval(c,0,0,40*sc,40*sc,'transparent','#43594590',1.1);
  }
  c.scale(sc,sc);
  oval(c,3,6,35,29,'#34152626');
  c.save();c.rotate(body);
  rect(c,-29,-24,60,54,10,'#180e244f');
  // Two independent tread belts with a hull rotating below the turret.
  rect(c,-27,-24,59,56,9,'#42233660');
  rect(c,-25,-19,50,38,5,shade,outline,3);
  for(const side of [-1,1]){
    const t=side===-1?-26:14;
    rect(c,-28,t,56,12,4,'#212940',outline,2.7);
    const steel=enamel(c,0,t,0,12,'#ecfcff','#8299b3','#364261','#20273d');
    for(let i=0;i<8;i++){
      const tx=-26+((i*6.62+p.tread)%53);
      rect(c,tx,t+1,4.1,10,1,steel);
      line(c,tx+.6,t+7.8,tx+3.6,t+7.8,1,'#111a32');
      line(c,tx+.55,t+3,tx+.55,t+7,.8,'#ffffff66');
      line(c,tx+1,t+1,tx+3,t+1,1.8,'#8993a8');
    }
    if(k===1||k===3){
      rect(c,-21,t-1,41,14,3,shade,outline,1.5);
      rect(c,-20,t,39,10,2,color);
      line(c,-16,t+1,17,t+1,2,light);
      for(const u of [-8,3,13])line(c,u,t+3,u-3,t+8,2,k===3?mark:shade);
    }
    if(k===5){
      rect(c,-20,t,41,11,3,color,outline,1.6);
      for(const u of [-10,1,12])line(c,u,t+2,u-4,t+9,5,outline);
      line(c,-17,t+1,17,t+1,1.4,light);
    }
    if(k===4){
      rect(c,-21,t-1,38,14,4,'#2c2843',outline,1.5);
      rect(c,-19,t,34,3,1,light);
      for(const u of [-13,-6,1])line(c,u,t+6,u-2,t+10,3,'#ff9715');
      rect(c,8,t+4,7,6,1.4,color);
    }
  }
  shape(c,[-25,-14,-20,-19,15,-19,27,-12,27,12,15,19,-20,19,-25,14],shade,outline,2.4);
  rect(c,-22,-16,45,30,6,color);
  rect(c,-22,-14,10,27,2,'#202d46',outline,1.3);
  for(let i=-10;i<=10;i+=5)line(c,-20,i,-15,i,2,'#586381');
  for(const s of [-1,1]){
    shape(c,[5,15*s,13,15*s,20,11*s,15,9*s],mark);
    rect(c,20,s*12-3,6,6,1.6,ammo,outline,1.3);
    rect(c,22,s*12-2,3,3,1,'white');
    rect(c,-24,s*14-2,4,4,1,'#ff6b27');
  }
  if(k>=6)for(const s of [-1,1]){
    const y=s*19;
    rect(c,-21,y-5,42,10,3,shade,outline,1.7);
    rect(c,-19,y-4,38,6,2,color);
    if(k===6||k===10)shape(c,[-24,y,-13,y-7*s,15,y,6,y+5*s],mark,light,1.5);
    if(k===7||k===11){
      rect(c,-19,y-5,29,10,4,mark,outline,2);
      for(const x of [-14,-6,3])line(c,x,y-4,x,y+4,2.5,k===7?'#2484ff':shade);
    }
    if(k===14)shape(c,[-16,y,-29,y+10*s,0,y+4*s,13,y-3*s],mark,outline,1.4);
    if(k===15){
      rect(c,-19,y-4,22,8,3,ammo,outline,1.4);
      for(const x of [-15,-4])line(c,x,y-4,x,y+4,2,shade);
    }
    if(k===16)for(const u of [-15,-5,5,15])line(c,u,y-3,u+4,y+3,4,mark);
    if(k===13){
      shape(c,[-24,y+6*s,-15,y-4*s,20,y-3*s,11,y+3*s],shade,outline,1);
      for(let u=-13;u<10;u+=5)line(c,u,y+1,u+3,y-2,2,light);
    }
    if(k===8)shape(c,[-27,y+9*s,-16,y-6*s,13,y-4*s,-5,y+3*s],mark,outline,2);
    if(k===9||k===12)for(let i=-13;i<=12;i+=9)line(c,i,y-3,i+4,y+3,3,mark);
  }
  for(const sign of [-1,1]){
    const y=sign*19;
    line(c,-18,y-4,17,y-4,1,'#ffffff96');
    line(c,-18,y+4,17,y+4,1.3,'#090e2566');
    for(const x of [-17,16])rivet(c,x,y,1.14);
    rect(c,-26,y-3,3,6,1,'#fb5024',outline,.75);
    line(c,-25,y-1.5,-25,y+1.5,1.5,'#fff691');
    flare(c,23,sign*12,7,ammo);
  }
  if(k===26)for(const s of [-1,1]){
    shape(c,[8,s*17,19,s*22,34,s*12,34,s*5,18,s*10],color,outline,1.8);
    line(c,18,s*18,31,s*11,1.6,light);
    for(const v of [21,25,29])line(c,v,s*13,v-2,s*10,1.2,shade);
  }
  if(k===23){
    shape(c,[19,-23,28,-25,28,25,19,23],'#ff9819',outline,2);
    for(let y=-20;y<21;y+=10)line(c,21,y,26,y+4,4,outline);
  }
  if(k===16){
    shape(c,[22,-24,30,-25,34,0,30,25,22,24,26,0],'#8998b5',outline,2);
    for(const j of [-18,-9,0,9,18])line(c,26,j,31,j,2.6,mark);
  }
  oval(c,0,2,20,18,'#070a2499');
  oval(c,0,0,19,17,shade,outline,1.5);
  c.restore();
  c.rotate(a);
  c.translate(-p.kick*4,0);
  const len=barrelLengths[k];
  for(const [offset,delta] of TANKS[k].volley){
    c.save();
    c.translate(0,offset/sc);
    c.rotate(delta);
    const v=0,r=k===25||k===21?10:k===23?8:k===17?3.6:k===16?9:k===14?3.5:k===13?4:k===12?11:k===9?8:k===6?7:k===5?3.8:k===4?3.45:k===2?4:5;
    rect(c,6,v-r+3,len-5,2*r,2,'#17243d55');
    rect(c,8,v-r,len-8,r*2,1.7,shade,outline,2.6);
    rect(c,10,v-r+1,len-11,r-1,1.2,light);
    if(k===13){
      rect(c,19,-4,14,8,1,outline);
      for(const x of [20,24,28])line(c,x,-2,x,2,2,light);
    }
    if(k===3)for(const i of [20,26,32])rect(c,i,-5,3.2,10,1,mark);
    rect(c,len-9,v-r-1.3,11,2*r+2.6,2.1,'#35435b',outline,2.2);
    rect(c,len-7,v-r,4,r*2,.9,k===3?mark:k===0?ammo:light);
    if(k===4){
      rect(c,len-4,-r,5,r*2,1.2,color);
      line(c,len,-r+1,len,r-1,1.9,'#ffed71');
    }
    if(k===5){
      rect(c,16,-4,20,8,2,'#45495f',outline,1.3);
      for(const x of [19,24,29,34])oval(c,x,-1,1.6,1.6,outline);
      rect(c,36,-4,8,8,2,color);
      line(c,38,0,42,0,2,outline);
    }
    if(k===7)for(const i of [18,23,28,33])rect(c,i,-8,3,16,1,ammo);
    if(k===12||k===9)oval(c,len,0,4,r-1,outline,mark,2);
    line(c,14,-r+1,len-10,-r+1,1.15,'#ffffffac');
    line(c,14,r-1,len-10,r-1,1.35,'#11142c91');
    rect(c,15,-r-1,4,r*2+2,1,light,outline,1);
    line(c,len-7,-r+.65,len-.4,-r+.65,1.2,'#eeffff');
    line(c,len,r-2,len,-r+2,1.4,'#070e24');
    if(p.kick>.35){
      c.save();c.translate(len+2,v);c.scale(.55+.6*p.kick,.55+.6*p.kick);
      flare(c,7,0,29,ammo);
      shape(c,[0,-4,3,-15,8,-6,25,-13,14,-3,32,0,12,4,20,10,7,7,1,14],ammo+'dd');
      shape(c,[0,0,6,-10,10,-5,22,0,11,4,7,11],ammo);
      shape(c,[0,-4,15,0,0,4],'white');c.restore();
    }
    c.restore();
  }
  const base=[
    [-17,-10,-8,-16,9,-15,17,-9,17,9,9,15,-8,16,-17,10],
    [-18,-13,-13,-17,12,-17,18,-12,18,12,12,17,-13,17,-18,13],
    [-18,-9,-10,-15,10,-11,20,0,10,11,-10,15,-18,9],
    [-19,0,-8,-16,12,-14,18,-6,18,6,12,14,-8,16],
    [-18,-8,-8,-17,9,-17,17,-13,17,13,9,17,-8,17,-18,8],
    [-18,-6,-11,-15,6,-15,17,-6,17,6,6,15,-11,15,-18,6]
  ][[0,1,2,3,4,5,0,4,2,1,3,5,1,2,2,0,1,2,3,5,4,0,1,1,5,4,2][k]];
  c.save();c.translate(0,3);shape(c,base,shade,outline,2.7);c.restore();
  shape(c,base,enamel(c,-5,-16,10,32,'#ffffff',light,color,shade,outline),outline,2);
  const plate=base.map(v=>v*.84);
  shape(c,plate,enamel(c,-9,-14,17,29,light,color,color,shade),shade,.9);
  line(c,-7,-11,6,-10.7,1.15,'#ffffffa6');
  line(c,-7,11,6,10.8,1.1,'#11192b66');
  for(const sign of [-1,1]){
    rivet(c,-10.4,sign*8.7,1.05);
    rivet(c,10.5,sign*(k===2||k===8?5.5:7.5),1);
  }
  line(c,-13,-3,-13,3,1.45,'#ffffffe0');
  if(k===5){
    for(const side of [-1,1])shape(c,[-12,side*10,0,side*8,4,0,-4,side*4],outline);
    shape(c,[-14,0,-4,-4,3,0,-4,4],outline);
    oval(c,5,0,5,5,outline);
    line(c,6,-2,6,2,2,ammo);
    line(c,13,-5,13,5,2.6,ammo);
  }
  if(k>=6){
    oval(c,0,0,12,12,outline,light,1.5);
    if(k===6)for(let a=0;a<6;a++)line(c,0,0,10*Math.cos(a*Math.PI/3),10*Math.sin(a*Math.PI/3),2.8,mark);
    if(k===7)shape(c,[-7,9,0,1,-6,1,7,-10,2,-2,8,-2],mark);
    if(k===8)shape(c,[-9,0,-3,-7,9,0,-3,7],mark,light,2);
    if(k===9)for(const i of [-5,5])for(const j of [-5,5])oval(c,i,j,3.5,3.5,light,shade);
    if(k===10)shape(c,[-10,0,0,-9,10,0,0,9],mark,light,2);
    if(k===11)for(let i=0;i<3;i++)oval(c,6*Math.cos(i*2.094),6*Math.sin(i*2.094),4,4,mark);
    if(k===13){
      c.save();
      for(let j=0;j<5;j++){
        c.rotate(Math.PI*2/5);
        c.beginPath();c.moveTo(0,-2);c.quadraticCurveTo(7,-2,6,8);
        c.quadraticCurveTo(10,-4,0,-2);c.fillStyle=mark;c.fill();
      }
      c.restore();
    }
    if(k===14)for(const j of [-1,0,1])shape(c,[-9,j*4+3,6-j*2,j*4-3,2,j*4+1],mark);
    if(k===15){rect(c,-9,-3,18,6,1,mark);rect(c,-3,-9,6,18,1,mark)}
    if(k===17)shape(c,[-2,-8,6,-8,1,-1,6,-1,-6,9,-2,1,-7,1],mark);
    if(k===18||k===19)for(const s of [-1,1])shape(c,[-9,s*10,6,0,-4,s*2],mark);
    if(k===20||k===22)for(const v of [-6,0,6])line(c,-5,v,5,v,3,mark);
    if(k===24)shape(c,[6,-7,6,7,-2,6,-8,0,-2,-6],mark);
    if(k===21||k===25)for(const r of [9,5])oval(c,0,0,r,r,shade,mark,2);
    if(k===16)shape(c,[-10,6,-3,-8,1,-2,5,-5,10,6],mark);
    if(k===12)for(const i of [-5,0,5])rect(c,i-1.5,-7,3,14,1,mark);
  }
  if(k===26){
    shape(c,[-11,-7,3,-10,13,-4,13,4,3,10,-11,7],shade,light,1.2);
    line(c,-5,-4,7,0,2,mark);line(c,-5,4,7,0,2,mark);
  }
  if(k===0)star(c);
  if(k===1)for(const x of [-9,0])shape(c,[x,-9,x+4,-9,x+10,0,x+4,9,x,9,x+5,0],mark);
  if(k===2)shape(c,[-13,5,4,-8,0,-1,12,-4,-4,9,-1,2],mark,shade,1);
  if(k===3)shape(c,[-6,-8,9,0,-6,8],shade,mark,3);
  if(k===4){
    rect(c,10,-11,6,22,2,'#27213a');
    for(const y of [-6,0,6])line(c,11.8,y,14,y,2.5,light);
    c.beginPath();
    c.moveTo(-10,3);c.bezierCurveTo(-12,-2,-4,-6,-4,-11);
    c.quadraticCurveTo(0,-9,-1,-4);c.quadraticCurveTo(5,-7,4,-11);
    c.bezierCurveTo(13,2,6,9,-2,10);c.quadraticCurveTo(-9,10,-10,3);
    c.fillStyle='#fff9df';c.fill();
    shape(c,[-6,6,-2,1,-1,4,4,-3,3,5,-2,10],'#ffae14');
  }
  c.restore();
  if(p.shield>0){
    const r=41*sc+2*Math.sin(time/130);
    oval(c,x,y,r,r,'#54ddff36','#beffff',2.8);
    c.strokeStyle='#29caff';c.lineWidth=3;c.beginPath();c.arc(x,y,r+3,time/430,time/430+4);c.stroke();
  }
  if(p.flash>0){
    c.globalAlpha=p.flash*.56;
    oval(c,x,y,25*sc,25*sc,'#fffddd');
    c.globalAlpha=1;
  }
}

export function label(c,p,own){
  const h=p.y-42*TANKS[p.kind].radius/25;
  c.font='bold 15px Arial, sans-serif';
  c.textBaseline='bottom';c.textAlign='center';
  const text=p.name;
  const width=65;
  const x=p.x-width/2;
  rect(c,x-2,h-2,width+4,10,4,'#101935');
  const fill=width*Math.max(0,Math.min(1,p.hp/(p.target?.maxHp||TANKS[p.kind].hp)));
  rect(c,x,h,fill,6,3,own?'#8bf747':p.target?.team===1?'#48baff':'#ff5350');
  if(fill>4)line(c,x+1.5,h+1.4,x+fill-1.5,h+1.4,1.55,'#ffffff88');
  c.strokeStyle='#142039';c.lineWidth=4;
  c.strokeText(text,p.x,h-4,130);
  c.fillStyle=own?'#edff91':'#fff';
  c.fillText(text,p.x,h-4,130);
  if(own)shape(c,[p.x-7,h-32,p.x+7,h-32,p.x,h-24],'#baff32',outline,2);
}

export function pack(c,x,y,t){
  oval(c,x,y+13,18,7,'#47224642');
  const h=y+Math.sin(t/350+x)*1.6;
  rect(c,x-7,h-17,14,8,2,'#46c987',outline,1.8);
  rect(c,x-16,h-12,32,26,5,'#0dab69','#114b41',2.2);
  rect(c,x-15,h-11,30,21,4,enamel(c,x,h-11,0,22,'#bfff62','#28ec72','#0aba65','#007a5d'));
  for(const u of [-12,12])for(const v of [-7,7])rivet(c,x+u,h+v,1.1);
  rect(c,x-5,h-15,10,2,1,'#163446');
  line(c,x-11,h-9,x+11,h-9,2,'#acffad');
  rect(c,x-3,h-8,6,16,1,'#fff');
  rect(c,x-8,h-3,16,6,1,'#fff');
}
export function shot(c,x,y,k,vx,vy){
  c.save();c.translate(x,y);c.rotate(Math.atan2(vy,vx));
  const color=shotColors[k];
  flare(c,0,0,19,color);
  line(c,-24,0,0,0,1.6,'#fffec8b0');
  if(k===4){
    oval(c,0,0,10,9,'#ff4b1659');
    shape(c,[-23,0,-9,-2,-14,-5,2,-4,6,0,2,4,-14,5,-9,2],'#ff5410','#c13207',1.1);
    oval(c,-2,0,7,3.6,'#ffd737');
    oval(c,1,0,3.8,2.5,'#fffbd0');
    c.restore();return;
  }
  if(k===5){
    line(c,-19,0,2,0,6,'#103c6499');
    line(c,-14,0,2,0,4,color);
    line(c,-5,0,2,0,2,'white');
    c.restore();return;
  }
  const grad=c.createLinearGradient(-40,0,2,0);
  grad.addColorStop(0,color+'00');grad.addColorStop(1,color);
  shape(c,[-40,0,1,-6,1,6],grad);
  oval(c,0,0,10,10,color+'59');
  oval(c,0,0,6.6,5.4,color,k===3?'#4550c4':'#ad5526',1.4);
  oval(c,1,0,4,3.3,'#fff');
  c.restore();
}
