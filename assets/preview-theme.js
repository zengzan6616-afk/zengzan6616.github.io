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
  if (!editing && selected === 'magician') body.dataset.previewSkin = selected;
  else { delete body.dataset.previewSkin; resetArt(); }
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
 root.addEventListener('focusout', event => {
  if (event.relatedTarget && !root.contains(event.relatedTarget)) showPanel(false);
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
