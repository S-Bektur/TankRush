import test from 'node:test';
import assert from 'node:assert/strict';

class Element{
  children=[];style={};open=false;
  setAttribute(){}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(){this.children=[]}
  showModal(){this.open=true}
  close(){this.open=false}
  find(text){return this.textContent===text?this:this.children.map(n=>n.find(text)).find(Boolean)}
}
const nodes=new Map(),local=new Map();
const get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)};
globalThis.document={getElementById:get,createElement:()=>new Element(),querySelectorAll:()=>[],addEventListener(){}};
globalThis.localStorage={getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)};
const {career}=await import('../client/career.mjs');
const hq=get('hq');
const click=label=>{
  const b=hq.find(label);
  assert.ok(b&&!b.disabled,'Expected enabled button '+label);
  return b.onclick();
};
let cloud,ad,paid=false;
const sdk={
  getPlayer:async()=>({getUniqueID:()=>'pilot',getData:async()=>({}),setData:async data=>{cloud=data.rushV1}}),
  getPayments:async()=>({getCatalog:async()=>[{id:'tankrush_pass_1',price:'99 ЯН'}],getPurchases:async()=>[],
    purchase:async({id})=>{paid=true;return {productID:id}}}),
  adv:{showRewardedVideo:({callbacks})=>{ad=callbacks}}
};
test('Career, cloud, daily claim, ads, cosmetics and season track with a simulated SDK',async()=>{
  await career.platform(sdk,()=>{});
  const me={id:4,kills:10,damage:1700};
  career.finish(me,{opt:{rewardFactor:2},result:{winners:[4],ranked:[4],stats:[[4,{0:[10,2,1700]}]]}});
  get('career').onclick();
  assert.ok(hq.find('Бронза  ·  20 очков'));
  click('Смотреть видео');ad.onClose();
  assert.ok(hq.find('Смотреть видео'));
  click('Смотреть видео');ad.onRewarded();ad.onRewarded();ad.onClose();
  assert.ok(!hq.find('Смотреть видео'));
  click('Командиры');click('Выбрать');assert.equal(career.loadout().commander,1);
  click('Задания');click('Забрать 30');assert.ok(!hq.find('Забрать 30'));
  click('Арсенал');click('Купить');click('Надеть');assert.equal(career.loadout().skin,1);
  click('Пропуск');click('+40 монет');await click('Премиум · 99 ЯН');assert.ok(paid);click('★ +100 монет');
  click('Танки');assert.ok(hq.find('10 уничтожено   •   2 потерь   •   1700 урона'));
  await new Promise(r=>setImmediate(r));
  assert.equal(cloud.coins,230);assert.equal(cloud.xp,110);assert.equal(cloud.wins,1);
  assert.equal(cloud.claimed.length,2);
});
