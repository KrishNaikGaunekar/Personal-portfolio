/* ═══════════════════════════════════════════════════
   KRISH NAIK GAUNEKAR — Portfolio App
   Scroll-driven frame canvas + GSAP + Lenis
═══════════════════════════════════════════════════ */

/* Always open at the very top, even on refresh (no restored scroll position, no #section jump) */
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (location.hash) history.replaceState(null, '', location.pathname + location.search);
window.scrollTo(0, 0);
function goToTop() {
  window.scrollTo(0, 0);
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
}

gsap.registerPlugin(ScrollTrigger);

/* Phones: Safari/Chrome grow and shrink the screen height as the address bar
   hides and shows while you scroll. Re-laying out on every one of those makes
   the page jump, so on touch devices only a WIDTH change (rotation) re-lays out,
   and the layout uses one stable height measured at load. */
const IS_TOUCH = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
ScrollTrigger.config({ ignoreMobileResize: true });
let layoutW = window.innerWidth;
let layoutH = window.innerHeight;
function viewH() { return IS_TOUCH ? layoutH : window.innerHeight; }
function isRealResize() {
  const w = window.innerWidth;
  if (IS_TOUCH && w === layoutW) return false;   // address bar only
  layoutW = w;
  layoutH = window.innerHeight;
  return true;
}

const TOTAL_FRAMES = 300;  // must match the number of frames in /frames/
const IMAGE_SCALE  = 0.85; // 0.82–0.90: padded cover, avoids cropping

/* ─────────────────────────────────────────────────
   ELEMENTS
───────────────────────────────────────────────── */
const loader          = document.getElementById('loader');
const loaderBar       = document.getElementById('loader-bar');
const loaderPct       = document.getElementById('loader-percent');
const canvasWrap      = document.getElementById('canvas-wrap');
const canvas          = document.getElementById('canvas');
const ctx             = canvas.getContext('2d');
const heroSection     = document.getElementById('hero');
const darkOverlay     = document.getElementById('dark-overlay');
const marqueeWrap     = document.getElementById('marquee-wrap');
const scrollContainer = document.getElementById('scroll-container');

/* ─────────────────────────────────────────────────
   CANVAS RESIZE
───────────────────────────────────────────────── */
const dpr = window.devicePixelRatio || 1;

function resizeCanvas() {
  const W = window.innerWidth;
  const H = viewH();
  canvas.width  = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

resizeCanvas();
let lastResizeReal = true;
window.addEventListener('resize', () => {
  lastResizeReal = isRealResize();
  if (!lastResizeReal) return;
  resizeCanvas(); drawFrame(currentFrameIdx);
});

/* ─────────────────────────────────────────────────
   FRAME ANIMATION — pre-extracted image sequence
───────────────────────────────────────────────── */
const frames          = new Array(TOTAL_FRAMES);
let   currentFrameIdx = 0;
const bgColor         = '#f7f6f3';

function drawFrame(index) {
  const i   = Math.max(0, Math.min(Math.floor(index), TOTAL_FRAMES - 1));
  const img = frames[i];
  if (!img || !img.complete || !img.naturalWidth) return;

  const W     = canvas.width  / dpr;
  const H     = canvas.height / dpr;
  const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight) * IMAGE_SCALE;
  const dw    = img.naturalWidth  * scale;
  const dh    = img.naturalHeight * scale;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

function seekToProgress(progress) {
  const idx = Math.min(Math.round(progress * (TOTAL_FRAMES - 1)), TOTAL_FRAMES - 1);
  if (idx === currentFrameIdx) return;
  currentFrameIdx = idx;
  drawFrame(idx);
}

/* ─────────────────────────────────────────────────
   LOADER — tracks frame loading progress
───────────────────────────────────────────────── */
let initDone = false;

function setProgress(pct) {
  loaderBar.style.width = pct + '%';
  loaderPct.textContent = Math.round(pct) + '%';
}

function tryInit() {
  if (initDone) return;
  initDone = true;
  setProgress(100);
  drawFrame(0);
  setTimeout(bootSite, 300);
}

function loadFrames() {
  setProgress(5);
  let loaded = 0;
  for (let i = 0; i < TOTAL_FRAMES; i++) {
    const img = new Image();
    const n   = String(i + 1).padStart(4, '0');
    img.src   = `frames/frame_${n}.webp`;
    img.onload = img.onerror = () => {
      loaded++;
      setProgress(5 + Math.round((loaded / TOTAL_FRAMES) * 90));
      if (loaded === TOTAL_FRAMES) tryInit();
    };
    frames[i] = img;
  }
  setTimeout(tryInit, 15000); // fallback to prevent infinite hang on slow connections
}

loadFrames();

/* ─────────────────────────────────────────────────
   BOOT — called once video is ready (or timed out)
───────────────────────────────────────────────── */
function bootSite() {
  loader.classList.add('hidden');
  drawFrame(0);
  initLenis();
  goToTop();

  // Small delay lets the browser fully paint the layout before measuring sections
  setTimeout(() => {
    positionSections();
    initHeroEntrance();
    initHeroTransition();
    initFrameScrub();
    initSectionAnimations();
    initCounters();
    initMarquee();
    // stats section removed, so no dark overlay
    // Refresh after all triggers are created so positions are accurate
    ScrollTrigger.refresh();
    if (!restoreProjectsSpot()) goToTop();
  }, 100);
  // Second refresh after fonts/layout settle
  setTimeout(() => {
    ScrollTrigger.refresh();
    if (returnSpot) jumpToProjects(returnSpot); // layout may have shifted once fonts/images settled
  }, 900);
}

/* ─────────────────────────────────────────────────
   LENIS SMOOTH SCROLL
   NOTE: Do NOT use scrollerProxy with Lenis — it
   hijacks native scroll events directly. scrollerProxy
   is for custom overflow scroll containers only.
───────────────────────────────────────────────── */
let lenis = null;
function initLenis() {
  lenis = new Lenis({
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
  });

  // Sync Lenis scroll events → ScrollTrigger
  lenis.on('scroll', ScrollTrigger.update);

  // Drive Lenis from GSAP's ticker so they share a clock
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

/* ─────────────────────────────────────────────────
   FRAME SCRUB — bind frame index to scroll progress
───────────────────────────────────────────────── */
function initFrameScrub() {
  ScrollTrigger.create({
    trigger: scrollContainer,
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (self) => seekToProgress(self.progress),
  });
}

/* ─────────────────────────────────────────────────
   HERO CIRCLE-WIPE → CANVAS REVEAL
───────────────────────────────────────────────── */
function initHeroTransition() {
  ScrollTrigger.create({
    trigger: scrollContainer,
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (self) => {
      const p = self.progress;
      heroSection.style.opacity = Math.max(0, 1 - p * 14);
      const wipe   = Math.min(1, Math.max(0, (p - 0.005) / 0.07));
      const radius = wipe * 80;
      canvasWrap.style.clipPath = `circle(${radius}% at 50% 50%)`;
    }
  });
}

/* ─────────────────────────────────────────────────
   HERO ENTRANCE ANIMATION (plays once on load)
───────────────────────────────────────────────── */
function initHeroEntrance() {
  const words    = document.querySelectorAll('.hero-word');
  const tagline  = document.querySelector('.hero-tagline');
  const hint     = document.querySelector('.scroll-indicator');
  const headshot = document.querySelector('.hero-headshot');

  gsap.timeline({ defaults: { ease: 'power4.out' } })
    .to(headshot, { opacity: 1, duration: 1.0, ease: 'power3.out' }, 0.2)
    .to(words,    { y: '0%', opacity: 1, stagger: 0.08, duration: 1.1 }, 0.3)
    .to(tagline,  { y: 0,    opacity: 1, duration: 0.8, ease: 'power3.out' }, '-=0.4')
    .to(hint,     { opacity: 1, duration: 0.6 }, '-=0.3');
}

/* ─────────────────────────────────────────────────
   SECTION POSITIONING
   Absolute-position each section at the midpoint
   of its enter/leave range within the scroll container.
───────────────────────────────────────────────── */
function positionSections() {
  // Stack sections one after another. Each gap is just big enough that while
  // one section is centred on screen, its neighbours stay out of view.
  const vh       = viewH();
  const sections = Array.from(document.querySelectorAll('.scroll-section'));
  const heights  = sections.map(section => {
    section.style.transform = 'none';
    // data-hold="N": keep this section on screen for an extra N% of a screen of scrolling
    section.style.height = '';
    if (section.dataset.hold) {
      const inner = section.querySelector('.section-inner');
      section.style.height = (inner.offsetHeight + vh * parseFloat(section.dataset.hold) / 100) + 'px';
    }
    return section.offsetHeight;
  });
  // For held sections, the visible part is the sticky panel, not the whole section
  const visible = sections.map((section, i) =>
    section.dataset.hold ? section.querySelector('.section-inner').offsetHeight : heights[i]);
  const clearance = h => Math.max(0, (vh - Math.min(h, vh)) / 2);
  // One gap for every pair of sections: big enough that the shortest section,
  // when centred, still hides its neighbours. All sections end up equally spaced.
  const gap = Math.max(...visible.map(clearance)) + vh * 0.32;
  let y = vh * 0.65; // leave room for the circle-wipe reveal
  sections.forEach((section, i) => {
    section.style.top = y + 'px';
    y += heights[i];
    if (i < sections.length - 1) {
      y += gap;
    }
  });
  // Contact is the last section; leave just enough room after it that it ends centred on screen.
  scrollContainer.style.height = (y + clearance(visible[visible.length - 1])) + 'px';
}

window.addEventListener('resize', () => {
  if (!initDone || !lastResizeReal) return;
  positionSections();
  ScrollTrigger.refresh();
});

/* ─────────────────────────────────────────────────
   SECTION ANIMATIONS
   One ScrollTrigger per section using the section
   itself as the trigger element. Since sections are
   position:absolute they have correct viewport coords.
───────────────────────────────────────────────── */
function buildTimeline(type, children) {
  const tl = gsap.timeline({ paused: true });
  switch (type) {
    case 'fade-up':
      tl.from(children, { y: 50,  opacity: 0, stagger: 0.12, duration: 0.9, ease: 'power3.out' }); break;
    case 'slide-left':
      tl.from(children, { x: -80, opacity: 0, stagger: 0.14, duration: 0.9, ease: 'power3.out' }); break;
    case 'slide-right':
      tl.from(children, { x: 80,  opacity: 0, stagger: 0.14, duration: 0.9, ease: 'power3.out' }); break;
    case 'scale-up':
      tl.from(children, { scale: 0.85, opacity: 0, stagger: 0.12, duration: 1.0, ease: 'power2.out' }); break;
    case 'rotate-in':
      tl.from(children, { y: 40, rotation: 3, opacity: 0, stagger: 0.1, duration: 0.9, ease: 'power3.out' }); break;
    case 'stagger-up':
      tl.from(children, { y: 60, opacity: 0, stagger: 0.15, duration: 0.8, ease: 'power3.out' }); break;
    case 'clip-reveal':
      tl.from(children, { clipPath: 'inset(100% 0 0 0)', opacity: 0, stagger: 0.15, duration: 1.2, ease: 'power4.inOut' }); break;
    default:
      tl.from(children, { opacity: 0, stagger: 0.1, duration: 0.8, ease: 'power3.out' });
  }
  return tl;
}

function initSectionAnimations() {
  document.querySelectorAll('.scroll-section').forEach(section => {
    const type    = section.dataset.animation;
    const persist = section.dataset.persist === 'true';
    const sel     = '.section-label, .section-heading, .section-body, .section-note, .section-skills, .fan-row, .project, .album-head, .album-track, .album-hint, .cta-email, .cta-buttons, .stat';
    const children = section.querySelectorAll(sel);
    if (!children.length) return;

    const tl = buildTimeline(type, children);

    ScrollTrigger.create({
      trigger:     section,
      start:       'top 75%',
      end:         'bottom 25%',
      onEnter:      () => { tl.play(); section.style.pointerEvents = 'auto'; },
      onLeave:      () => { if (!persist) { tl.reverse(); section.style.pointerEvents = 'none'; } },
      onEnterBack:  () => { tl.play(); section.style.pointerEvents = 'auto'; },
      onLeaveBack:  () => { if (!persist) { tl.reverse(); section.style.pointerEvents = 'none'; } },
    });
  });
}

/* ─────────────────────────────────────────────────
   COUNTER ANIMATIONS
───────────────────────────────────────────────── */
function initCounters() {
  document.querySelectorAll('.stat-number').forEach(el => {
    const target   = parseFloat(el.dataset.value);
    const decimals = parseInt(el.dataset.decimals || '0');

    ScrollTrigger.create({
      trigger: el.closest('.scroll-section'),
      start: 'top 75%',
      onEnter() {
        gsap.fromTo(el,
          { textContent: 0 },
          {
            textContent: target,
            duration: 2,
            ease: 'power1.out',
            snap: { textContent: decimals === 0 ? 1 : Math.pow(0.1, decimals) },
            onUpdate() {
              const v = parseFloat(el.textContent);
              el.textContent = isNaN(v) ? '0' : v.toFixed(decimals);
            }
          }
        );
      },
      onLeaveBack() { el.textContent = '0'; }
    });
  });
}

/* ─────────────────────────────────────────────────
   MARQUEE
───────────────────────────────────────────────── */
function initMarquee() {
  const text  = marqueeWrap.querySelector('.marquee-text');
  const speed = parseFloat(marqueeWrap.dataset.scrollSpeed) || -30;

  gsap.to(text, {
    xPercent: speed,
    ease: 'none',
    scrollTrigger: { trigger: scrollContainer, start: 'top top', end: 'bottom bottom', scrub: true }
  });

  // Fade in/out across scroll range 25–82%
  const showStart = 0.25, showEnd = 0.82, fade = 0.05;
  ScrollTrigger.create({
    trigger: scrollContainer,
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (self) => {
      const p = self.progress;
      let o = 0;
      if      (p >= showStart && p <= showStart + fade) o = (p - showStart) / fade;
      else if (p > showStart + fade && p < showEnd - fade) o = 1;
      else if (p >= showEnd - fade && p <= showEnd) o = 1 - (p - (showEnd - fade)) / fade;
      marqueeWrap.style.opacity = o;
    }
  });
}

/* ─────────────────────────────────────────────────
   DARK OVERLAY (stats section)
───────────────────────────────────────────────── */
function initDarkOverlay(enter, leave) {
  const fade = 0.04;
  ScrollTrigger.create({
    trigger: scrollContainer,
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (self) => {
      const p = self.progress;
      let o = 0;
      if      (p >= enter - fade && p <= enter) o = (p - (enter - fade)) / fade;
      else if (p > enter && p < leave)          o = 0.92;
      else if (p >= leave && p <= leave + fade) o = 0.92 * (1 - (p - leave) / fade);
      darkOverlay.style.opacity = o;
    }
  });
}

/* ─────────────────────────────────────────────────
   PROJECT ALBUM — endless row: drifts, drags, and loops back to the start.
   Cards keep their place in the grid and are shifted with transform.
───────────────────────────────────────────────── */
const album = (function initAlbum() {
  const track = document.getElementById('album-track');
  const prev  = document.getElementById('album-prev');
  const next  = document.getElementById('album-next');
  if (!track || !prev || !next) return null;

  const cards = [...track.querySelectorAll('.album-card')];
  const N     = cards.length;
  const calm  = window.matchMedia('(prefers-reduced-motion: reduce)');
  const DRIFT = 0.2;   // cards per second
  const LEAD  = 3;     // cards kept to the left of the first visible one
  const wrap  = (n) => ((n % N) + N) % N;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  let pos = 0, vel = 0, target = null, lean = 0, unit = 1;   // pos is measured in cards
  let drag = null, moved = false, hover = false, focused = false, running = false, last = 0;

  track.classList.add('is-endless');

  const slot = (i) => wrap(i - pos + LEAD) - LEAD;
  function draw() {
    cards.forEach((card, i) => {
      card.style.transform = `translate3d(${(slot(i) - i) * unit}px,0,0) skewX(${lean}deg)`;
    });
  }
  function measure() {
    unit = cards[1].offsetLeft - cards[0].offsetLeft || 1;
    draw();
  }
  function goTo(p) {
    vel = 0;
    if (calm.matches) { pos = p; target = null; draw(); } else { target = p; }
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    const from = pos;
    last = now;
    if (!drag) {
      if (target !== null) {
        pos += (target - pos) * (1 - Math.exp(-dt * 8));
        if (Math.abs(target - pos) < 0.001) { pos = target; target = null; }
      } else {
        const rest = hover || focused || calm.matches ? 0 : DRIFT;
        vel += (rest - vel) * (1 - Math.exp(-dt * 2.4));
        pos += vel * dt;
      }
    }
    const speed = dt ? (pos - from) / dt : 0;
    lean += ((calm.matches ? 0 : clamp(speed * -0.9, -7, 7)) - lean) * (1 - Math.exp(-dt * 8));
    if (Math.abs(lean) < 0.01) lean = 0;
    draw();
    requestAnimationFrame(frame);
  }
  // Only animate while the row is on screen
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    } else if (!entry.isIntersecting) {
      running = false;
    }
  }).observe(track);

  const step = (dir) => goTo(Math.round(target ?? pos) + dir);
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  track.addEventListener('keydown', (e) => {
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (dir) { e.preventDefault(); step(dir); }
  });

  // Pause for the mouse and for keyboard focus
  const panel = track.closest('.projects-inner') || track;
  panel.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hover = true; });
  panel.addEventListener('pointerleave', () => { hover = false; });
  panel.addEventListener('focusin', (e) => {
    if (!e.target.matches(':focus-visible')) return;
    focused = true;
    const i = cards.findIndex((card) => card.contains(e.target));
    if (i < 0) return;
    const s = slot(i);
    if (s < 0 || (s + 1) * unit > track.clientWidth) goTo(pos + s);
  });
  panel.addEventListener('focusout', () => { focused = false; });

  // Drag or swipe, then let go to throw
  track.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary) return;
    moved = false;
    target = null;
    vel = 0;
    drag = { id: e.pointerId, x: e.clientX, from: pos, t: performance.now(), at: pos };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!moved && Math.abs(dx) < 6) return;
    moved = true;
    track.classList.add('is-dragging');
    pos = drag.from - dx / unit;
    const now = performance.now();
    const dt = (now - drag.t) / 1000;
    if (dt > 0.008) {
      vel = vel * 0.4 + ((pos - drag.at) / dt) * 0.6;
      drag.t = now;
      drag.at = pos;
    }
    draw();
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    vel = performance.now() - drag.t > 90 || calm.matches ? 0 : clamp(vel, -14, 14);
    drag = null;
    track.classList.remove('is-dragging');
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  track.addEventListener('dragstart', (e) => e.preventDefault());
  // Letting go of a drag over "Learn more" must not open the project
  track.addEventListener('click', (e) => {
    if (!moved) return;
    moved = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  // Trackpad side-scroll, or Shift + wheel
  track.addEventListener('wheel', (e) => {
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
    if (!dx) return;
    e.preventDefault();
    target = null;
    vel = 0;
    pos += dx / unit;
    draw();
  }, { passive: false });

  new ResizeObserver(measure).observe(track);
  measure();

  return {
    get: () => wrap(pos),
    set: (p) => { pos = p; vel = 0; target = null; draw(); },
  };
})();


/* ─────────────────────────────────────────────────
   HERO PHOTO — exactly as tall as the three-line name, 4:5
───────────────────────────────────────────────── */
function sizeHeroPhoto() {
  const photo = document.querySelector('.hero-photo');
  const name  = document.querySelector('.hero-heading');
  if (!photo || !name) return;
  if (window.innerWidth <= 768) { photo.style.width = photo.style.height = ''; return; }
  // Top of "Krish" to the bottom of "Gaunekar" (the EE line below is not included)
  const h = name.offsetHeight;
  photo.style.height = h + 'px';
  photo.style.width  = Math.round(h * 0.8) + 'px';
}
sizeHeroPhoto();
window.addEventListener('resize', () => { if (lastResizeReal) sizeHeroPhoto(); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizeHeroPhoto);


/* ─────────────────────────────────────────────────
   RETURN TO PROJECTS — "← All projects" on a project page
   (or the browser Back button) lands on the album where you left it
───────────────────────────────────────────────── */
const RETURN_KEY = 'kng-projects-spot';

function readSpot() {
  try { return JSON.parse(sessionStorage.getItem(RETURN_KEY) || 'null'); } catch (e) { return null; }
}

// Remember the album position whenever someone opens a project
document.addEventListener('click', (e) => {
  const link = e.target.closest('.album-more');
  if (!link) return;
  try {
    sessionStorage.setItem(RETURN_KEY, JSON.stringify({ albumPos: album ? album.get() : 0, t: Date.now() }));
  } catch (err) { /* storage blocked: we just open at the top */ }
});

function restoreProjectsSpot() {
  const params   = new URLSearchParams(location.search);
  const nav      = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  const cameBack = params.get('back') === 'projects' || (nav && nav.type === 'back_forward');
  if (params.has('back')) history.replaceState(null, '', location.pathname);
  const spot = readSpot();
  if (!cameBack || !spot) return false;

  returnSpot = spot;
  jumpToProjects(spot);
  return true;
}

let returnSpot = null;
function jumpToProjects(spot) {
  const section = document.getElementById('projects-anchor');
  if (!section) return;
  positionSections();
  const y = heroSection.offsetHeight + section.offsetTop + section.offsetHeight / 2 - viewH() / 2;
  window.scrollTo(0, y);
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
  if (album) album.set(spot.albumPos || 0);
  ScrollTrigger.update();
}

// Back/forward from the browser's page cache: the page is already where it was
window.addEventListener('pageshow', (e) => { if (e.persisted) ScrollTrigger.refresh(); });
