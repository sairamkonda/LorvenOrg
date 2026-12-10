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
    const F = form.elements;
    const career = $('.only-career', form), business = $('.only-business', form);
    const cv = F.cv, cvName = $('.file__name', form), cvHint = cvName ? cvName.textContent : '';
    const note = $('.form__note', form);
    const btn = $('button[type=submit]', form);
    const tField = $('#formT');
    if (tField) tField.value = Date.now();

    /* --- field checks (contact.php runs the same ones on the server) --- */
    const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;
    const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
    const letters = v => (v.match(/\p{L}/gu) || []).length;
    const squash = v => v.replace(/\s+/g, ' ').trim();

    // Mail services whose name only exists at one address (gmail is only gmail.com)
    const MAIL_ONLY = { gmail: 'gmail.com', googlemail: 'googlemail.com', rediffmail: 'rediffmail.com', icloud: 'icloud.com', protonmail: 'protonmail.com' };
    const MAIL_KNOWN = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'yahoo.in', 'yahoo.co.uk', 'ymail.com', 'rocketmail.com',
      'hotmail.com', 'hotmail.co.in', 'hotmail.co.uk', 'outlook.com', 'outlook.in', 'live.com', 'live.in', 'msn.com', 'rediffmail.com',
      'icloud.com', 'me.com', 'mac.com', 'protonmail.com', 'proton.me', 'zoho.com', 'zohomail.in', 'aol.com', 'mail.com', 'email.com', 'gmx.com'];
    const MAIL_POPULAR = ['gmail.com', 'yahoo.com', 'yahoo.co.in', 'hotmail.com', 'outlook.com', 'rediffmail.com', 'icloud.com', 'live.com', 'ymail.com'];
    const TLD_TYPOS = { cm: 'com', con: 'com', cmo: 'com', comm: 'com', coom: 'com', cpm: 'com', cim: 'com', xom: 'com', vom: 'com',
      ocm: 'com', ccom: 'com', clm: 'com', cmm: 'com', comn: 'com', om: 'com', c0m: 'com', inn: 'in', ni: 'in', iin: 'in' };
    const lev = (a, b) => {
      const row = Array.from({ length: b.length + 1 }, (_, i) => i);
      for (let i = 1; i <= a.length; i++) {
        let prev = row[0]; row[0] = i;
        for (let j = 1; j <= b.length; j++) {
          const keep = row[j];
          row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
          prev = keep;
        }
      }
      return row[b.length];
    };
    // The address someone probably meant, and whether we are sure it is a typo
    const suggestDomain = d => {
      if (MAIL_KNOWN.includes(d)) return null;
      const first = d.split('.')[0];
      if (MAIL_ONLY[first]) return { domain: MAIL_ONLY[first], sure: true };
      let best = '', dist = 3;
      MAIL_POPULAR.forEach(p => { const n = lev(d, p); if (n < dist) { best = p; dist = n; } });
      if (best && dist <= (d.length < 8 ? 1 : 2)) return { domain: best, sure: false };
      const parts = d.split('.'), tld = parts[parts.length - 1];
      if (parts.length > 1 && TLD_TYPOS[tld]) { parts[parts.length - 1] = TLD_TYPOS[tld]; return { domain: parts.join('.'), sure: false }; }
      return null;
    };
    // Indian mobile number, returned as "+91 98480 72070", or '' if not valid
    const mobile = v => {
      if (!v || /[^\d\s()+-]/.test(v)) return '';
      let d = v.replace(/\D/g, '');
      if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
      else if (d.length === 11 && d[0] === '0') d = d.slice(1);
      return /^[6-9]\d{9}$/.test(d) && !/^(\d)\1{9}$/.test(d) ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : '';
    };

    // Each check returns null when the value is fine, or { msg, fix, soft }
    const checks = {
      name: v => !v ? { msg: 'Please enter your full name.' }
        : !NAME_RE.test(v) || letters(v) < 2 ? { msg: 'Please use letters only, like “Ravi Kumar”.' } : null,
      phone: v => !v ? { msg: 'Please enter your mobile number.' }
        : mobile(v) ? null : { msg: 'Please enter a valid 10-digit mobile number.' },
      email: v => {
        v = v.replace(/\s+/g, '').toLowerCase();
        if (!v) return { msg: 'Please enter your email address.' };
        const at = v.lastIndexOf('@'), local = v.slice(0, at), domain = v.slice(at + 1);
        const s = at > 0 && domain ? suggestDomain(domain) : null;
        const fix = s ? `${local}@${s.domain}` : '';
        if ((v.match(/@/g) || []).length !== 1 || !EMAIL_RE.test(v) || /\.\.|^\.|\.@/.test(v)) {
          return fix ? { msg: 'Please check your email address.', fix } : { msg: 'Please enter a valid email, like name@gmail.com.' };
        }
        if (s) return s.sure ? { msg: 'Please check your email address.', fix } : { fix, soft: true };
        return null;
      },
      city: v => !v ? { msg: 'Please enter your city.' }
        : !NAME_RE.test(v) || letters(v) < 2 ? { msg: 'Please enter a valid city name.' } : null,
      qualification: v => v ? null : { msg: 'Please choose your qualification.' },
      cv: () => {
        const f = cv && cv.files[0];
        if (!f) return null;
        if (!/\.(pdf|docx?)$/i.test(f.name)) return { msg: 'Please upload a PDF or Word file.' };
        if (f.size > 5 * 1024 * 1024) return { msg: 'Your CV must be under 5 MB.' };
        return f.size ? null : { msg: 'This file is empty. Please choose another one.' };
      },
      company: v => v.length < 2 || !/[\p{L}\p{N}]/u.test(v) ? { msg: 'Please enter your company or brand name.' } : null,
      message: v => (v.match(/https?:\/\/|www\./gi) || []).length > 2 ? { msg: 'Please remove the links from your message.' } : null,
    };
    const tidy = { name: squash, city: squash, company: squash, email: v => v.replace(/\s+/g, '').toLowerCase(), phone: v => mobile(v) || v.trim() };
    const check = name => checks[name](name === 'cv' ? '' : F[name].value.trim());
    const active = () => ['name', 'phone', 'email', 'city',
      ...(F.interest.value === 'business' ? ['company'] : ['qualification', 'cv']), 'message'];

    // Show (or clear) the message under a field
    const show = (input, res) => {
      const fld = input.closest('.field');
      let box = $('.field__err', fld);
      if (!res) {
        fld.classList.remove('err', 'warn');
        input.removeAttribute('aria-invalid');
        if (box) box.remove();
        return;
      }
      fld.classList.toggle('err', !res.soft);
      fld.classList.toggle('warn', !!res.soft);
      input.setAttribute('aria-invalid', String(!res.soft));
      const key = JSON.stringify(res);
      if (box && box.dataset.key === key) return; // unchanged: keep the button under the pointer alive
      if (!box) { box = document.createElement('span'); box.className = 'field__err'; fld.append(box); }
      box.dataset.key = key;
      box.replaceChildren();
      if (res.msg) box.append(res.msg + (res.fix ? ' ' : ''));
      if (res.fix) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'field__fix';
        b.textContent = res.fix;
        b.addEventListener('mousedown', e => e.preventDefault()); // keep focus in the field, so leaving it doesn't redraw this
        b.addEventListener('click', e => { e.preventDefault(); input.value = res.fix; show(input, null); input.focus(); });
        box.append('Did you mean ', b, '?');
      }
      if (res.note) box.append(' ' + res.note);
    };
    const clearAll = scope => $$('.field', scope).forEach(fld => {
      const input = $('input, select, textarea', fld);
      if (input) show(input, null);
    });
    const goTo = input => {
      input.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
      input.focus({ preventScroll: true });
    };

    const syncInterest = () => {
      const v = F.interest.value;
      career.hidden = v !== 'career';
      business.hidden = v !== 'business';
      clearAll(v === 'career' ? business : career);
    };
    syncInterest();

    const resetCv = () => {
      if (!cvName) return;
      const f = cv.files[0];
      cvName.textContent = f ? f.name : cvHint;
      cv.closest('.field').classList.toggle('has', !!f);
    };

    // Check a field when the person leaves it, and again as they fix it
    form.addEventListener('focusout', e => {
      const input = e.target, name = input.name;
      if (!checks[name] || name === 'cv') return;
      if (e.relatedTarget && e.relatedTarget.classList.contains('field__fix')) return;
      if (tidy[name]) input.value = tidy[name](input.value);
      const fld = input.closest('.field');
      if (!input.value && !fld.classList.contains('err')) return; // don't nag about a field they only tabbed through
      show(input, check(name));
    });
    form.addEventListener('input', e => {
      const input = e.target, name = input.name;
      const fld = input.closest('.field');
      if (!fld || !checks[name] || name === 'cv') return;
      if (fld.classList.contains('err') || fld.classList.contains('warn')) show(input, check(name));
    });
    form.addEventListener('change', e => {
      const name = e.target.name;
      if (name === 'interest') syncInterest();
      if (name === 'cv') resetCv();
      if (name === 'qualification' || name === 'cv') show(e.target, check(name));
    });

    const setNote = (msg, kind, html) => {
      note[html ? 'innerHTML' : 'textContent'] = msg;
      note.className = 'form__note' + (kind ? ' ' + kind : '');
    };
    const fallback = 'Could not send right now. Please <a href="mailto:info@lorvenorg.in">email us</a> or message us on WhatsApp.';
    let confirmedEmail = ''; // an address the person kept after we suggested a change

    form.addEventListener('submit', async e => {
      e.preventDefault();
      let first = null, onlySoft = true;
      active().forEach(name => {
        const input = F[name];
        if (tidy[name]) input.value = tidy[name](input.value);
        let res = check(name);
        if (res && res.soft) {
          if (input.value === confirmedEmail) res = null;
          else { confirmedEmail = input.value; res.note = 'If yours is correct, press Send again.'; }
        }
        show(input, res);
        if (res && !first) first = input;
        if (res && !res.soft) onlySoft = false;
      });
      if (first) {
        setNote(onlySoft ? 'Please check your email address.' : 'Please fix the fields marked in red.', 'bad');
        goTo(first);
        return;
      }

      btn.disabled = true;
      const label = btn.innerHTML;
      btn.innerHTML = 'Sending…';
      setNote('');
      try {
        const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          form.reset();
          confirmedEmail = '';
          if (tField) tField.value = Date.now();
          syncInterest();
          clearAll(form);
          resetCv();
          setNote('Thank you! Your application has been sent. We will contact you soon.', 'ok');
        } else if (data.field && F[data.field] && data.field !== 'interest') {
          const input = F[data.field];
          show(input, { msg: data.error || 'Please check this field.', fix: data.fix || '' });
          setNote('Please fix the field marked in red.', 'bad');
          goTo(input);
        } else if (data.error) {
          setNote(data.error, 'bad');
        } else {
          setNote(fallback, 'bad', true);
        }
      } catch (_) {
        setNote(fallback, 'bad', true);
      } finally {
        btn.disabled = false;
        btn.innerHTML = label;
      }
    });
  }
})();
