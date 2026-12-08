(() => {
 const root = document.getElementById('previewTheme');
 const toggle = document.getElementById('previewThemeToggle');
 const panel = document.getElementById('previewThemePanel');
 const gate = document.getElementById('gate');
 const choices = [...panel.querySelectorAll('[data-preview-choice]')];
 const body = document.body;
 const hero = document.getElementById('heroFix');
 const reduced = matchMedia('(prefers-reduced-motion:reduce)');
 let selected = 'default';

 function loadVectorFonts() {
  if (document.getElementById('vector-typefaces')) return;
  const link=document.createElement('link');link.id='vector-typefaces';link.rel='stylesheet';
  link.href='./assets/vector-fonts.css?v=portfolio-fonts';
  document.head.append(link);
 }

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
  document.documentElement.toggleAttribute('data-creative-light',skin==='vector');
  if (skin) {
   if (body.dataset.previewSkin !== skin) {
    // The default desktop loop hides its fixed hero below the first screen.
    hero.style.removeProperty('visibility');
    if (skin === 'vector') loadVectorFonts();
    body.dataset.previewSkin = skin;
   }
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
  const y=window.scrollY;
  const anchor=['contact','about','wall'].find(id=>y>=pos(id)-2)||'hero';
  const offset=anchor==='hero'?0:y-pos(anchor);
  const next = choice.dataset.previewChoice;
  const switchesHomeLayout = selected !== next;
  if (switchesHomeLayout) cancelSectionSnap();
  selected = next;
  choices.forEach(option => option.setAttribute('aria-pressed', String(option === choice)));
  syncPreview();
  showPanel(false, true);
  if (switchesHomeLayout) requestAnimationFrame(() => {
   if (selected !== next) return;
   window.scrollTo({top:Math.max(0,pos(anchor)+offset),behavior:'instant'});
   moveSl();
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
 const mode = new MutationObserver(syncPreview);
 mode.observe(body, {attributes:true,attributeFilter:['class']});
 mode.observe(gate, {attributes:true,attributeFilter:['class']});
 syncPreview();
})();
