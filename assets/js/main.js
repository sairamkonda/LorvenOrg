/* Lorven Organisation — site script (no libraries) */
(() => {
  'use strict';
  const doc = document.documentElement;
  doc.classList.remove('no-js');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- year ---------- */
  const y = $('#year'); if (y) y.textContent = new Date().getFullYear();

  /* ---------- nav state + scroll progress ---------- */
  const nav = $('.nav');
  const bar = $('.progress span');
  const onScrollUI = () => {
    const st = scrollY;
    nav.classList.toggle('scrolled', st > 24);
    const max = doc.scrollHeight - innerHeight;
    bar.style.setProperty('--p', max > 0 ? (st / max).toFixed(4) : 0);
  };

  /* ---------- mobile menu ---------- */
  const toggle = $('.nav__toggle');
  const menu = $('#mobile-menu');
  const setMenu = open => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
  };
  toggle.addEventListener('click', () => setMenu(menu.hidden));
  menu.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) setMenu(false); });
  addEventListener('resize', () => { if (innerWidth > 960 && !menu.hidden) setMenu(false); });

  /* ---------- reveal on scroll ---------- */
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      io.unobserve(en.target);
      if (en.target.classList.contains('stat')) countUp($('.stat__num', en.target));
    });
  }, { threshold: .14, rootMargin: '0px 0px -6% 0px' });
  $$('.reveal').forEach(el => io.observe(el));

  /* ---------- count-up numbers ---------- */
  function countUp(el) {
    if (!el || !el.dataset.count) return;
    const end = +el.dataset.count;
    const pad = +(el.dataset.pad || 0);
    const suffix = el.dataset.suffix || '';
    const start = end > 1000 ? end - 24 : 0;
    const fmt = v => String(Math.round(v)).padStart(pad, '0') + suffix;
    if (reduce) { el.textContent = fmt(end); return; }
    const t0 = performance.now(), dur = 1600;
    const tick = t => {
      const p = clamp((t - t0) / dur, 0, 1);
      el.textContent = fmt(start + (end - start) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---------- hero staircase (isometric SVG) ---------- */
  const svg = $('#stairs');
  if (svg) buildStairs(svg);

  function buildStairs(svg) {
    const NS = 'http://www.w3.org/2000/svg';
    const C = Math.cos(Math.PI / 6), S = .5;
    const W = 84, D = 132, H0 = 40, DH = 50, N = 4;
    const labels = ['Start', 'Train', 'Co-lead', 'Own'];
    const P = (x, yy, z) => [(x - yy) * C, -(x + yy) * S - z];
    const pts = arr => arr.map(p => P(...p).map(n => n.toFixed(1)).join(',')).join(' ');
    const el = (tag, attrs = {}, parent) => {
      const n = document.createElementNS(NS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(n);
      return n;
    };

    { // fit the viewBox to the drawing (+ room for the flag and floor shadow)
      const xs = [P(0, D, 0)[0], P(N * W, 0, 0)[0]];
      const top = P(N * W, D, H0 + (N - 1) * DH)[1] - 90;
      const minX = xs[0] - 40, maxX = xs[1] + 60;
      svg.setAttribute('viewBox', `${minX.toFixed(0)} ${top.toFixed(0)} ${(maxX - minX).toFixed(0)} ${(-top + 70).toFixed(0)}`);
    }
    const defs = el('defs', {}, svg);
    defs.innerHTML = `
      <linearGradient id="gTop" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stop-color="#ffc46e"/><stop offset=".6" stop-color="#f7922a"/><stop offset="1" stop-color="#ec6b20"/>
      </linearGradient>
      <linearGradient id="gTopLast" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stop-color="#ffb46a"/><stop offset=".5" stop-color="#ef6a3a"/><stop offset="1" stop-color="#e04a7a"/>
      </linearGradient>
      <linearGradient id="gFront" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3a2219"/><stop offset="1" stop-color="#140c0a"/>
      </linearGradient>
      <linearGradient id="gSide" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#5a2433"/><stop offset="1" stop-color="#170c0d"/>
      </linearGradient>
      <radialGradient id="gShadow"><stop offset="0" stop-color="#000" stop-opacity=".7"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      <radialGradient id="gOrb"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#ffd59a"/><stop offset="1" stop-color="#f08a24" stop-opacity="0"/></radialGradient>
      <filter id="glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;

    // floor shadow
    const [sx, sy] = P(N * W / 2, D / 2, 0);
    el('ellipse', { cx: sx, cy: sy + 22, rx: 250, ry: 74, fill: 'url(#gShadow)', opacity: .9 }, svg);

    const tops = [];
    const groups = [];
    for (let i = N - 1; i >= 0; i--) { // back to front
      const x0 = i * W, x1 = x0 + W, h = H0 + i * DH;
      const g = el('g', { class: 'step-g', style: `animation-delay:${.35 + i * .09}s` });
      groups.unshift(g);
      el('polygon', { points: pts([[x0, 0, 0], [x0, D, 0], [x0, D, h], [x0, 0, h]]), fill: 'url(#gSide)', stroke: 'rgba(255,190,150,.14)', 'stroke-width': 1 }, g);
      el('polygon', { points: pts([[x0, 0, 0], [x1, 0, 0], [x1, 0, h], [x0, 0, h]]), fill: 'url(#gFront)', stroke: 'rgba(255,190,150,.14)', 'stroke-width': 1 }, g);
      el('polygon', { class: 'face-top', points: pts([[x0, 0, h], [x1, 0, h], [x1, D, h], [x0, D, h]]), fill: i === N - 1 ? 'url(#gTopLast)' : 'url(#gTop)', opacity: (.55 + i * .09).toFixed(2) }, g);
      // bright front edge
      const [ax, ay] = P(x0, 0, h), [bx, by] = P(x1, 0, h);
      el('line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: '#ffe2b8', 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: .9 }, g);
      // number + label printed on the front face (iso-skewed)
      const [tx, ty] = P(x0 + 12, 0, h);
      const face = el('g', { transform: `matrix(${C.toFixed(4)},${(-S).toFixed(4)},0,1,${tx.toFixed(1)},${ty.toFixed(1)})` }, g);
      const num = el('text', { x: 0, y: 30, class: 'lbl-n', style: 'font-size:24px' }, face);
      num.textContent = String(i + 1).padStart(2, '0');
      const t = el('text', { x: 0, y: 47, class: 'lbl', style: 'font-size:10px' }, face); t.textContent = labels[i];
      tops.push(P(x0 + W / 2, D / 2, h));
      svg.appendChild(g);
    }
    // re-order so front steps paint last
    groups.slice().reverse().forEach(g => svg.appendChild(g));
    tops.reverse(); // index 0 = first step

    // beacon on the last step
    const [bx, by] = tops[N - 1];
    const beacon = el('g', { transform: `translate(${bx.toFixed(1)},${by.toFixed(1)})` }, svg);
    el('ellipse', { rx: 30, ry: 15, fill: 'none', stroke: 'rgba(255,214,160,.55)', 'stroke-width': 1.2, class: 'pulse-ring' }, beacon);
    el('ellipse', { rx: 30, ry: 15, fill: 'none', stroke: 'rgba(224,74,122,.55)', 'stroke-width': 1.2, class: 'pulse-ring', style: 'animation-delay:1.3s' }, beacon);
    const flag = el('g', { transform: 'translate(0,-6)' }, beacon);
    el('line', { x1: 0, y1: 0, x2: 0, y2: -66, stroke: '#ffe2b8', 'stroke-width': 2.2, 'stroke-linecap': 'round' }, flag);
    el('path', { d: 'M1 -66 L40 -54 L1 -42 Z', fill: 'url(#gTopLast)' }, flag);

    // the climbing orb
    const orb = el('g', { class: 'orb' }, svg);
    el('circle', { r: 22, fill: 'url(#gOrb)', opacity: .85 }, orb);
    el('circle', { r: 6.5, fill: '#fff' }, orb);

    if (reduce || !orb.animate) { orb.setAttribute('transform', `translate(${bx},${by - 12})`); return; }
    const frames = [];
    const hop = 1 / (N - 1);
    tops.forEach(([x, yy], i) => {
      const o = i * hop * .82;
      frames.push({ offset: o, transform: `translate(${x}px, ${yy - 12}px) scale(1)`, opacity: i === 0 ? 0 : 1 });
      if (i < N - 1) {
        const [nx, ny] = tops[i + 1];
        frames.push({ offset: o + hop * .82 * .5, transform: `translate(${(x + nx) / 2}px, ${Math.min(yy, ny) - 46}px) scale(.9)`, opacity: 1 });
      }
    });
    frames[0].opacity = 0;
    frames.splice(1, 0, { offset: .03, transform: frames[0].transform, opacity: 1 });
    frames.push({ offset: .9, transform: `translate(${bx}px, ${by - 12}px) scale(1.5)`, opacity: 1 });
    frames.push({ offset: 1, transform: `translate(${bx}px, ${by - 12}px) scale(2.4)`, opacity: 0 });
    orb.animate(frames, { duration: 7200, iterations: Infinity, easing: 'ease-in-out', delay: 1400 });
  }

  /* ---------- hero parallax ---------- */
  const hero = $('.hero');
  const visual = $('.hero__visual');
  if (hero && visual && !reduce && matchMedia('(pointer: fine)').matches) {
    const layers = [[$('.stairs', visual), 10]];
    let raf = 0, mx = 0, my = 0;
    hero.addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect();
      mx = (e.clientX - r.left) / r.width - .5;
      my = (e.clientY - r.top) / r.height - .5;
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0;
        layers.forEach(([node, k]) => {
          if (!node) return;
          node.style.transform = `rotateY(${mx * 8}deg) rotateX(${-my * 6}deg) translate3d(${mx * k}px, ${my * k}px, 0)`;
        });
      });
    });
  }

  /* ---------- spotlight cards ---------- */
  $$('.spot').forEach(card => {
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  /* ---------- career ladder ---------- */
  const steps = $$('.ladder__steps .step');
  const list = $('.ladder__steps');
  const numEl = $('#ladderNum'), ofEl = $('#ladderOf'), titleEl = $('#ladderTitle'), now = $('.ladder__now');
  let current = -1;
  const updateLadder = () => {
    if (!steps.length) return;
    const mid = innerHeight * .52;
    let idx = 0;
    steps.forEach((s, i) => { if (s.getBoundingClientRect().top < mid) idx = i; });
    const lr = list.getBoundingClientRect();
    list.style.setProperty('--fill', clamp((mid - lr.top - 18) / (lr.height - 36), 0, 1).toFixed(3));
    if (idx === current) return;
    current = idx;
    steps.forEach((s, i) => { s.classList.toggle('on', i === idx); s.classList.toggle('done', i < idx); });
    if (numEl) {
      numEl.textContent = String(idx + 1).padStart(2, '0');
      ofEl.textContent = idx + 1;
      titleEl.textContent = steps[idx].dataset.title;
      titleEl.classList.remove('swap'); void titleEl.offsetWidth; titleEl.classList.add('swap');
      now.style.setProperty('--lp', ((idx + 1) / steps.length).toFixed(4));
    }
  };

  /* ---------- statement: words light up as you scroll ---------- */
  const stmt = $('#statement');
  let words = [];
  if (stmt) {
    const wrap = node => {
      [...node.childNodes].forEach(ch => {
        if (ch.nodeType === 3) {
          const frag = document.createDocumentFragment();
          ch.textContent.split(/(\s+)/).forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) frag.appendChild(document.createTextNode(part));
            else { const s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.appendChild(s); }
          });
          ch.replaceWith(frag);
        } else if (ch.nodeType === 1) wrap(ch);
      });
    };
    wrap(stmt);
    words = $$('.w', stmt);
  }
  const updateStatement = () => {
    if (!words.length) return;
    if (reduce) { words.forEach(w => w.classList.add('lit')); return; }
    const r = stmt.getBoundingClientRect();
    const p = clamp((innerHeight * .88 - r.top) / (innerHeight * .55), 0, 1);
    const n = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle('lit', i < n));
  };

  /* ---------- active nav link ---------- */
  const links = $$('.nav__links a');
  const secIO = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  links.forEach(a => { const s = $(a.getAttribute('href')); if (s) secIO.observe(s); });

  /* ---------- scroll loop ---------- */
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; onScrollUI(); updateLadder(); updateStatement(); });
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  /* ---------- FAQ search ---------- */
  const search = $('#faqSearch');
  if (search) {
    const items = $$('#faqList .qa');
    const empty = $('#faqList .faq__empty');
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      let shown = 0;
      items.forEach(it => {
        const hit = !q || it.textContent.toLowerCase().includes(q);
        it.hidden = !hit;
        if (hit) shown++;
      });
      empty.hidden = shown > 0;
    });
  }

  /* ---------- application form ---------- */
  const form = $('#applyForm');
  const setInterest = v => {
    if (!form) return;
    const r = form.querySelector(`input[name=interest][value=${v}]`);
    if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
  };
  $$('[data-interest]').forEach(a => a.addEventListener('click', () => setInterest(a.dataset.interest)));
  if (form) {
    const career = $('.only-career', form), business = $('.only-business', form);
    const syncInterest = () => {
      const v = form.elements.interest.value;
      career.hidden = v !== 'career';
      business.hidden = v !== 'business';
    };
    form.addEventListener('change', e => { if (e.target.name === 'interest') syncInterest(); });
    syncInterest();
    const cv = form.elements.cv, cvName = $('.file__name', form);
    if (cv) cv.addEventListener('change', () => {
      const f = cv.files[0];
      cvName.textContent = f ? f.name : 'Choose file';
      cv.closest('.field').classList.toggle('has', !!f);
      cv.closest('.field').classList.remove('err');
    });

    const note = $('.form__note', form);
    const btn = $('button[type=submit]', form);
    const tField = $('#formT');
    if (tField) tField.value = Date.now();
    const setNote = (msg, kind) => { note.innerHTML = msg; note.className = 'form__note' + (kind ? ' ' + kind : ''); };
    const fallback = 'Could not send right now. Please <a href="mailto:info@lorvenorg.in">email us</a> or message us on WhatsApp.';

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const f = form.elements;
      const checks = [
        [f.name, v => v.trim().length >= 2],
        [f.phone, v => v.replace(/\D/g, '').length >= 10],
        [f.email, v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())],
      ];
      const file = form.elements.interest.value === 'career' && cv && cv.files[0];
      if (file) checks.push([cv, () => file.size <= 5 * 1024 * 1024 && /\.(pdf|docx?)$/i.test(file.name)]);
      let ok = true;
      checks.forEach(([input, test]) => {
        const good = test(input.value);
        input.closest('.field').classList.toggle('err', !good);
        input.setAttribute('aria-invalid', String(!good));
        if (!good && ok) { input.focus(); ok = false; }
      });
      if (!ok) { setNote(file && !checks.at(-1)[1]() ? 'Your CV must be a PDF or Word file under 5 MB.' : 'Please check the highlighted fields.', 'bad'); return; }

      btn.disabled = true;
      const label = btn.innerHTML;
      btn.innerHTML = 'Sending…';
      setNote('');
      try {
        const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          form.reset();
          if (tField) tField.value = Date.now();
          if (cvName) { cvName.textContent = 'Choose file'; cv.closest('.field').classList.remove('has'); }
          syncInterest();
          setNote('Thank you! Your application has been sent. We will contact you soon.', 'ok');
        } else {
          setNote(data.error || fallback, 'bad');
        }
      } catch (_) {
        setNote(fallback, 'bad');
      } finally {
        btn.disabled = false;
        btn.innerHTML = label;
      }
    });
    form.addEventListener('input', e => {
      const fld = e.target.closest('.field');
      if (fld && fld.classList.contains('err')) fld.classList.remove('err');
    });
  }
})();
