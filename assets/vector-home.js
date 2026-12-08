/* Capsule machine: presentation only. Native portfolio tiles and viewer stay the source of truth. */
(() => {
  const root = document.getElementById('vector-home');
  const source = document.getElementById('grid');
  if (!root || !source) return;
  const find = id => root.querySelector('#vh-' + id);
  const knob = find('kn'), tray = find('tray'), shelf = find('grid');
  const remaining = find('cn'), count = find('cnt'), done = find('done');
  const status = root.querySelector('.vh-status'), hint = find('hint'), again = find('again');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const colors = ['#ff6b57','#ffc93c','#4ade9f','#5b8def','#b28dff','#ff8fb8'];
  const en = () => document.documentElement.lang.toLowerCase().startsWith('en');
  const local = (zh, english) => en() ? english : zh;
  const active = () => document.body.dataset.previewSkin === 'vector' && !root.closest('[hidden]');
  const STEP = 2 * Math.PI;
  let visible = false, entries = [], slots = [], pending = -1, angle = 0, phase = 'idle';
  let drag = null, suppressClick = false, turn = null, frame = 0, previous = 0, stir = 0;
  let openingTimer = 0, shelfDirty = true;

  function setAngle(value) {
    angle = value;
    knob.style.setProperty('--vh-turn', value + 'rad');
  }

  function works() {
    const unique = new Map();
    for (const tile of source.children) {
      const image = tile.matches('.tile:not(.empty)') && tile.querySelector('img.pic');
      if (!image) continue;
      const key = image.dataset.full || image.getAttribute('src');
      if (!key || unique.has(key)) continue;
      unique.set(key, { key, tile, image });
    }
    return unique;
  }

  function view(entry, trigger) {
    if (!active() || typeof lightbox !== 'function') return;
    // Re-resolve deleted/reordered DOM cards instead of using a stale clone or URL.
    const card = works().get(entry.key)?.tile;
    if (card) lightbox(card, null, trigger);
  }

  function buildSlots() {
    shelf.replaceChildren();
    slots = entries.map((entry, i) => {
      const position = String(i + 1).padStart(2, '0');
      const placeholder = document.createElement('div');
      placeholder.className = 'vh-sp'; placeholder.textContent = position;
      placeholder.setAttribute('aria-hidden', 'true');
      shelf.append(placeholder);
      return { entry, position, el: placeholder, collected: false };
    });
  }

  function refreshLabels() {
    const collected = slots.filter(slot => slot.collected).length;
    const left = slots.length - collected;
    remaining.innerHTML = local('还剩', 'LEFT') + '<br>' + left;
    count.textContent = collected + ' / ' + slots.length;
    done.classList.toggle('vh-on', slots.length > 0 && !left);
    knob.setAttribute('aria-disabled', String(!left || phase !== 'idle'));
    for (const slot of slots) {
      if (slot.collected) slot.el.setAttribute('aria-label', local('查看作品 ', 'View work ') + slot.position);
    }
    tray.querySelector('.vh-cap')?.setAttribute('aria-label', local('打开胶囊作品', 'Open capsule artwork'));
    const tap = tray.querySelector('.vh-tap');
    if (tap) tap.textContent = local('点开它 ↑', 'TAP TO OPEN ↑');
  }

  function reset() {
    clearTimeout(openingTimer); openingTimer = 0;
    phase = 'idle'; pending = -1; drag = null; turn = null; setAngle(0);
    tray.replaceChildren(); hint.style.removeProperty('visibility');
    const candidates = [...works().values()];
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    entries = candidates.slice(0, 8);
    shelfDirty = !entries.length;
    buildSlots(); refreshLabels(); resetBalls(); draw();
  }

  function collect(slot, cap) {
    if (!active() || phase !== 'capsule') return;
    phase = 'opening'; cap.classList.add('vh-open');
    cap.querySelector('.vh-tap')?.remove();
    const finish = () => {
      openingTimer = 0;
      if (!active()) { phase = 'capsule'; cap.classList.remove('vh-open'); return; }
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'vh-sp vh-on';
      const thumb = document.createElement('img');
      thumb.alt = ''; thumb.decoding = 'async'; thumb.draggable = false;
      const fresh = works().get(slot.entry.key);
      const image = fresh?.image || slot.entry.image;
      const shelfThumb = typeof workThumb === 'function' && workThumb(slot.entry.key, 480);
      if (shelfThumb) thumb.addEventListener('error', () => { thumb.src = slot.entry.key; }, {once:true});
      thumb.src = shelfThumb || image.currentSrc || image.getAttribute('src') || slot.entry.key;
      if (!shelfThumb && image.dataset.full && image.getAttribute('srcset') && !image.currentSrc) {
        thumb.srcset = image.getAttribute('srcset');
        thumb.sizes = '85px';
      }
      const number = document.createElement('b'); number.textContent = slot.position;
      button.append(thumb, number);
      button.addEventListener('click', () => view(slot.entry, button));
      slot.el.replaceWith(button); slot.el = button; slot.collected = true;
      pending = -1; phase = 'idle';
      tray.replaceChildren(); refreshLabels();
      status.textContent = local('作品 ' + slot.position + ' 已收藏', 'Work ' + slot.position + ' collected');
      button.focus({ preventScroll: true });
      view(slot.entry, button);
    };
    if (motion.matches) finish();
    else openingTimer = setTimeout(finish, 330);
  }

  function dispense() {
    const available = slots.map((slot, i) => slot.collected ? -1 : i).filter(i => i >= 0);
    if (!available.length) { phase = 'idle'; refreshLabels(); return; }
    pending = available[Math.floor(Math.random() * available.length)];
    phase = 'capsule'; setAngle(0); hint.style.visibility = 'hidden';
    const cap = document.createElement('button');
    cap.type = 'button'; cap.className = 'vh-cap';
    cap.style.setProperty('--c1', colors[pending % colors.length]);
    const upper = document.createElement('i'), lower = document.createElement('i'), tap = document.createElement('span');
    upper.className = 'vh-t'; lower.className = 'vh-b'; tap.className = 'vh-tap';
    for (const el of [upper, lower, tap]) el.setAttribute('aria-hidden', 'true');
    cap.append(upper, lower, tap); tray.replaceChildren(cap); refreshLabels();
    cap.addEventListener('click', () => collect(slots[pending], cap));
    status.textContent = local('胶囊已落下，可以打开了', 'Capsule ready to open');
    if (document.activeElement === knob || matchMedia('(pointer:fine)').matches) cap.focus({preventScroll:true});
  }

  const canTurn = () => active() && phase === 'idle' && slots.some(slot => !slot.collected);
  function autoTurn() {
    if (!canTurn()) return;
    if (motion.matches || !visible || document.hidden) { dispense(); return; }
    phase = 'turning'; refreshLabels();
    turn = { start: performance.now(), from: angle, distance: STEP, duration: 750, dispense: true };
    stir = Math.max(stir, .7); schedule();
  }
  knob.addEventListener('click', e => {
    if (suppressClick && e.detail !== 0) { suppressClick = false; return; }
    autoTurn();
  });
  knob.addEventListener('pointerdown', e => {
    suppressClick = false;
    if (!e.isPrimary || e.button !== 0 || !canTurn()) return;
    if (turn) { turn = null; setAngle(0); }
    const rect = knob.getBoundingClientRect(), x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    drag = { id: e.pointerId, x, y, last: Math.atan2(e.clientY - y, e.clientX - x), acc: 0, moved: false };
    knob.setPointerCapture?.(e.pointerId);
  });
  knob.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId || !canTurn()) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return;
    const next = Math.atan2(e.clientY - drag.y, e.clientX - drag.x);
    const d = (next - drag.last + 3 * Math.PI) % STEP - Math.PI;
    drag.last = next; drag.acc = Math.max(0, drag.acc + d);
    if (Math.abs(d) > .04) drag.moved = true;
    setAngle(drag.acc);
    if (!motion.matches && drag.moved) { stir = Math.min(1.4, stir + Math.abs(d)); schedule(); }
    if (drag.acc > 5.6) { suppressClick = true; drag = null; dispense(); }
  });
  function endDrag(e) {
    if (drag?.id !== e.pointerId) return;
    suppressClick = drag.moved || e.type !== 'pointerup';
    if (drag.moved && !motion.matches && visible) {
      turn = { start: performance.now(), from: angle, distance: -angle, duration: 240, dispense: false };
      schedule();
    } else setAngle(0);
    drag = null;
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) knob.addEventListener(event, endDrag);
  again.addEventListener('click', () => { reset(); knob.focus({preventScroll:true}); });

  const cv = find('gb');
  const ctx = cv.getContext('2d');
  const S = 290, C = S / 2, R = 135;
  let balls = [];
  const startingBalls = [[61,177],[101,170],[145,164],[189,171],[229,178],[84,210],[128,205],[171,207],[214,213],[112,246],[157,247]];
  function resetBalls() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = cv.height = S * dpr;
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    balls = startingBalls.map(([x,y],i) => ({ x,y,r:21,a:(i % 4 - 1.5)*.33,vx:0,vy:0,color:colors[i % colors.length] }));
  }
  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, S, S);
    for (const b of balls) {
      ctx.save(); ctx.translate(b.x,b.y); ctx.rotate(b.a);
      ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0, 0, b.r, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fffdf8'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI); ctx.fill();
      ctx.strokeStyle = '#1d1a2b'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, STEP); ctx.moveTo(-b.r, 0); ctx.lineTo(b.r, 0); ctx.stroke();
      ctx.fillStyle = '#fffc'; ctx.beginPath(); ctx.arc(-8, -10, 3, 0, STEP); ctx.fill(); ctx.restore();
    }
  }
  function step(dt) {
    for (const b of balls) {
      b.vx = (b.vx + (-(b.y-C)*6 + Math.random()*260-130)*stir*dt)*.985;
      b.vy += (1050+((b.x-C)*6-600)*stir)*dt;
      b.x += b.vx*dt; b.y += b.vy*dt; b.a += b.vx*dt*.025;
      const x = b.x-C, y = b.y-C, d = Math.hypot(x, y);
      if (d+b.r > R) {
        const nx = x/d, ny = y/d, v = b.vx*nx+b.vy*ny;
        b.x = C+nx*(R-b.r); b.y = C+ny*(R-b.r);
        if (v > 0) { b.vx -= 1.5*v*nx; b.vy -= 1.5*v*ny; }
      }
    }
    for (let i=0; i<balls.length; i++) for (let j=i+1; j<balls.length; j++) {
      const a = balls[i], b = balls[j], x = b.x-a.x, y=b.y-a.y, d=Math.hypot(x,y);
      if (!d || d >= a.r+b.r) continue;
      const nx=x/d, ny=y/d, move=(a.r+b.r-d)/2;
      a.x-=nx*move; a.y-=ny*move; b.x+=nx*move; b.y+=ny*move;
      const velocity=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
      if (velocity < 0) {
        const impulse = -.7*velocity;
        a.vx-=impulse*nx; a.vy-=impulse*ny; b.vx+=impulse*nx; b.vy+=impulse*ny;
      }
    }
  }
  function schedule() {
    if (!frame && visible && active() && !document.hidden && !motion.matches) frame = requestAnimationFrame(tick);
  }
  function tick(time) {
    frame = 0;
    if (!active() || !visible || document.hidden || motion.matches) return;
    const dt = Math.min(previous ? (time-previous)/1000 : .016, .032); previous = time;
    if (turn) {
      const p = Math.min((time - turn.start) / turn.duration, 1);
      const eased = p*p*(3-2*p);
      setAngle(turn.from + eased*turn.distance);
      if (turn.dispense && p < 1) stir = Math.max(.75, stir);
      if (p >= 1) { const ready = turn.dispense; turn = null; if (ready) dispense(); }
    }
    if (stir > .035) {
      step(dt/2); step(dt/2); draw();
      stir *= Math.pow(.035, dt);
    }
    if (stir > .035 || turn) schedule(); else previous = 0;
  }
  function visibility() {
    if (visible && active() && !document.hidden) {
      root.setAttribute('data-vh-visible', '');
      if (shelfDirty) reset();
      schedule();
    } else {
      root.removeAttribute('data-vh-visible');
      if (frame) cancelAnimationFrame(frame);
      frame = 0; previous = 0; stir = 0; drag = null;
      if (!active()) {
        if (openingTimer || phase === 'turning') reset();
        else if (turn) { turn = null; setAngle(0); }
      } else if (turn) {
        const ready = turn.dispense;
        turn = null; setAngle(0);
        if (ready) dispense();
      }
    }
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([record]) => { visible = record.isIntersecting; visibility(); }).observe(root);
  } else visible = true;
  new MutationObserver(visibility).observe(document.body, { attributes:true, attributeFilter:['data-preview-skin'] });
  new MutationObserver(refreshLabels).observe(document.documentElement, { attributes:true, attributeFilter:['lang'] });
  new MutationObserver(() => {
    // Refresh if the initial published collection is populated asynchronously.
    if (!entries.length) { shelfDirty = true; if (active() && visible && works().size) reset(); }
  }).observe(source, { childList:true });
  document.addEventListener('visibilitychange', visibility);
  motion.addEventListener?.('change', () => {
    const ready = turn?.dispense;
    if (motion.matches) {
      turn = null; stir = 0; setAngle(0); if (ready && active()) dispense();
    }
    visibility();
  });
  reset(); visibility();
})();
