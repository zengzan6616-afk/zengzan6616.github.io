/* Halloween artwork from the supplied reference; projects still come from the live portfolio. */
(() => {
 const home = document.getElementById('hwn-home');
 const works = document.getElementById('hwn-works');
 if (!home || !works) return;
 const body = document.body;
 const gl = document.getElementById('hwn-gl');
 const lamp = document.getElementById('hwn-lamp');
 const rail = document.getElementById('hwn-grid');
 const filters = document.getElementById('hwn-chips');
 const reduce = matchMedia('(prefers-reduced-motion: reduce)');
 const active = () => body.dataset.previewSkin === 'halloween';
 const styles = [
  ['车载暖风机','12V Car Heater','A+','aplus','#ffd2a1','#ff7a1a',0],
  ['护肤主图','Skincare Main','MAIN','main','#e5d4ff','#8a4dff',1],
  ['品牌店铺','Brand Store','STORE','store','#d9ffd0','#46c24a',2],
  ['厨房小家电','Kitchen Appliance','MAIN','main','#ffe0b0','#e05a00',3],
  ['移动端 A+','Mobile A+','MOBILE','ad','#f0c9ff','#b13cff',0],
  ['滤芯副图','Filter Gallery','SUB','sub','#ffd9c2','#ff5a36',1],
  ['万圣节服装','Halloween Costumes','A+','aplus','#ffe8a8','#ff9d00',2],
  ['工具收纳','Tool Storage','SUB','sub','#cfe9ff','#6a7bff',3]
 ];
 let lastPicture = '';
 function draw(button) {
  if (!active() || activeLightbox) return;
  const byId = new Map();
  for (const card of document.querySelectorAll('#grid > .tile.has:not(.empty):not(.hide-removed)')) {
   const id = workIdFromCard(card);
   if (id && card.dataset.removing !== 'true') byId.set(id, card);
  }
  if (!byId.size) {
   toast(lang==='zh'?'暂时没有可抽取的作品图片':'No project images are available yet');
   return;
  }
  if (byId.size > 1) byId.delete(lastPicture);
  const choices = [...byId];
  const [id, card] = choices[Math.floor(Math.random()*choices.length)];
  lastPicture = id;
  lightbox(card, null, button);
 }
 function tLabel(el,zh,en) {
  el.dataset.zh=zh;el.dataset.en=en;el.textContent=lang==='zh'?zh:en;
  return el;
 }
 const cardLabels=new Map();
 const tombstones=styles.concat(styles.slice(0,4)).map(s=>{
  const [zh,en,ix,cat,c1,c2,shape]=s;
  const button=document.createElement('button');button.type='button';button.className='hwn-tile';button.dataset.cat=cat;
  button.style.setProperty('--c1',c1);button.style.setProperty('--c2',c2);
  const face=document.createElement('span');face.className='hwn-face';face.setAttribute('aria-hidden','true');
  const tag=document.createElement('span');tag.className='hwn-ix';tag.textContent=ix;
  const icon=document.createElement('i');icon.className='hwn-sh hwn-s'+shape;
  const name=tLabel(document.createElement('span'),zh,en);name.className='hwn-nm';
  face.append(tag,icon,name);button.append(face);rail.append(button);
  cardLabels.set(button,['随机打开项目图片 · '+zh,'Draw a random project image · '+en]);
  button.addEventListener('click',event=>{if(event.detail===0||performance.now()>dragSuppressedUntil) draw(button)});
  return button;
 });
 const categories=[['all','全部','All'],['main','主图','Main Images'],['sub','副图','Secondary'],['aplus','A+ 页面','A+ Content'],['store','品牌店铺','Brand Store'],['ad','移动端 A+','Mobile A+']];
 for (const [id,zh,en] of categories) {
  const button=tLabel(document.createElement('button'),zh,en);button.type='button';button.className='hwn-chip';button.setAttribute('aria-pressed',String(id==='all'));button.classList.toggle('hwn-on',id==='all');
  button.addEventListener('click',()=>{
   for (const sibling of filters.children) {
    sibling.classList.toggle('hwn-on',sibling===button);sibling.setAttribute('aria-pressed',String(sibling===button));
   }
   for(const tile of tombstones) tile.hidden=id!=='all'&&tile.dataset.cat!==id;
   rail.scrollLeft=0;
  });filters.append(button);
 }
 const prev=document.getElementById('hwn-sp'),next=document.getElementById('hwn-sn');
 const page=d=>rail.scrollBy({left:d*rail.clientWidth*.8,behavior:reduce.matches?'auto':'smooth'});
 prev.addEventListener('click',()=>page(-1));next.addEventListener('click',()=>page(1));
 rail.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();page(e.key==='ArrowLeft'?-1:1)}});
 let drag,dragSuppressedUntil=0;
 rail.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0)drag={id:e.pointerId,x:e.clientX,left:rail.scrollLeft,moving:false}});
 addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.x;
  if(!drag.moving&&Math.abs(dx)>7){
   drag.moving=true;rail.classList.add('hwn-dragging');
   rail.setPointerCapture?.(e.pointerId);
  }
  if(drag.moving)rail.scrollLeft=drag.left-dx;
 });
 function stopDrag(e){if(!drag||e&&e.pointerId!==drag.id)return;if(drag.moving)dragSuppressedUntil=performance.now()+250;drag=null;rail.classList.remove('hwn-dragging')}
 addEventListener('pointerup',stopDrag);addEventListener('pointercancel',stopDrag);addEventListener('blur',()=>stopDrag());
 const ghostSlots=[[12,30,0],[26,70,1],[42,17,2],[70,22,3],[84,62,4],[60,76,5]];
 const ghosts=ghostSlots.map(([x,y,i],k)=>{
  const s=styles[i],el=document.createElement('button');el.type='button';el.className='hwn-gh';
  el.style.setProperty('--c1',s[4]);el.style.setProperty('--c2',s[5]);
  const face=document.createElement('span');face.className='hwn-gf';face.style.display='block';face.setAttribute('aria-hidden','true');
  const letter=document.createElement('span');letter.textContent=s[2];face.append(document.createElement('i'),letter);
  el.append(face);gl.append(el);el.addEventListener('click',()=>draw(el));
  cardLabels.set(el,['抓住幽灵，随机打开作品 '+(k+1),'Catch ghost '+(k+1)+' to draw a work']);
  return {el,x:x/100,y:y/100,ox:0,oy:0,sp:.6+k*.13,ph:k*1.9};
 });
 function labelControls(){
  for (const [el,[zh,en]] of cardLabels) el.setAttribute('aria-label',lang==='zh'?zh:en);
  prev.setAttribute('aria-label',lang==='zh'?'向左浏览墓碑':'Previous tombstones');next.setAttribute('aria-label',lang==='zh'?'向右浏览墓碑':'Next tombstones');
 }
 labelControls();
 document.getElementById('lang').addEventListener('click',labelControls);
 const cv=document.getElementById('hwn-em');
 const ctx=cv.getContext('2d');
 let W=0,H=0,lx=0,ly=0,tx=0,ty=0,last=-9999,frame=0,visible=true,embers=[];
 function size(){
  W=home.clientWidth;H=home.clientHeight;
  if(!W||!H)return;
  if(!lx){lx=tx=W/2;ly=ty=H/2}
  const d=Math.min(devicePixelRatio||1,2);
  if(ctx){
   cv.width=Math.round(W*d);cv.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);
   embers=Array.from({length:Math.round(40+W*H/26000)},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.8+.6,v:Math.random()*22+8,p:Math.random()*6.28,h:Math.random()<.3}));
  }
 }
 function wake(){if(!frame&&active()&&visible&&!document.hidden)frame=requestAnimationFrame(update)}
 function update(now){
  frame=0;
  if(!active()||!visible||!W||!H||document.hidden)return;
  const t=reduce.matches?0:now/1000;
  if(now-last>3500&&!reduce.matches){tx=W*(.5+.4*Math.sin(t*.45));ty=H*(.48+.3*Math.sin(t*.33+1))}
  const ease=reduce.matches?1:.09;
  lx+=(tx-lx)*ease;ly+=(ty-ly)*ease;
  gl.style.setProperty('--lx',lx+'px');gl.style.setProperty('--ly',ly+'px');
  lamp.style.transform='translate('+(lx-180)+'px,'+(ly-180)+'px)';
  ghosts.forEach(g=>{
   const w=g.el.offsetWidth,dx=g.x*W+g.ox-lx,dy=g.y*H+g.oy-ly,d=Math.hypot(dx,dy)||1;
   const push=d<280&&!reduce.matches?(1-d/280)*70:0;
   g.ox+=((dx/d)*push-g.ox)*.06;g.oy+=((dy/d)*push-g.oy)*.06;
   const fx=reduce.matches?0:Math.sin(t*g.sp+g.ph)*14,fy=reduce.matches?0:Math.sin(t*g.sp*.8+g.ph)*18,r=reduce.matches?0:Math.sin(t*g.sp*.7+g.ph)*5;
   g.el.style.transform='translate('+(g.x*W-w/2+g.ox+fx)+'px,'+(g.y*H-w*.65+g.oy+fy)+'px) rotate('+r+'deg)';
  });
  if(ctx){
   ctx.clearRect(0,0,W,H);
   for(const p of embers){
    const y=((p.y-t*p.v)%H+H)%H,x=p.x+Math.sin(t*.6+p.p)*18,a=.35+.5*Math.abs(Math.sin(t*1.4+p.p));
    ctx.fillStyle=p.h?'rgba(190,150,255,'+a*.7+')':'rgba(255,'+(130+p.r*30|0)+',40,'+a+')';
    ctx.beginPath();ctx.arc(x,y,p.r,0,6.28);ctx.fill();
   }
  }
  if(!reduce.matches)wake();
 }
 home.addEventListener('pointermove',e=>{
  const rect=home.getBoundingClientRect();tx=e.clientX-rect.left;ty=e.clientY-rect.top;last=performance.now();wake();
 },{passive:true});
 gl.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))gl.classList.add('hwn-keyboard')});
 gl.addEventListener('focusout',e=>{if(!gl.contains(e.relatedTarget))gl.classList.remove('hwn-keyboard')});
 if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake()}).observe(home);
 addEventListener('resize',()=>{if(active()){size();wake()}});
 document.addEventListener('visibilitychange',wake);
 reduce.addEventListener?.('change',wake);
 function sync(){
  const on=active();
  home.hidden=works.hidden=!on;
  if (!on){stopDrag();cancelAnimationFrame(frame);frame=0;return}
  size();wake();
 }
 new MutationObserver(sync).observe(body,{attributes:true,attributeFilter:['data-preview-skin']});
 sync();
})();
