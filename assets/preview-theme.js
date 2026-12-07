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
 let front = 0, direction = 1, gesture = null, flight = null, suppressClick = false;
 const reduced = matchMedia('(prefers-reduced-motion:reduce)');
 const cardsInDeck = () => [...deck.querySelectorAll('.w:not([hidden])')];
 const poses = [[0,0,-3,1],[24,10,7,.96],[-22,18,-9,.92],[20,25,11,.88],[0,31,-4,.84]];
 function arrangeDeck(step = 0) {
  const cards = cardsInDeck();
  if (!cards.length) {controls.hidden = true; return}
  controls.hidden = false;
  front = (front + step + cards.length) % cards.length;
  cards.forEach((card,index) => {
   const rank = ((index - front)*direction + cards.length) % cards.length;
   card.inert = rank !== 0;
   const [x,y,angle,scale] = poses[Math.min(rank,poses.length-1)];
   card.style.setProperty('--deck-pose', `translate(${x}%,${y}%) rotate(${angle}deg) scale(${scale})`);
   card.style.setProperty('--deck-layer', String(cards.length-rank));
   card.style.setProperty('--deck-visibility', rank < poses.length ? 'visible' : 'hidden');
  });
  controls.querySelector('output').textContent = [front+1,cards.length].map(n=>String(n).padStart(2,'0')).join(' / ');
 }
 function releaseGesture() {
  if (!gesture) return;
  const {card,id} = gesture;
  gesture = null;
  if (card.hasPointerCapture(id)) card.releasePointerCapture(id);
  card.style.removeProperty('translate');
  card.style.removeProperty('rotate');
 }
 function finishFlight() {
  if (!flight) return;
  const {card,animation} = flight;
  flight = null;
  animation.cancel();
  card.classList.remove('deck-flying');
  card.style.removeProperty('--flight-pose');
 }
 function discard(step, dx = 0, dy = 0) {
  const cards = cardsInDeck();
  if (flight || cards.length < 2) return;
  const card = cards[front];
  direction = step;
  if (!reduced.matches) {
   card.style.setProperty('--flight-pose', getComputedStyle(card).transform);
   card.classList.add('deck-flying');
   const animation = card.animate([
    {translate:dx+'px '+dy+'px', rotate:(dx*.05)+'deg', opacity:1},
    {translate:(-step*innerWidth)+'px -32px', rotate:(-step*32)+'deg', opacity:0}
   ],{duration:320,easing:'cubic-bezier(.4,0,.8,.5)',fill:'both'});
   flight = {card,animation};
   animation.onfinish = finishFlight;
  }
  arrangeDeck(step);
 }
 controls.firstElementChild.onclick = () => discard(-1);
 controls.lastElementChild.onclick = () => discard(1);
 deck.addEventListener('pointerdown', e => {
  if (body.dataset.previewSkin !== 'magician' || !e.isPrimary || e.button !== 0) return;
  suppressClick = false;
  const card = e.target.closest('.w');
  if (!card || card.inert || flight) return;
  gesture = {card,id:e.pointerId,x:e.clientX,y:e.clientY,drag:false};
 });
 window.addEventListener('pointermove', e => {
  if (!gesture || gesture.id !== e.pointerId) return;
  const dx = e.clientX-gesture.x, dy = e.clientY-gesture.y;
  if (!gesture.drag) {
   if (Math.max(Math.abs(dx),Math.abs(dy)) < 9) return;
   suppressClick = true;
   if (Math.abs(dy) >= Math.abs(dx)) {releaseGesture(); return}
   gesture.drag = true;
   gesture.card.setPointerCapture(e.pointerId);
  }
  gesture.card.style.translate = dx+'px '+(dy*.4)+'px';
  gesture.card.style.rotate = dx*.05+'deg';
 });
 window.addEventListener('pointerup', e => {
  if (!gesture || gesture.id !== e.pointerId) return;
  const dx = e.clientX-gesture.x, dy = e.clientY-gesture.y;
  const commit = gesture.drag && Math.abs(dx)>Math.min(65,gesture.card.offsetWidth*.23);
  releaseGesture();
  if (commit) discard(dx<0?1:-1, dx, dy*.4);
 });
 window.addEventListener('pointercancel', e => {if (gesture?.id===e.pointerId) releaseGesture()});
 window.addEventListener('blur', releaseGesture);
 deck.addEventListener('click', e => {
  if (body.dataset.previewSkin==='magician' && (flight || (suppressClick && e.detail))) {
   e.preventDefault(); e.stopImmediatePropagation();
  }
 },true);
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
   releaseGesture(); finishFlight(); suppressClick = false;
   delete body.dataset.previewSkin;
   deck.querySelectorAll('.w[inert]').forEach(card => {card.inert = false});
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
