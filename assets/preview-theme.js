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
 const compactStage=matchMedia('(max-width:980px), (hover:none) and (pointer:coarse)');
 const output = controls.querySelector('output');
 let cards = [], position = 0, gesture = null, travel = null, suppressClick = false;
 let orbitFrame = 0, last = 0, resumeAt = 0, visible = true;
 let drawAccent = null;
 const active = () => body.dataset.previewSkin === 'magician';
 const ownsHome = skin => skin === 'halloween' || skin === 'vector';
 function loadVectorFonts() {
  if (document.getElementById('vector-typefaces')) return;
  const link=document.createElement('link');link.id='vector-typefaces';link.rel='stylesheet';
  link.href='./assets/vector-fonts.css?v=portfolio-fonts';
  document.head.append(link);
 }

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
  const compact=compactStage.matches;
  cards.forEach((card,index)=>{
   const delta=index-position;
   if (compact) {
    const slot=delta-count*Math.round(delta/count);
    card.style.setProperty('--slide-slot',String(slot));
    card.toggleAttribute('data-offstage',Math.abs(slot)>1.6);
   }
   const angle=delta*360/count;
   card.style.setProperty('--ring-angle',angle+'deg');
   const depth=Math.cos(angle*Math.PI/180);
   const layer=String(Math.round(1000+999*depth));
   if(card.style.getPropertyValue('--ring-layer')!==layer)card.style.setProperty('--ring-layer',layer);
   card.style.setProperty('--front-weight',String(Math.max(0,depth)**3));
   card.toggleAttribute('data-ring-front',index===front);
  });
  const label=[front+1,count].map(n=>String(n).padStart(2,'0')).join(' / ');
  if (output.textContent!==label) output.textContent=label;
 }
 function wake() {
  // Compact mode moves only on input; it has no background carousel rotation.
  if (!travel && (compactStage.matches || reduced.matches)) {last=0;return}
  if (!orbitFrame && active() && !document.hidden && visible) orbitFrame=requestAnimationFrame(tick);
 }
 reduced.addEventListener?.('change',()=>{if(active()){if(reduced.matches)clearDrawAccent();last=0;wake()}});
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
  delete deck.dataset.presenting;
  rest();
 }
 function moveTo(to,source=null) {
  deck.toggleAttribute('data-presenting',!!source);
  rest();
  clearDrawAccent();
  const aligned=Math.abs(to-position)<.001;
  const move={from:position,to,source,start:performance.now(),duration:aligned?108:380,accented:false};
  if (reduced.matches || (aligned && !source)) {finishMove(move);return}
  travel=move;
  if (aligned) startDrawAccent(move);
  wake();
 }
 function tick(now) {
  orbitFrame=0;
  if (!active() || document.hidden || !visible) {last=0;return}
  const dt=last?Math.min(now-last,64):0;last=now;
  if (travel) {
   const move=travel, t=reduced.matches?1:Math.min(1,(now-move.start)/move.duration);
   if (t===1) finishMove(move);
   else {
    position=move.from+(move.to-move.from)*(1-(1-t)**3);renderRing();
    if (t>=.63) startDrawAccent(move);
   }
  } else {
   const inOrbitView=!!document.querySelector('.orbit-preview');
   const idle=!compactStage.matches && !reduced.matches && cards.length>1 && !gesture &&
    (inOrbitView || (!hero.querySelector(':focus-visible') && now>=resumeAt)) &&
    !document.querySelector('.lb:not(.orbit-preview),.gate.in,.gal.in') && panel.hidden;
   deck.toggleAttribute('data-orbiting',idle);
   if (idle) {position+=dt/13500;renderRing()}
  }
  wake();
 }
 new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting;
  if (!visible) {clearDrawAccent();delete deck.dataset.presenting;travel=null;delete deck.dataset.orbiting;last=0}
  else wake();
 }).observe(deck);
 document.addEventListener('visibilitychange',()=>{if (document.hidden) {clearDrawAccent();delete deck.dataset.presenting;travel=null;last=0} else rest()});
 const finePointer=matchMedia('(hover:hover) and (pointer:fine)');
 function followPointer(e) {
  if (!active() || !finePointer.matches || reduced.matches || e.pointerType!=='mouse' || gesture || travel?.source) return;
  const card=e.target.closest('.w');
  if (!card || !deck.contains(card)) return;
  const bounds=card.getBoundingClientRect();
  const axis=(at,start,size)=>Math.max(-1,Math.min(1,2*(at-start)/Math.max(1,size)-1));
  card.style.setProperty('--face-yaw',5*axis(e.clientX,bounds.left,bounds.width)+'deg');
  card.style.setProperty('--face-pitch',-4*axis(e.clientY,bounds.top,bounds.height)+'deg');
 }
 deck.addEventListener('pointerover',followPointer);
 deck.addEventListener('pointermove',followPointer);
 hero.addEventListener('focusin',rest);
 hero.addEventListener('focusout',rest);
 const overlays=new MutationObserver(changes=>{
  if (active() && changes.some(change=>[...change.removedNodes].some(n=>n.classList?.contains('lb')&&!n.classList.contains('orbit-preview')))) rest();
 });
 overlays.observe(body,{childList:true});
 controls.firstElementChild.onclick=()=>moveTo(Math.round(travel?.to??position)-1);
 controls.lastElementChild.onclick=()=>moveTo(Math.round(travel?.to??position)+1);
 function releaseGesture() {
  if (!gesture) return;
  const {id,drag,start}=gesture;gesture=null;delete deck.dataset.held;
  if (deck.hasPointerCapture(id)) deck.releasePointerCapture(id);
  if (!drag) {rest();return}
  const distance=position-start;
  const advance=compactStage.matches && Math.abs(distance)>.16;
  moveTo(advance?Math.round(start)+Math.sign(distance):Math.round(position));
 }
 deck.addEventListener('pointerdown',e=>{
  if (!active() || !e.isPrimary || e.button!==0) return;
  suppressClick=false;travel=null;clearDrawAccent();delete deck.dataset.presenting;deck.dataset.held='';rest();
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,start:position,stride:compactStage.matches?(cards[0]?.offsetWidth||innerWidth*.74)+12:Math.max(72,Math.min(innerWidth*.24,158)),drag:false};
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
  const steps=-dx/gesture.stride;
  position=gesture.start+(compactStage.matches?Math.max(-1,Math.min(1,steps)):steps);
  renderRing();
 });
 for (const name of ['pointerup','pointercancel'])
  window.addEventListener(name,e=>{if(gesture?.id===e.pointerId) releaseGesture()});
 window.addEventListener('blur',()=>{releaseGesture();travel=null;clearDrawAccent();delete deck.dataset.presenting;rest()});
 function clearDrawAccent() {
  if (!drawAccent) return;
  clearTimeout(drawAccent.timer);
  drawAccent.lift?.cancel();
  drawAccent.edge.remove();
  drawAccent=null;
 }
 function startDrawAccent(move) {
  if (move.accented || reduced.matches || !move.source?.isConnected || !active()) return;
  move.accented=true;
  const edge=document.createElement('span');
  edge.className='mag-draw-edge';edge.setAttribute('aria-hidden','true');
  move.source.append(edge);
  // Animate individual translation so perspective and the existing hover scale stay intact.
  const lift=move.source.animate?.([{translate:'0 0'},{translate:'0 -6px',offset:.44},{translate:'0 0'}],
   {duration:164,easing:'cubic-bezier(.2,.65,.3,1)'});
  drawAccent={edge,lift,timer:setTimeout(clearDrawAccent,185)};
 }
 function selectArtwork(e) {
  if (!active()) return;
  const wrapper=e.target.closest('.w');
  if (!wrapper && !(suppressClick && e.detail)) return;
  e.preventDefault();e.stopPropagation();
  if ((suppressClick && e.detail) || e.repeat) return;
  const index=cards.indexOf(wrapper);
  if(index<0) return;
  const source=wrapper.querySelector('.card'),count=cards.length;
  const target=index+Math.round((position-index)/count)*count;
  // The nearest card is already presented to the viewer. Square it up synchronously.
  if(Math.round(position)===target) position=target;
  moveTo(target,source);
 }
 deck.addEventListener('click',selectArtwork,true);
 deck.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ') selectArtwork(e)},true);
 compactStage.addEventListener('change',()=>{
  if (!active()) return;
  releaseGesture();travel=null;clearDrawAccent();delete deck.dataset.presenting;
  position=Math.round(position);rest();refreshCards();
 });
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
  const skin = editing || selected === 'default' ? '' : selected;
  if (body.dataset.previewSkin === 'magician' && skin !== 'magician') {
   releaseGesture(); travel=null; clearDrawAccent(); delete deck.dataset.presenting; suppressClick=false;  last=0;
   cancelAnimationFrame(orbitFrame); orbitFrame=0; delete deck.dataset.orbiting;
   deck.querySelectorAll('[data-ring-front]').forEach(card => card.removeAttribute('data-ring-front'));
   resetArt();clearContactGlow();
  }
  if (skin) {
   if (body.dataset.previewSkin !== skin) {
    // The default desktop loop hides its fixed hero below the first screen.
    if (ownsHome(skin)) hero.style.removeProperty('visibility');
    if (skin === 'vector') loadVectorFonts();
    body.dataset.previewSkin = skin;
   }
   if (skin === 'magician') { refreshCards(); wake() }
  } else if (body.dataset.previewSkin) delete body.dataset.previewSkin;
 }
 toggle.addEventListener('click', () => {
  showPanel(panel.hidden);
  if (reduced.matches || !toggle.animate) return;
  toggle.getAnimations().filter(a=>a.id==='theme-jelly').forEach(a=>a.cancel());
  const ripple=toggle.animate([
   {transform:'scale(1)'},{transform:'scale(.86,.93)',offset:.20},
   {transform:'scale(1.12,.91)',offset:.45},{transform:'scale(.97,1.06)',offset:.69},{transform:'scale(1)'}
  ],{duration:480,easing:'ease-out'});
  ripple.id='theme-jelly';
 });
 choices.forEach(choice => choice.addEventListener('click', () => {
  const wasAtHome = window.scrollY < 48;
  const next = choice.dataset.previewChoice;
  const switchesHomeLayout = selected !== next && (ownsHome(selected) || ownsHome(next));
  const wallOffset = switchesHomeLayout ? window.scrollY - pos('wall') : null;
  selected = next;
  choices.forEach(option => option.setAttribute('aria-pressed', String(option === choice)));
  syncPreview();
  showPanel(false, true);
  if (switchesHomeLayout && (wasAtHome || wallOffset >= -4)) requestAnimationFrame(() => {
   if (selected === next) window.scrollTo({top:wasAtHome ? 0 : pos('wall') + wallOffset,behavior:'instant'});
  });
 }));
 root.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) {
   event.preventDefault();
   event.stopPropagation();
   showPanel(false, true);
  }
 });
 root.addEventListener('focusout',event=>{
  const target=event.relatedTarget;
  if (!panel.hidden && target && !root.contains(target) && !target.closest?.('.gate:not(.in)')) showPanel(false);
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
 const contact=document.getElementById('contact');
 let contactFrame=0, contactLightX='50%', contactLightY='45%';
 const clearContactGlow=()=>{
  if(contactFrame)cancelAnimationFrame(contactFrame);
  contactFrame=0;
  delete contact.dataset.magicianGlow;
 };
 contact.addEventListener('pointermove',e=>{
  if(!active()||!parallax.matches||e.pointerType!=='mouse')return;
  const bounds=contact.getBoundingClientRect();
  if(!bounds.width||!bounds.height)return;
  contactLightX=((e.clientX-bounds.left)/bounds.width*100).toFixed(1)+'%';
  contactLightY=((e.clientY-bounds.top)/bounds.height*100).toFixed(1)+'%';
  if(!contactFrame)contactFrame=requestAnimationFrame(()=>{
   contactFrame=0;
   contact.style.setProperty('--contact-light-x',contactLightX);
   contact.style.setProperty('--contact-light-y',contactLightY);
   contact.dataset.magicianGlow='';
  });
 },{passive:true});
 contact.addEventListener('pointerleave',clearContactGlow,{passive:true});
 window.addEventListener('blur',clearContactGlow);
 if(parallax.addEventListener)parallax.addEventListener('change',clearContactGlow);
 const mode = new MutationObserver(syncPreview);
 mode.observe(body, {attributes:true,attributeFilter:['class']});
 mode.observe(gate, {attributes:true,attributeFilter:['class']});
 syncPreview();
})();


/* Magician 2.0 — pointer light, shuffle control and the first-touch hint. */
(() => {
 const body = document.body;
 const hero = document.getElementById('heroFix');
 if (!hero) return;
 const deck = hero.querySelector('.hero-items');
 const controls = hero.querySelector('.mag-deck-controls');
 const fine = matchMedia('(hover:hover) and (pointer:fine)');
 const reduced = matchMedia('(prefers-reduced-motion:reduce)');
 const active = () => body.dataset.previewSkin === 'magician';

 let frame = 0, lastX = 0, lastY = 0;
 hero.addEventListener('pointermove', event => {
  if (!active() || !fine.matches || event.pointerType !== 'mouse') return;
  const bounds = hero.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  lastX = event.clientX - bounds.left;
  lastY = event.clientY - bounds.top;
  if (frame) return;
  frame = requestAnimationFrame(() => {
   frame = 0;
   hero.style.setProperty('--mag-mx', lastX.toFixed(1) + 'px');
   hero.style.setProperty('--mag-my', lastY.toFixed(1) + 'px');
   hero.dataset.pointer = '';
  });
 }, {passive:true});
 const dim = () => {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  hero.style.removeProperty('--mag-mx');
  hero.style.removeProperty('--mag-my');
  delete hero.dataset.pointer;
 };
 hero.addEventListener('pointerleave', dim, {passive:true});
 window.addEventListener('blur', dim);

 if (controls) {
  const nextButton = controls.lastElementChild;
  const shuffle = document.createElement('button');
  shuffle.type = 'button';
  shuffle.className = 'mag-shuffle';
  shuffle.setAttribute('aria-label', '洗牌 / Shuffle');
  shuffle.innerHTML = '<span aria-hidden="true">✦</span>';
  shuffle.addEventListener('click', () => {
   if (!active()) return;
   if (!reduced.matches) {
    hero.dataset.shuffling = '';
    clearTimeout(shuffle.timer);
    shuffle.timer = setTimeout(() => delete hero.dataset.shuffling, 980);
   }
   if (nextButton?.isConnected) nextButton.click();
  });
  controls.append(shuffle);
 }

 if (deck) {
  deck.addEventListener('pointerdown', () => { hero.dataset.touched = ''; }, {passive:true, once:true});
 }

 const hint = document.createElement('p');
 hint.className = 'mag-hint';
 hint.setAttribute('aria-hidden', 'true');
 hint.innerHTML = '<span data-en="Drag to spin · Click to draw">拖动转牌 · 点击抽牌</span>';
 hero.append(hint);

 const contact = document.getElementById('contact');
 if (contact) {
  const head = document.createElement('div');
  head.className = 'mag-contact-head';
  head.innerHTML = '<small data-en="GET IN TOUCH">GET IN TOUCH</small>' +
   '<h2>联系我<span data-en=" · Contact"></span></h2>' +
   '<p data-en="Draw a card and take my contact details.">抽一张牌，带走我的联系方式</p>';
  contact.prepend(head);

  const foot = document.createElement('p');
  foot.className = 'mag-contact-foot';
  foot.innerHTML = '<i></i><span data-en="zengzan · Amazon Visual Designer">zengzan · 亚马逊视觉设计师</span><i></i>';
  contact.append(foot);
  [head, foot, hint].forEach(root => {
   root.querySelectorAll('[data-en]').forEach(label => {
    label.dataset.zh = label.innerHTML;
    if (lang === 'en') label.innerHTML = label.dataset.en;
   });
  });
 }
})();
