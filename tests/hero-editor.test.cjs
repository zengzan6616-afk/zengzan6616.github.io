const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function makeCard(side) {
  const classes = new Set(), title = {dataset: {}, textContent: ''};
  return {
    dataset: side ? {heroAdd: side} : {}, isConnected: true, images: [], removed: 0,
    classList: {add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c)},
    querySelector: () => title,
    querySelectorAll() { this.removed++; return []; },
    prepend(image) { this.images.unshift(image); }
  };
}

test('left/right upload controls remain intact while uploaded work is inserted between them', async () => {
  const fn = script.slice(script.indexOf('function readImageFile('), script.indexOf('const workFiles=')) + script.slice(script.indexOf('async function setImg('), script.indexOf('file.onchange='));
  for (const side of ['left', 'right']) {
    const initial = {card: makeCard(), w: {id: 'original'}}, H = [initial], animated = [];
    const context = vm.createContext({
      H, edit: true, lang: 'en', heroItems: {prepend() {}},
      FileReader: class { readAsDataURL() {this.result = 'data:image/png;base64,AA=='; this.onload();} },
      Image: class {set src(value){this.value=value;this.onload?.()} get src(){return this.value}},
      mkHero() {const item = {card: makeCard(), w: {id: 'new'}}; H.push(item); return item;},
      lay() {}, size() {}, ced() {}, scheduleSave() {}, toast() {}, updateMore() {},
      animateHeroEntry: item => animated.push(item)
    });
    vm.runInContext(fn + ';globalThis.upload=setImg;', context);
    const sentinel = makeCard(side);
    await context.upload(sentinel, {type: 'image/png', name: 'portfolio.png'});
    assert.equal(H.length, 2);
    assert.equal(sentinel.dataset.heroAdd, side);
    assert.equal(sentinel.removed, 0);
    const inserted = side === 'left' ? H[0] : H[1];
    assert.equal(inserted.card.images[0].src, 'data:image/png;base64,AA==');
    assert.equal(inserted.card.querySelector().textContent, 'portfolio');
    assert.equal(animated.length, 1);
    await context.upload(sentinel, null);
    assert.equal(H.length, 2);
  }
});

test('replacing an existing picture does not add another card', async () => {
  const fn = script.slice(script.indexOf('function readImageFile('), script.indexOf('const workFiles=')) + script.slice(script.indexOf('async function setImg('), script.indexOf('file.onchange='));
  const card = makeCard(), H = [{card}];
  const context = vm.createContext({H, edit: true, lang: 'en',
    FileReader: class {readAsDataURL() {this.result='data:image/png;base64,BB=='; this.onload();}},
    Image: class {set src(value){this.value=value;this.onload?.()} get src(){return this.value}}, lay() {}, size() {}, ced() {}, scheduleSave() {}, toast() {}, updateMore() {},
    mkHero() {assert.fail('Existing card must be replaced in place');}
  });
  vm.runInContext(fn + ';globalThis.upload=setImg;', context);
  await context.upload(card, {type:'image/png',name:'replacement.png'});
  assert.equal(H.length,1); assert.equal(card.images[0].src,'data:image/png;base64,BB==');
});

test('reordering and cancellation preserve the expected saved order', () => {
  const move = script.slice(script.indexOf('function moveHeroItem('), script.indexOf('function beginHeroDrag('));
  const cancel = script.slice(script.indexOf('function cancelHeroDrag('), script.indexOf("heroItems.addEventListener('pointerdown'"));
  const saved = [], context = vm.createContext({
    matchMedia: () => ({matches:true}), cancelAnimationFrame(){}, clearTimeout(){}, performance:{now:()=>100},
    document:{body:{classList:{remove(){}}}}, lay(){}, ced(){},
    save: order => saved.push(order)
  });
  vm.runInContext(`
    const cl=(value,min,max)=>Math.max(min,Math.min(max,value));
    const H=['a','b','c'].map(id=>({id,w:{getBoundingClientRect:()=>({left:0,top:0}),classList:{remove(){}}}}));
    const heroItems={append(){},hasPointerCapture:()=>false};
    let heroDrag=null,heroDragFrame=0,suppressHeroClickUntil=0,hov=-1;
    function scheduleSave(){save(H.map(item=>item.id))}
    ${move}\n${cancel}
    globalThis.api={moveHeroItem,cancelHeroDrag,H,start(){heroDrag={id:1,item:H[0],original:[...H],started:true,ghost:{remove(){}}}}};
  `, context);
  const {api} = context;
  api.start(); api.moveHeroItem(api.H[0],2); api.cancelHeroDrag(true);
  assert.deepEqual(Array.from(api.H,item=>item.id),['a','b','c']);assert.equal(saved.length,0);
  api.start();api.moveHeroItem(api.H[0],2);api.cancelHeroDrag(false);
  assert.deepEqual(Array.from(saved[0]),['b','c','a']);
});

test('placeholder controls are excluded from persisted works and captions are editable', () => {
  assert.ok(html.includes('hero:(heroDrag?.started?heroDrag.original:H).map(item=>readDraftCard(item.card))'));
  assert.ok(html.includes('<small class="ed caption-tag">'));
  assert.ok(html.includes("if(value.empty&&!value.src&&!value.art)continue"));
  assert.ok(html.includes('top:auto!important'));
});
