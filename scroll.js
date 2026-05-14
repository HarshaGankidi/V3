// ============================================================
// VOLERY — scroll controller
// Lenis smooth scroll → world progress + section rail
// ============================================================
(function() {
  const lenis = new Lenis({
    duration: 1.4,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
    smoothTouch: false,
    touchMultiplier: 1.6,
  });

  function raf(time) {
    lenis.raf(time);
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);

  // bind to GSAP ticker too — ScrollTrigger uses it
  if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  // ============================================================
  // progress + rail
  // ============================================================
  const railRows = Array.from(document.querySelectorAll('.rail-row'));
  const sections = Array.from(document.querySelectorAll('main .s'));

  function updateProgress() {
    const max = document.body.scrollHeight - window.innerHeight;
    const p = max > 0 ? window.scrollY / max : 0;
    if (window.world && window.world.setProgress) {
      window.world.setProgress(p);
    }

    // section in view detection
    const center = window.scrollY + window.innerHeight * 0.5;
    let active = 0;
    sections.forEach((s, i) => {
      const top = s.offsetTop;
      const bot = top + s.offsetHeight;
      if (center >= top && center < bot) active = i;
    });
    railRows.forEach((r, i) => r.classList.toggle('active', i === active));

    // fade sections based on distance from center of viewport — gentle
    sections.forEach((s) => {
      const top = s.offsetTop;
      const h = s.offsetHeight;
      const dist = Math.abs((top + h / 2) - center) / h;
      // gentler fade: visible up to ~1 section away
      const opacity = Math.max(0, 1 - Math.max(0, dist - 0.25) * 1.4);
      const inner = s.querySelector('.s-inner');
      if (inner) {
        inner.style.opacity = opacity.toFixed(3);
        inner.style.transform = `translateY(${Math.max(0, dist - 0.3) * 30}px)`;
      }
    });
  }
  lenis.on('scroll', updateProgress);
  window.addEventListener('resize', updateProgress);
  // also drive progress on every frame so programmatic / native scrolls
  // (including window.scrollTo) update the world even if Lenis didn't fire
  function tick() {
    updateProgress();
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // also expose updateProgress so world.js's animate loop can call it each frame
  window.__scrollTick = updateProgress;
  // and a native scroll fallback
  window.addEventListener('scroll', updateProgress, { passive: true });

  // ============================================================
  // rail clicks → scroll to section
  // ============================================================
  railRows.forEach((row) => {
    row.addEventListener('click', () => {
      const target = row.dataset.target;
      const el = document.getElementById(target);
      if (el) lenis.scrollTo(el, { duration: 1.6 });
    });
  });

  // nav links
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href').slice(1);
      const el = document.getElementById(id);
      if (el) {
        e.preventDefault();
        lenis.scrollTo(el, { duration: 1.6 });
      }
    });
  });

  // ============================================================
  // loader dismiss when world ready
  // ============================================================
  function dismissLoader() {
    const l = document.getElementById('loader');
    if (l) {
      setTimeout(() => l.classList.add('gone'), 1400);
      setTimeout(() => l.remove(), 2800);
    }
  }
  if (document.readyState === 'complete') dismissLoader();
  else window.addEventListener('load', dismissLoader);

  // ============================================================
  // live ticker feed — appends rows over time (Index section)
  // ============================================================
  const FEED_TEMPLATES = [
    ['MAIL', 'Founder update — Helia Robotics — Q1 burn revised'],
    ['CAL',  'Pitch — Northwind AI — Partner room — 45m'],
    ['DEAL', 'IC memo generated — Ostara Bio — Series A'],
    ['PORT', 'Run-rate updated — Slate Logistics — ARR $4.2M'],
    ['MAIL', 'LP request — capital call schedule Q2'],
    ['DEAL', 'Diligence pack — Vela Cloud — 14 docs indexed'],
    ['CAL',  'Board — Pyre Energy — Tue 09:30 IST'],
    ['MAIL', 'Intro — A. Kowalski — ex-Stripe — infra'],
    ['PORT', 'NRR alert — Quay Health — 112% → 104%'],
    ['DEAL', 'Score recomputed — Brink AI — 8.4 → 8.7'],
    ['MAIL', 'Cap table — Sundial Foods — SAFE conversion'],
    ['CAL',  'AGM — Fund III — Thu 16:00 IST'],
    ['PORT', 'Hire flagged — Helia Robotics — VP Eng — 14d'],
    ['DEAL', 'New inbound — Tessera Labs — $2M @ $18M'],
    ['MAIL', 'Founder check-in — Vela Cloud — sentiment +0.4'],
    ['PORT', 'Cash runway — Slate — 18mo at current burn'],
    ['DEAL', 'Reference call summary — Brink AI — favourable'],
    ['CAL',  'LP dinner — Mumbai — Fri 19:30 IST'],
  ];
  const feedEl = document.getElementById('feed-body');
  if (feedEl) {
    function pad(n, w) { return String(n).padStart(w, '0'); }
    function makeRow(template, time, score) {
      const [ch, msg] = template;
      const row = document.createElement('div');
      row.className = 'feed-item';
      row.innerHTML = `
        <span class="t">${time}</span>
        <span class="ch">${ch}</span>
        <span class="msg">${msg}</span>
        <span class="s">${score}</span>
      `;
      return row;
    }
    // seed initial rows
    let nowH = 9, nowM = 41;
    const seedCount = 9;
    for (let i = 0; i < seedCount; i++) {
      nowM -= 2 + Math.floor(Math.random() * 5);
      while (nowM < 0) { nowM += 60; nowH -= 1; if (nowH < 0) nowH = 23; }
      const tpl = FEED_TEMPLATES[Math.floor(Math.random() * FEED_TEMPLATES.length)];
      const sc = (6 + Math.random() * 3).toFixed(1);
      feedEl.appendChild(makeRow(tpl, `${pad(nowH,2)}:${pad(nowM,2)}`, sc));
    }
    // append new ones every couple of seconds
    let liveH = 9, liveM = 42;
    setInterval(() => {
      liveM += 1;
      if (liveM >= 60) { liveM = 0; liveH = (liveH + 1) % 24; }
      const tpl = FEED_TEMPLATES[Math.floor(Math.random() * FEED_TEMPLATES.length)];
      const sc = (6 + Math.random() * 3).toFixed(1);
      const row = makeRow(tpl, `${pad(liveH,2)}:${pad(liveM,2)}`, sc);
      feedEl.insertBefore(row, feedEl.firstChild);
      // keep length bounded
      while (feedEl.children.length > 14) feedEl.removeChild(feedEl.lastChild);
    }, 2800);
  }

  // ============================================================
  // deal score — animated ticker that re-randomizes occasionally
  // ============================================================
  const scoreNums = document.querySelectorAll('[data-counter]');
  function animateNumber(el, to, decimals = 0, suffix = '') {
    const from = parseFloat(el.dataset.last || el.textContent) || 0;
    const start = performance.now();
    const dur = 800;
    function step(t) {
      const k = Math.min(1, (t - start) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      const val = from + (to - from) * e;
      el.textContent = val.toFixed(decimals) + suffix;
      if (k < 1) requestAnimationFrame(step);
      else el.dataset.last = to;
    }
    requestAnimationFrame(step);
  }
  // initial
  scoreNums.forEach((el) => {
    const to = parseFloat(el.dataset.target);
    const dec = parseInt(el.dataset.decimals || '0', 10);
    const suffix = el.dataset.suffix || '';
    animateNumber(el, to, dec, suffix);
  });
})();
