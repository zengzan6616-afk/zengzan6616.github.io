(() => {
 const root = document.getElementById('previewTheme');
 const toggle = document.getElementById('previewThemeToggle');
 const panel = document.getElementById('previewThemePanel');
 const gate = document.getElementById('gate');
 const choices = [...panel.querySelectorAll('[data-preview-choice]')];
 const body = document.body;
 const art = document.getElementById('magicianArt');
 const hero = document.getElementById('heroFix');
 const parallax = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
 let frame = 0, offsetX = 0, offsetY = 0;
 let selected = 'default';

 const controls = hero.querySelector('.mag-deck-controls');
 const deck = hero.querySelector('.hero-items');
 const reduced = matchMedia('(prefers-reduced-motion:reduce)');
 const output = controls.querySelector('output');
 let cards = [], position = 0, gesture = null, travel = null, suppressClick = false;
 let orbitFrame = 0, last = 0, resumeAt = 0, visible = true, hovered = false;
 const active = () => body.dataset.previewSkin === 'magician';
 function refreshCards() {
  cards = [...deck.querySelectorAll('.w:not([hidden])')];
  cards.forEach((card,index)=>card.style.setProperty('--bob-delay',(-index*.85)+'s'));
  controls.hidden = !cards.length;
  renderRing();
 }
 function renderRing() {
  const count=cards.length;
  if (!count) return;
  const front=((Math.round(position)%count)+count)%count;
  cards.forEach((card,index)=>{
   const angle=(index-position)*360/count;
   card.style.setProperty('--ring-angle',angle+'deg');
   card.style.setProperty('--ring-layer',String(Math.round(1000+999*Math.cos(angle*Math.PI/180))));
   card.toggleAttribute('data-ring-front',index===front);
  });
  const label=[front+1,count].map(n=>String(n).padStart(2,'0')).join(' / ');
  if (output.textContent!==label) output.textContent=label;
 }
 function wake() {
  if (!orbitFrame && active() && !document.hidden && visible) orbitFrame=requestAnimationFrame(tick);
 }
 function rest() {
  resumeAt=performance.now()+1050;
  delete deck.dataset.orbiting;
  wake();
 }
 function finishMove(move) {
  position=move.to;
  travel=null;
  renderRing();
  if (move.source?.isConnected && deck.contains(move.source) && !document.querySelector('.lb'))
   lightbox(move.source);
  rest();
 }
 function moveTo(to,source=null) {
  rest();
  const move={from:position,to,source,start:performance.now()};
  if (reduced.matches || Math.abs(to-position)<.001) {finishMove(move);return}
  travel=move;
  wake();
 }
 function tick(now) {
  orbitFrame=0;
  if (!active() || document.hidden || !visible) {last=0;return}
  const dt=last?Math.min(now-last,64):0;last=now;
  if (travel) {
   const move=travel, t=reduced.matches?1:Math.min(1,(now-move.start)/380);
   if (t===1) finishMove(move);
   else {position=move.from+(move.to-move.from)*(1-(1-t)**3);renderRing()}
  } else {
   const idle=!reduced.matches && cards.length>1 && !hovered && !gesture && !hero.querySelector(':focus-visible') &&
    !document.querySelector('.lb,.gate.in,.gal.in') && panel.hidden && now>=resumeAt;
   deck.toggleAttribute('data-orbiting',idle);
   if (idle) {position+=dt/13500;renderRing()}
  }
  wake();
 }
 new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting;
  if (!visible) {travel=null;delete deck.dataset.orbiting;last=0}
  else wake();
 }).observe(deck);
 document.addEventListener('visibilitychange',()=>{if (document.hidden) {travel=null;last=0} else rest()});
 for (const zone of [deck,controls]) {
  zone.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hovered=true;rest()}});
  zone.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){hovered=false;rest()}});
 }
 hero.addEventListener('focusin',rest);
 hero.addEventListener('focusout',rest);
 const overlays=new MutationObserver(changes=>{
  if (active() && changes.some(change=>[...change.removedNodes].some(n=>n.classList?.contains('lb')))) rest();
 });
 overlays.observe(body,{childList:true});
 controls.firstElementChild.onclick=()=>moveTo(Math.round(travel?.to??position)-1);
 controls.lastElementChild.onclick=()=>moveTo(Math.round(travel?.to??position)+1);
 function releaseGesture() {
  if (!gesture) return;
  const {id,drag}=gesture;gesture=null;
  if (deck.hasPointerCapture(id)) deck.releasePointerCapture(id);
  if (drag) moveTo(Math.round(position)); else rest();
 }
 deck.addEventListener('pointerdown',e=>{
  if (!active() || !e.isPrimary || e.button!==0) return;
  suppressClick=false;travel=null;rest();
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,start:position,drag:false};
 });
 window.addEventListener('pointermove',e=>{
  if (gesture?.id!==e.pointerId) return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if (!gesture.drag) {
   if (Math.max(Math.abs(dx),Math.abs(dy))<9) return;
   suppressClick=true;
   if (Math.abs(dy)>=Math.abs(dx)) {releaseGesture();return}
   gesture.drag=true;deck.setPointerCapture(e.pointerId);
  }
  position=gesture.start-dx/Math.max(72,Math.min(innerWidth*.24,158));renderRing();
 });
 for (const name of ['pointerup','pointercancel'])
  window.addEventListener(name,e=>{if(gesture?.id===e.pointerId) releaseGesture()});
 window.addEventListener('blur',()=>{hovered=false;releaseGesture();travel=null;rest()});
 function sparkle(source,e) {
  if (reduced.matches || !e.detail) return;
  const r=source.getBoundingClientRect();
  const x=Math.max(r.left,Math.min(e.clientX,r.right)), y=Math.max(r.top,Math.min(e.clientY,r.bottom));
  const distances=[x-r.left,r.right-x,y-r.top,r.bottom-y];
  const side=distances.indexOf(Math.min(...distances));
  const burst=document.createElement('span');
  burst.className='mag-ring-burst';burst.setAttribute('aria-hidden','true');
  burst.style.left=(side===0?r.left:side===1?r.right:x)+'px';
  burst.style.top=(side===2?r.top:side===3?r.bottom:y)+'px';
  for(let i=0;i<5;i++){
   const spark=document.createElement('i'),a=i*2*Math.PI/5;
   spark.style.setProperty('--spark-x',Math.cos(a)*16+'px');
   spark.style.setProperty('--spark-y',Math.sin(a)*16+'px');burst.append(spark);
  }
  body.append(burst);setTimeout(()=>burst.remove(),380);
 }
 function selectArtwork(e) {
  if (!active()) return;
  const wrapper=e.target.closest('.w');
  if (!wrapper && !(suppressClick && e.detail)) return;
  e.preventDefault();e.stopPropagation();
  if (suppressClick && e.detail) return;
  const index=cards.indexOf(wrapper);
  if(index<0) return;
  const source=wrapper.querySelector('.card'),count=cards.length;
  const target=index+Math.round((position-index)/count)*count;
  sparkle(source,e);
  // The nearest card is already presented to the viewer. Square it up synchronously.
  if(Math.round(position)===target) position=target;
  moveTo(target,source);
 }
 deck.addEventListener('click',selectArtwork,true);
 deck.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ') selectArtwork(e)},true);
 new MutationObserver(()=>{if(active()) refreshCards()})
  .observe(deck,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 function showPanel(open, returnFocus = false) {
  panel.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
  if (open) choices.find(choice => choice.dataset.previewChoice === selected).focus({preventScroll:true});
  else if (returnFocus) toggle.focus({preventScroll:true});
 }
 function syncPreview() {
  const editing = body.classList.contains('edit');
  root.hidden = body.classList.contains('starting') || editing || gate.classList.contains('in');
  if (root.hidden) showPanel(false);
  if (!editing && selected === 'magician') {body.dataset.previewSkin = selected; refreshCards(); wake()}
  else if (body.dataset.previewSkin) {
   releaseGesture(); travel=null; suppressClick=false; hovered=false; last=0;
   cancelAnimationFrame(orbitFrame); orbitFrame=0; delete deck.dataset.orbiting;
   delete body.dataset.previewSkin;
   deck.querySelectorAll('[data-ring-front]').forEach(card => card.removeAttribute('data-ring-front'));
   resetArt();
  }
 }
 toggle.addEventListener('click', () => showPanel(panel.hidden));
 choices.forEach(choice => choice.addEventListener('click', () => {
  selected = choice.dataset.previewChoice;
  choices.forEach(option => option.setAttribute('aria-pressed', String(option === choice)));
  syncPreview();
  showPanel(false, true);
 }));
 root.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) {
   event.preventDefault();
   event.stopPropagation();
   showPanel(false, true);
  }
 });
 document.addEventListener('pointerdown', event => {
  if (!panel.hidden && !root.contains(event.target)) showPanel(false);
 }, {passive:true});
 function resetArt() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  art.style.removeProperty('--mag-x');
  art.style.removeProperty('--mag-y');
 }
 hero.addEventListener('pointermove', event => {
  if (body.dataset.previewSkin !== 'magician' || !parallax.matches || event.pointerType !== 'mouse') return;
  const bounds = hero.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  offsetX = 24 * ((event.clientX - bounds.left) / bounds.width - .5);
  offsetY = 18 * ((event.clientY - bounds.top) / bounds.height - .5);
  if (frame) return;
  frame = requestAnimationFrame(() => {
   frame = 0;
   art.style.setProperty('--mag-x', offsetX.toFixed(1) + 'px');
   art.style.setProperty('--mag-y', offsetY.toFixed(1) + 'px');
  });
 }, {passive:true});
 hero.addEventListener('pointerleave', resetArt, {passive:true});
 window.addEventListener('blur', resetArt);
 if (parallax.addEventListener) parallax.addEventListener('change', resetArt);
 else if (parallax.addListener) parallax.addListener(resetArt);
 const mode = new MutationObserver(syncPreview);
 mode.observe(body, {attributes:true,attributeFilter:['class']});
 mode.observe(gate, {attributes:true,attributeFilter:['class']});
 syncPreview();
})();
