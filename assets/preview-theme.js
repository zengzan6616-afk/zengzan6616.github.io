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
 let position = 0, gesture = null, suppressClick = false;
 const reduced = matchMedia('(prefers-reduced-motion:reduce)');
 function arrangeDeck() {
  const cards = [...deck.querySelectorAll('.w:not([hidden])')];
  const count = cards.length;
  controls.hidden = !count;
  if (!count) return;
  const front = ((Math.round(position) % count) + count) % count;
  cards.forEach((card,index) => {
   const angle = (index-position)*360/count;
   const depth = Math.cos(angle*Math.PI/180);
   card.style.setProperty('--ring-angle',angle+'deg');
   card.style.setProperty('--ring-layer',String(Math.round(1000+depth*999)));
   card.toggleAttribute('data-ring-front',index===front);
  });
  controls.querySelector('output').textContent = [front+1,count].map(n=>String(n).padStart(2,'0')).join(' / ');
 }
 function turn(step) {position=Math.round(position)+step; arrangeDeck()}
 controls.firstElementChild.onclick = () => turn(-1);
 controls.lastElementChild.onclick = () => turn(1);
 function releaseGesture() {
  if (!gesture) return;
  const {id} = gesture;
  gesture = null;
  delete deck.dataset.dragging;
  if (deck.hasPointerCapture(id)) deck.releasePointerCapture(id);
  turn(0);
 }
 deck.addEventListener('pointerdown', e => {
  if (body.dataset.previewSkin !== 'magician' || !e.isPrimary || e.button !== 0) return;
  suppressClick = false;
  gesture = {id:e.pointerId,x:e.clientX,y:e.clientY,start:position,drag:false};
 });
 window.addEventListener('pointermove', e => {
  if (!gesture || gesture.id !== e.pointerId) return;
  const dx=e.clientX-gesture.x, dy=e.clientY-gesture.y;
  if (!gesture.drag) {
   if (Math.max(Math.abs(dx),Math.abs(dy))<9) return;
   suppressClick=true;
   if (Math.abs(dy)>=Math.abs(dx)) {releaseGesture(); return}
   gesture.drag=true;
   deck.dataset.dragging='';
   deck.setPointerCapture(e.pointerId);
  }
  position=gesture.start-dx/Math.max(72,Math.min(innerWidth*.24,158));
  arrangeDeck();
 });
 window.addEventListener('pointerup', e => {if (gesture?.id===e.pointerId) releaseGesture()});
 window.addEventListener('pointercancel', e => {if (gesture?.id===e.pointerId) releaseGesture()});
 window.addEventListener('blur',releaseGesture);
 deck.addEventListener('click', e => {
  if (body.dataset.previewSkin==='magician' && suppressClick && e.detail) {
   e.preventDefault(); e.stopImmediatePropagation();
   return;
  }
  // A back-facing tile can hit its wrapper instead of the artwork face.
  if (body.dataset.previewSkin==='magician' && e.target.matches('.w,.hero-motion'))
   e.target.closest('.w').querySelector('.card')?.click();
 },true);
 hero.addEventListener('click', e => {
  if (body.dataset.previewSkin!=='magician' || reduced.matches || !e.detail) return;
  const burst=document.createElement('span');
  burst.className='mag-ring-burst';
  burst.setAttribute('aria-hidden','true');
  burst.style.left=e.clientX+'px'; burst.style.top=e.clientY+'px';
  for (let i=0;i<8;i++) {
   const spark=document.createElement('i');
   const angle=i*Math.PI/4;
   spark.style.setProperty('--spark-x',Math.cos(angle)*(25+i%3*10)+'px');
   spark.style.setProperty('--spark-y',Math.sin(angle)*(25+i%3*10)+'px');
   burst.append(spark);
  }
  body.append(burst);
  setTimeout(()=>burst.remove(),520);
 });
 new MutationObserver(() => {if(body.dataset.previewSkin === 'magician') arrangeDeck()})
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
  if (!editing && selected === 'magician') {body.dataset.previewSkin = selected; arrangeDeck()}
  else if (body.dataset.previewSkin) {
   releaseGesture(); suppressClick = false;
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
