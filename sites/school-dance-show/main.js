// School Dance Show — motion
window.THEME = { motion: { title: 'tumble', level: 'expressive' } };
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
root.dataset.fx = THEME.motion.title;
root.dataset.level = THEME.motion.level;

/* ---------- Danseur procédural (SVG, aucun asset externe) ---------- */
// Joints : h tête, n cou, p bassin, le/lh coude/main gauche, re/rh droite, lk/lf genou/pied gauche, rk/rf droite
const POSES = [
  { h:[100,60], n:[100,90], p:[100,170], le:[75,125], lh:[70,165], re:[125,125], rh:[130,165], lk:[88,225], lf:[85,280], rk:[112,225], rf:[115,280] }, // accueil
  { h:[100,56], n:[100,88], p:[100,168], le:[70,60],  lh:[52,20],  re:[130,60],  rh:[148,20],  lk:[76,225], lf:[60,280], rk:[124,225], rf:[140,280] }, // bras en l'air
  { h:[92,66],  n:[96,96],  p:[100,182], le:[68,122], lh:[38,108], re:[132,100], rh:[168,78],  lk:[68,232], lf:[36,282], rk:[142,214], rf:[168,280] }, // fente
  { h:[112,88], n:[106,116],p:[100,202], le:[80,152], lh:[66,192], re:[136,146], rh:[152,186], lk:[72,238], lf:[56,282], rk:[136,238], rf:[154,282] }, // accroupi hip-hop
  { h:[100,60], n:[100,90], p:[100,170], le:[60,100], lh:[24,88],  re:[140,100], rh:[176,88],  lk:[100,226],lf:[100,282],rk:[142,200], rf:[170,160] }, // jambe levée
  { h:[100,56], n:[100,88], p:[100,168], le:[70,56],  lh:[56,14],  re:[130,56],  rh:[144,14],  lk:[80,226], lf:[70,282], rk:[120,226], rf:[130,282] }  // final
];
const KEYS = ['h','n','p','le','lh','re','rh','lk','lf','rk','rf'];
const ease = (t) => t < .5 ? 2*t*t : 1 - Math.pow(-2*t + 2, 2) / 2;
function pose(t) { // t de 0 à POSES.length-1
  t = Math.max(0, Math.min(POSES.length - 1, t));
  const i = Math.min(POSES.length - 2, Math.floor(t)), f = ease(Math.min(1, t - i));
  const o = {}; KEYS.forEach(k => o[k] = [0,1].map(a => POSES[i][k][a] + (POSES[i+1][k][a] - POSES[i][k][a]) * f));
  return o;
}
function dancerSVG(id) {
  const lines = ['sp','la1','la2','ra1','ra2','ll1','ll2','rl1','rl2'];
  return `<svg viewBox="0 0 200 300" id="${id}" role="img" aria-label="Silhouette de danseur en mouvement">
    <g stroke="var(--text)" stroke-width="28" stroke-linecap="round" stroke-linejoin="round" fill="none">${lines.map(l => `<line data-o="${l}"/>`).join('')}</g>
    <circle data-o="hd" r="26" fill="var(--text)"/>
    <g stroke-width="15" stroke-linecap="round" fill="none">
      <line data-l="sp" stroke="var(--accent-2)"/><line data-l="la1" stroke="var(--accent-1)"/><line data-l="la2" stroke="var(--accent-1)"/>
      <line data-l="ra1" stroke="var(--accent-1)"/><line data-l="ra2" stroke="var(--accent-1)"/>
      <line data-l="ll1" stroke="var(--accent-2)"/><line data-l="ll2" stroke="var(--accent-2)"/>
      <line data-l="rl1" stroke="var(--accent-2)"/><line data-l="rl2" stroke="var(--accent-2)"/>
    </g>
    <circle data-l="hd" r="20" fill="var(--accent-1)"/>
  </svg>`;
}
function draw(svg, t) {
  const q = pose(t);
  const seg = { sp:['n','p'], la1:['n','le'], la2:['le','lh'], ra1:['n','re'], ra2:['re','rh'], ll1:['p','lk'], ll2:['lk','lf'], rl1:['p','rk'], rl2:['rk','rf'] };
  for (const [name, [a,b]] of Object.entries(seg)) {
    svg.querySelectorAll(`[data-o="${name}"],[data-l="${name}"]`).forEach(l => {
      l.setAttribute('x1', q[a][0]); l.setAttribute('y1', q[a][1]); l.setAttribute('x2', q[b][0]); l.setAttribute('y2', q[b][1]);
    });
  }
  svg.querySelectorAll('[data-o="hd"],[data-l="hd"]').forEach(c => { c.setAttribute('cx', q.h[0]); c.setAttribute('cy', q.h[1]); });
}
const heroSlot = document.getElementById('dancer-hero');
const stageSlot = document.getElementById('dancer-stage');
heroSlot.innerHTML = dancerSVG('svg-hero');
stageSlot.innerHTML = dancerSVG('svg-stage');
const svgHero = heroSlot.firstElementChild, svgStage = stageSlot.firstElementChild;
draw(svgHero, 0); draw(svgStage, 0);

// Le danseur du hero danse en boucle tout seul
if (!reduce) {
  const t0 = performance.now();
  (function loop(now) {
    const s = ((now - t0) / 1400) % 10;               // 0..10, aller-retour sur 5 intervalles
    draw(svgHero, s < 5 ? s : 10 - s);
    requestAnimationFrame(loop);
  })(t0);
}

/* ---------- Loader ---------- */
const loader = document.querySelector('.loader');
const pct = loader.querySelector('.pct'), bar = loader.querySelector('.bar i');
let n = 0;
const tick = setInterval(() => {
  n = Math.min(100, n + (reduce ? 100 : 4 + Math.random() * 9));
  pct.textContent = Math.floor(n) + '%'; bar.style.width = n + '%';
  if (n >= 100) { clearInterval(tick); setTimeout(() => { loader.classList.add('done'); startReveals(); }, 250); }
}, 60);

/* ---------- Titres découpés + révélations ---------- */
function startReveals() {
  document.querySelectorAll('.title').forEach(t => {
    const s = t.textContent.trim().replace(/\s+/g, ' '), mode = t.dataset.split || 'chars';
    t.setAttribute('aria-label', s); t.textContent = '';
    const parts = mode === 'words' ? s.split(' ') : [...s];
    parts.forEach((c, i) => {
      const e = document.createElement('span');
      e.className = mode === 'words' ? 'wd' : 'ch'; e.setAttribute('aria-hidden', 'true'); e.style.setProperty('--i', i);
      e.textContent = c === ' ' ? String.fromCharCode(160) : c; t.appendChild(e);
      if (mode === 'words') t.appendChild(document.createTextNode(' '));
    });
  });
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .3 });
  document.querySelectorAll('.title,.reveal').forEach(el => io.observe(el));
}

/* ---------- Égaliseur ---------- */
document.querySelectorAll('.eq').forEach(eq => {
  for (let i = 0; i < 28; i++) {
    const b = document.createElement('i');
    b.style.animationDuration = (0.5 + Math.random() * 0.9).toFixed(2) + 's';
    b.style.animationDelay = (-Math.random()).toFixed(2) + 's';
    b.style.background = i % 3 ? 'var(--accent-2)' : 'var(--accent-1)';
    eq.appendChild(b);
  }
});

/* ---------- Spotlight ---------- */
if (matchMedia('(pointer: fine)').matches && !reduce) {
  addEventListener('pointermove', e => {
    root.style.setProperty('--mx', e.clientX + 'px'); root.style.setProperty('--my', e.clientY + 'px');
  }, { passive: true });
}

/* ---------- Section épinglée : le danseur suit le scroll ---------- */
const pin = document.querySelector('.pin');
const steps = [...document.querySelectorAll('.steps li')];
const prog = document.querySelector('.progress i');
function onScroll() {
  const r = pin.getBoundingClientRect(), total = pin.offsetHeight - innerHeight;
  const p = Math.max(0, Math.min(1, -r.top / total));
  if (reduce) return;
  draw(svgStage, p * (POSES.length - 1));
  const idx = Math.min(steps.length - 1, Math.floor(p * steps.length));
  steps.forEach((s, i) => s.classList.toggle('on', i === idx));
  prog.style.width = (p * 100) + '%';
}
if (reduce) { steps.forEach(s => s.classList.add('on')); }
addEventListener('scroll', onScroll, { passive: true }); onScroll();

/* ---------- Compte à rebours (date à renseigner dans index.html : data-date) ---------- */
const cd = document.getElementById('countdown');
function renderCountdown() {
  const d = Date.parse(cd.dataset.date || '');
  if (!d) { cd.hidden = true; return; }
  cd.hidden = false;
  const ms = d - Date.now();
  if (ms <= 0) { cd.textContent = 'C’est le jour J !'; return; }
  const j = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
  cd.textContent = `J-${j} · ${h} h ${String(m).padStart(2, '0')} min`;
}
renderCountdown(); setInterval(renderCountdown, 30000);

/* ---------- Un seul <details> ouvert dans la FAQ ---------- */
document.querySelectorAll('.faq details').forEach(d => d.addEventListener('toggle', () => {
  if (d.open) document.querySelectorAll('.faq details[open]').forEach(o => { if (o !== d) o.open = false; });
}));
