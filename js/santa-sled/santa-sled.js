// Santa sled easter egg: a small voxel sled pulled by Sasha the husky and four reindeer now and then flies across the
// Home page. Clicking it goes full screen, lifts the sled up while the page drops away into the
// stars, then loads the game (santa-game.js and three.js) on demand. Nothing heavy loads until
// that click. Test it with ?santa=1 on the page URL, or pondSanta.fly() / pondSanta.play()
// in the console.

import { makeTeam } from './voxel-models.js?v=20261129n';

const VERSION = '20261129n';

// When the sled shows up. Months are 1-12.
const SCHEDULE = {
    seasonStart: { month: 11, day: 20 },
    seasonEnd: { month: 1, day: 6 },
    firstDelaySec: [15, 15],
    repeatSec: [60, 180],
    retrySec: 10,
    flightSec: 11
};

const Z_TOP = 2147483000;

// Optional hooks a host page can set on window.santaHooks before the sled launches:
//   launch()  the sled was clicked (pause your own audio and animation here)
//   ready()   the game is on screen (stop rendering anything hidden behind it)
//   exit()    the game closed and the page is coming back (resume)
//   stars()   [{x, y, near}] in 0..1 screen space: stars already showing, so the launch starfield
//             can pick up exactly where the page's own sky leaves off
const hook = (name, ...args) => {
    try { const h = window.santaHooks && window.santaHooks[name]; return h ? h(...args) : undefined; } catch (e) { return undefined; }
};

let flying = false;
let launching = false;
let timer = 0;

function rand(a, b) {
    return a + Math.random() * (b - a);
}

function inSeason(date = new Date()) {
    const md = (date.getMonth() + 1) * 100 + date.getDate();
    const start = SCHEDULE.seasonStart.month * 100 + SCHEDULE.seasonStart.day;
    const end = SCHEDULE.seasonEnd.month * 100 + SCHEDULE.seasonEnd.day;
    return start <= end ? (md >= start && md <= end) : (md >= start || md <= end);
}

// Where the sled is running. On Pond it flies only over the Home panel and the game uses Pond's
// global scoreboard. Anywhere else, the script tag can say where it may fly and what to call
// the way back, e.g. on a portfolio:
//   <script type="module" src="js/santa-sled/santa-sled.js" data-home="#home"
//           data-exit-label="Back to the site" data-global-scores="off"></script>
// data-home is a selector for an element that must be showing (not hidden) for a flyby.
const TAG = document.querySelector('script[src*="santa-sled.js"]');
const SITE = {
    pond: !!document.getElementById('TopNavBar') || !TAG || !TAG.dataset.home,
    home: TAG && TAG.dataset.home,
    exitLabel: (TAG && TAG.dataset.exitLabel) || 'Back to Pond',
    globalScores: !(TAG && TAG.dataset.globalScores === 'off')
};

function onHomePanel() {
    if (SITE.home) {
        const el = document.querySelector(SITE.home);
        return !!el && !el.hidden && el.offsetParent !== null;
    }
    if (!document.getElementById('TopNavBar')) {
        return false;
    }
    const home = document.querySelector('#TopNavBar a[href="#home"]');
    return !!home && home.classList.contains('active');
}

function schedule(sec) {
    clearTimeout(timer);
    timer = setTimeout(tick, sec * 1000);
}

function tick() {
    if (!inSeason()) {
        return;
    }
    if (flying || launching || document.visibilityState !== 'visible' || !onHomePanel()) {
        schedule(SCHEDULE.retrySec);
        return;
    }
    fly();
    schedule(rand(SCHEDULE.repeatSec[0], SCHEDULE.repeatSec[1]));
}

// ---------------------------------------------------------------------------------------------
// Flat voxel drawing: each voxel is a cube seen from the front with its top and right side showing.

function shade(hex, f) {
    const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
    const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
    const b = Math.min(255, Math.round((hex & 255) * f));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function drawModel(model, s) {
    const d = 0.45;
    const b = model.bounds();
    const depth = b.maxZ - b.minZ + 1;
    const w = Math.ceil((b.maxX - b.minX + 1 + depth * d) * s) + 2;
    const h = Math.ceil((b.maxY - b.minY + 1 + depth * d) * s) + 2;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const zRef = b.maxZ + 1;
    const P = (X, Y, Z) => [
        1 + (X - b.minX) * s + (zRef - Z) * d * s,
        1 + (b.maxY + 1 - Y) * s + (depth - (zRef - Z)) * d * s
    ];
    const quad = (pts, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.6;
        ctx.stroke();
    };
    const vox = model.voxels().sort((a, c) => (a.z - c.z) || (a.y - c.y) || (a.x - c.x));
    for (const v of vox) {
        const { x, y, z, c } = v;
        if (!model.has(x, y + 1, z)) {
            quad([P(x, y + 1, z + 1), P(x + 1, y + 1, z + 1), P(x + 1, y + 1, z), P(x, y + 1, z)], shade(c, 1.22));
        }
        if (!model.has(x + 1, y, z)) {
            quad([P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x + 1, y + 1, z), P(x + 1, y, z)], shade(c, 0.7));
        }
        if (!model.has(x, y, z + 1)) {
            quad([P(x, y, z + 1), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], shade(c, 1));
        }
    }
    return canvas;
}

let frames = null;

function teamFrames() {
    if (!frames) {
        const s = Math.max(3, Math.round(Math.min(window.innerWidth, 1920) / 400));
        frames = [drawModel(makeTeam(0), s), drawModel(makeTeam(1), s)];
    }
    return frames;
}

// ---------------------------------------------------------------------------------------------
// The flyby

// Drop a canvas and release its pixel buffer right away rather than whenever GC gets to it.
function freeCanvas(c) {
    if (!c) return;
    c.width = 0;
    c.height = 0;
    c.remove();
}

function fly() {
    if (flying || launching) {
        return;
    }
    flying = true;
    const [f0, f1] = teamFrames();
    const sled = document.createElement('canvas');
    sled.width = f0.width;
    sled.height = f0.height;
    sled.setAttribute('role', 'button');
    sled.setAttribute('aria-label', "Santa's sled");
    sled.title = '';
    Object.assign(sled.style, {
        position: 'fixed', left: '0', top: '0', zIndex: String(Z_TOP + 2), cursor: 'pointer',
        imageRendering: 'pixelated', willChange: 'transform', filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.35))'
    });
    const trail = document.createElement('canvas');
    Object.assign(trail.style, { position: 'fixed', inset: '0', zIndex: String(Z_TOP + 1), pointerEvents: 'none' });
    trail.width = window.innerWidth;
    trail.height = window.innerHeight;
    document.documentElement.appendChild(trail);
    document.documentElement.appendChild(sled);
    const sctx = sled.getContext('2d');
    const tctx = trail.getContext('2d');

    const leftToRight = Math.random() < 0.6;
    const w = sled.width;
    const startX = leftToRight ? -w - 20 : window.innerWidth + 20;
    const endX = leftToRight ? window.innerWidth + 40 : -w - 40;
    const baseY = window.innerHeight * rand(0.08, 0.22);
    const sparks = [];
    const t0 = performance.now();
    let last = t0;
    let frameIndex = 0;
    let frameTime = 0;
    let done = false;
    const state = { x: startX, y: baseY, leftToRight };

    const finish = () => {
        if (done) return;
        done = true;
        freeCanvas(sled);
        freeCanvas(trail);
        flying = false;
    };

    sled.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (done) return;
        done = true;
        freeCanvas(trail);
        launch(sled, state);
    });

    const step = (now) => {
        if (done) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const p = (now - t0) / (SCHEDULE.flightSec * 1000);
        if (p >= 1) {
            finish();
            return;
        }
        state.x = startX + (endX - startX) * p;
        state.y = baseY + Math.sin(p * Math.PI * 3) * 18 - Math.sin(p * Math.PI) * 30;
        const tilt = Math.cos(p * Math.PI * 3) * (leftToRight ? -3 : 3);
        sled.style.transform = 'translate(' + state.x.toFixed(1) + 'px,' + state.y.toFixed(1) + 'px) rotate(' + tilt.toFixed(2) + 'deg)' + (leftToRight ? '' : ' scaleX(-1)');
        frameTime += dt;
        if (frameTime > 0.12) {
            frameTime = 0;
            frameIndex ^= 1;
        }
        sctx.clearRect(0, 0, sled.width, sled.height);
        sctx.drawImage(frameIndex ? f1 : f0, 0, 0);

        const tailX = leftToRight ? state.x + w * 0.05 : state.x + w * 0.95;
        for (let i = 0; i < 2; i++) {
            sparks.push({
                x: tailX + rand(-4, 4), y: state.y + sled.height * rand(0.55, 0.9),
                vx: rand(-20, 20), vy: rand(10, 40), life: 1, size: rand(2, 5),
                gold: Math.random() < 0.35
            });
        }
        tctx.clearRect(0, 0, trail.width, trail.height);
        for (let i = sparks.length - 1; i >= 0; i--) {
            const sp = sparks[i];
            sp.life -= dt * 0.8;
            if (sp.life <= 0) {
                sparks.splice(i, 1);
                continue;
            }
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            tctx.globalAlpha = sp.life;
            tctx.fillStyle = sp.gold ? '#ffd54f' : '#ffffff';
            tctx.fillRect(sp.x, sp.y, sp.size, sp.size);
        }
        tctx.globalAlpha = 1;
        requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

// ---------------------------------------------------------------------------------------------
// Launch: full screen, the sled climbs, the page sinks out of view, the stars come out.

function makeStarfield() {
    const canvas = document.createElement('canvas');
    Object.assign(canvas.style, { position: 'fixed', inset: '0', zIndex: '-1', pointerEvents: 'none', background: '#050914' });
    document.documentElement.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    // Start from the host page's own stars when it offers them, then fill in the rest of the sky.
    const seeded = (hook('stars') || []).slice(0, 220).map((p) => ({
        x: p.x, y: p.y, s: p.near > 0.5 ? 3 : 2, a: rand(0.55, 1), tw: rand(0, 6.28), depth: 0.6 + (p.near || 0) * 1.6
    }));
    const stars = seeded.concat(Array.from({ length: Math.max(0, 260 - seeded.length) }, () => {
        const s = Math.random() < 0.85 ? 2 : 3;
        return { x: Math.random(), y: Math.random(), s, a: rand(0.35, 1), tw: rand(0, 6.28), depth: s === 3 ? 2 : rand(0.5, 1.4) };
    }));
    let running = true;
    let speed = 40;
    let shown = speed;
    let last = performance.now();
    const draw = (now) => {
        if (!running) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        }
        shown += (speed - shown) * Math.min(1, dt * 4);
        const w = canvas.width, h = canvas.height;
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#02040c');
        g.addColorStop(1, '#0b1838');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Stars fall past as the sled climbs. The faster we go the longer they streak, nearer stars
        // faster than distant ones, so the climb really feels like speed.
        const streak = Math.max(0, Math.abs(shown) - 60) * 0.11;
        ctx.lineCap = 'round';
        for (const st of stars) {
            st.y += (shown * st.depth * dt) / h;
            st.y = ((st.y % 1) + 1) % 1;
            const x = Math.round(st.x * w), y = st.y * h;
            const a = st.a * (0.75 + 0.25 * Math.sin(now / 400 + st.tw));
            const len = streak * st.depth;
            if (len > 1.5) {
                const dir = shown > 0 ? -1 : 1;
                const grad = ctx.createLinearGradient(x, y, x, y + dir * len);
                grad.addColorStop(0, 'rgba(255,255,255,' + a.toFixed(3) + ')');
                grad.addColorStop(1, 'rgba(180,210,255,0)');
                ctx.strokeStyle = grad;
                ctx.lineWidth = st.s * 0.8;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x, y + dir * len);
                ctx.stroke();
            } else {
                ctx.globalAlpha = a;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(x, Math.round(y), st.s, st.s);
                ctx.globalAlpha = 1;
            }
        }
        requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
    return {
        canvas,
        setSpeed(v) { speed = v; },
        remove() { running = false; freeCanvas(canvas); }
    };
}

const saved = {};

function sinkPage() {
    const html = document.documentElement;
    const body = document.body;
    saved.htmlOverflow = html.style.overflow;
    saved.bodyTransform = body.style.transform;
    saved.bodyTransition = body.style.transition;
    saved.bodyOrigin = body.style.transformOrigin;
    html.style.overflow = 'hidden';
    body.style.transition = 'transform 2.6s cubic-bezier(.45,0,.75,.35)';
    body.style.transform = 'translateY(0)';
    void body.offsetHeight;
    body.style.transform = 'translateY(115vh)';
}

function raisePage(stars) {
    const html = document.documentElement;
    const body = document.body;
    hook('exit');
    // The page glides back up and fades in while the starry backdrop fades away behind it.
    saved.bodyOpacity = saved.bodyOpacity === undefined ? body.style.opacity : saved.bodyOpacity;
    body.style.transition = 'none';
    body.style.opacity = '0';
    void body.offsetHeight;
    body.style.transition = 'transform 1.8s cubic-bezier(.2,.7,.25,1), opacity 1.6s ease';
    body.style.transform = 'translateY(0)';
    body.style.opacity = '1';
    if (stars) {
        stars.setSpeed(-700);
        stars.canvas.style.transition = 'opacity 1.9s ease';
        requestAnimationFrame(() => { stars.canvas.style.opacity = '0'; });
    }
    setTimeout(() => {
        body.style.opacity = saved.bodyOpacity || '';
        saved.bodyOpacity = undefined;
        body.style.transition = saved.bodyTransition || '';
        body.style.transform = saved.bodyTransform || '';
        body.style.transformOrigin = saved.bodyOrigin || '';
        html.style.overflow = saved.htmlOverflow || '';
        if (stars) stars.remove();
        launching = false;
        schedule(rand(SCHEDULE.repeatSec[0], SCHEDULE.repeatSec[1]));
    }, 2000);
}

function wait(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

// Phones play sideways. Android allows locking the orientation once in full screen; iPhones
// don't, so there the game shows a "turn your phone" prompt instead. Leaving full screen
// releases the lock by itself.
function lockLandscape() {
    try {
        const o = screen.orientation;
        if (o && o.lock && window.matchMedia('(pointer: coarse)').matches) o.lock('landscape').catch(() => {});
    } catch (e) {
        // not supported here
    }
}

function enterFullscreen() {
    return new Promise((resolve) => {
        const el = document.documentElement;
        if (document.fullscreenElement || !el.requestFullscreen) {
            resolve();
            return;
        }
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            document.removeEventListener('fullscreenchange', finish);
            resolve();
        };
        document.addEventListener('fullscreenchange', finish);
        setTimeout(finish, 900);
        try {
            const req = el.requestFullscreen({ navigationUI: 'hide' });
            if (req && req.catch) req.catch(finish);
        } catch (e) {
            // Full screen is a nice-to-have; the game runs in the window without it.
            finish();
        }
    });
}

async function launch(sled, state) {
    if (launching) return;
    launching = true;
    flying = false;
    clearTimeout(timer);
    hook('launch');
    // Start downloading the game straight away, but go full screen first and let the page
    // settle at its new size, so the take-off itself runs without a jump.
    const gameModule = import('./santa-game.js?v=' + VERSION);
    const oldW = window.innerWidth;
    const oldH = window.innerHeight;
    let hovering = true;
    const hover = (now) => {
        if (!hovering) return;
        const bob = Math.sin(now / 180) * 4;
        sled.style.transform = 'translate(' + state.x.toFixed(1) + 'px,' + (state.y + bob).toFixed(1) + 'px)' + (state.leftToRight ? '' : ' scaleX(-1)');
        requestAnimationFrame(hover);
    };
    requestAnimationFrame(hover);
    await enterFullscreen();
    lockLandscape();
    await wait(350);
    hovering = false;
    state.x *= window.innerWidth / oldW;
    state.y *= window.innerHeight / oldH;
    const stars = makeStarfield();
    sinkPage();

    // The sled noses up and climbs out of the top of the screen.
    const startX = state.x;
    const startY = state.y;
    const targetX = window.innerWidth / 2 - sled.width / 2;
    const t0 = performance.now();
    const dur = 2600;
    await new Promise((resolve) => {
        const step = (now) => {
            const p = Math.min(1, (now - t0) / dur);
            const e = p * p * (3 - 2 * p);
            const x = startX + (targetX - startX) * Math.min(1, e * 1.4);
            const y = startY + 30 * Math.sin(p * Math.PI) - e * e * (startY + sled.height + window.innerHeight * 0.4);
            const ang = (state.leftToRight ? -1 : 1) * Math.min(35, e * 50);
            sled.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + ang.toFixed(1) + 'deg)' + (state.leftToRight ? '' : ' scaleX(-1)');
            stars.setSpeed(40 + e * e * 1400);
            if (p < 1) requestAnimationFrame(step);
            else resolve();
        };
        requestAnimationFrame(step);
    });
    freeCanvas(sled);

    let mod;
    try {
        [mod] = await Promise.all([gameModule, wait(200)]);
    } catch (err) {
        console.error('[Santa] Could not load the game', err);
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        raisePage(stars);
        return;
    }
    mod.startGame({
        exitLabel: SITE.exitLabel,
        globalScores: SITE.globalScores,
        onReady: () => { stars.setSpeed(0); hook('ready'); },
        onExit: () => {
            if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
            }
            raisePage(stars);
        }
    });
}

// ---------------------------------------------------------------------------------------------

function init() {
    window.pondSanta = {
        fly,
        play: () => launch(document.createElement('canvas'), { x: window.innerWidth / 2, y: 80, leftToRight: true }),
        version: VERSION
    };
    const params = new URLSearchParams(window.location.search);
    if (params.get('santa') === '1') {
        const waitForHome = () => (onHomePanel() ? fly() : setTimeout(waitForHome, 500));
        setTimeout(waitForHome, 1500);
        return;
    }
    if (inSeason()) {
        schedule(rand(SCHEDULE.firstDelaySec[0], SCHEDULE.firstDelaySec[1]));
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
