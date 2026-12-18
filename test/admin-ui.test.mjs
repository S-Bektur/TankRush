import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import config from '../shared/settings.json' with {type:'json'};
const nodes={};
class E{
 constructor(tag){this.tag=tag;this.style={};this.children=[];this.classList={toggle(){}}}
 set id(v){nodes['#'+v]=this}
 setAttribute(k,v){this[k]=v}
 append(n){this.children.push(n)}
 add(n){this.append(n)}
 replaceChildren(){this.children=[]}
 find(s){return this.all().find(x=>x.textContent===s)}
 all(){return [this,...this.children.flatMap(x=>x.all())]}
}
const doc={querySelector:s=>nodes[s]??=new E(s),createElement:tag=>new E(tag)};
const ctx={document:doc,Option:E,window:{addEventListener(){}},structuredClone,confirm:()=>true,config,
fetch:async(_,req)=>({ok:true,json:async()=>({config:JSON.parse(req.body).config||config,revision:1,online:0,rooms:[],blocked:[],event:{},log:[]})})};
vm.createContext(ctx);
const run=s=>vm.runInContext(s,ctx);
run(fs.readFileSync(new URL('../server/admin.js',import.meta.url),'utf8'));
test('Admin editor validates numeric bounds and preserves drafts across sections and refresh',async()=>{
 await run("call('state')");
 assert.equal(run('validate(config,config)'),'');
 assert.equal(run('dirty'),false);
 for(let t of ['Игра','Танки','Режимы','Карты','Сервер','Танки'])nodes.nav.find(t).onclick();
 for(const name of Object.keys(config.Танки)){
   assert(nodes['#list'].find(name));
   run('selected='+JSON.stringify(name)+';renderTank()');
   assert.equal(nodes['#details'].all().filter(x=>x.type==='number').length,Object.keys(config.Танки[name]).length-2+Object.keys(config.Ультимейты[name]).length);
 }
 run("selected='Шторм';renderTank()");
 const hp=nodes['#details'].find('Броня');
 const field=nodes['#details'].all().find(x=>x.children.includes(hp)).children[1];
 field.valueAsNumber=0;field.oninput();assert(nodes['#save'].disabled);
 field.valueAsNumber=200;field.oninput();assert(!nodes['#save'].disabled);
 nodes['#search'].value='шторм';nodes['#search'].oninput();assert.equal(nodes['#list'].children.length,1);
 nodes.nav.find('Режимы').onclick();nodes['#editor'].find('Лёгкий').onclick();
 assert.equal(run('Object.values(draft[classes])[0].length'),2);
 await run("call('state')");assert.equal(run('draft.Танки.Шторм.Броня'),200);
 nodes['#reset'].onclick();assert.equal(run('dirty'),false);
 nodes.nav.find('Карты').onclick();
 const toggle=nodes['#editor'].all().find(x=>x.type==='checkbox');toggle.checked=false;toggle.onchange();
 await run("call('balance',{config:draft,revision})");assert.equal(run('dirty'),false);
 assert.equal(run('Object.values(base.Карты)[0]'),false);
});
