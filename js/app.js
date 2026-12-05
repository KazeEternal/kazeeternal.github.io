// Site shell: menu, hash router, the display area that sections load into, the classic/console
// switch, and controller + keyboard input for both views.

import { SECTIONS, VIEWS, loadCounts } from './views.js';
import { Pad } from './gamepad.js';
import { glyph, prompts, setGlyphStyle } from './glyphs.js';
import { Cursor } from './cursor.js';
import './rowglow.js';
import { Music, audioContext } from './music.js';

const root = document.documentElement;
const $ = (s) => document.querySelector(s);
const menu = $('#menu');
const body = $('#display-body');
const progress = $('#display-progress');
const toggle = $('#mode-toggle');
let hub = null;
let current = { section: null, sub: null };
let navToken = 0;
let freshView = false; // a page just appeared: the first d-pad press goes to its starting element

$('#year').textContent = new Date().getFullYear();
const clockEl = $('#hud-clock');
const tickClock = () => { clockEl.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
tickClock(); setInterval(tickClock, 15000);

/* ---------------- menu ---------------- */
menu.innerHTML = SECTIONS.map((s) => `
    <a class="pill-btn" href="#/${s.id}" data-section="${s.id}"><span class="ico" aria-hidden="true">${s.icon}</span>${s.label}</a>`).join('');

/* ---------------- routing ---------------- */
function parseHash() {
    let h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    const legacy = { career: 'credits', gaming: 'trophies', hobbies: 'about/play', contact: 'home' };
    if (legacy[h]) h = legacy[h];
    const [section, ...rest] = h.split('/');
    const known = SECTIONS.some((s) => s.id === section);
    return { section: known ? section : 'home', sub: known ? rest.join('/') || null : null };
}

async function route() {
    const { section, sub } = parseHash();
    const same = current.section === section && current.sub === sub;
    current = { section, sub };
    menu.querySelectorAll('[data-section]').forEach((a) => a.classList.toggle('is-active', a.dataset.section === section));
    const idx = SECTIONS.findIndex((s) => s.id === section);
    hub?.select(idx, true);
    if (root.dataset.mode === 'console') {
        // In the 3D view the display opens over the world, except for a bare #/home on first load.
        if (openOnRoute) setOpen(true);
        openOnRoute = true;
    }
    if (!same || !body.children.length) await load(section, sub);
}
let openOnRoute = !!location.hash && location.hash !== '#/home' && location.hash !== '#';

async function load(section, sub) {
    const token = ++navToken;
    const s = SECTIONS.find((x) => x.id === section);
    document.title = `${s.label} · Kyle Peplow`;
    // The loader: old content steps out while the bar fills, then the new page rises in.
    progress.style.opacity = 1;
    progress.style.width = '35%';
    const old = body.firstElementChild;
    if (old) old.classList.add('leaving');
    const [view] = await Promise.all([
        VIEWS[section](sub || undefined).catch((e) => ({ html: `<div class="view"><div class="callout">Something went wrong loading this page: ${e.message}</div></div>` })),
        new Promise((r) => setTimeout(r, old ? 220 : 0))
    ]);
    if (token !== navToken) return;
    progress.style.width = '100%';
    body.innerHTML = view.html;
    view.after?.(body);
    freshView = true;
    // Keep controller focus on the page after a tab switch, so the d-pad carries on from the tab.
    if (root.classList.contains('pad-active') && !Cursor.on && (!document.activeElement || document.activeElement === document.body))
        body.querySelector('.tabs .is-active, .side .is-active')?.focus({ preventScroll: true });
    renderBar();
    const scroller = root.dataset.mode === 'console' ? $('#display') : window;
    if (!sub || !old) scroller.scrollTo({ top: 0, behavior: 'instant' });
    else scroller.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => { progress.style.opacity = 0; }, 350);
    setTimeout(() => { if (token === navToken) progress.style.width = '0'; }, 800);
}

window.addEventListener('hashchange', route);

/* ---------------- console (3D) view ---------------- */
function setOpen(open) {
    document.body.classList.toggle('display-open', open);
    hub?.setOpen(open);
    if (open) { freshView = true; setTimeout(() => body.focus({ preventScroll: true }), 50); }
    renderBar();
}
$('#display-close').addEventListener('click', () => setOpen(false));

function updateHud(i) {
    const s = SECTIONS[i];
    $('#hud-icon').textContent = s.icon;
    $('#hud-name').textContent = s.label;
    $('#hud-blurb').textContent = s.blurb;
}
function renderPrompts() {
    const pad = Pad.connected;
    $('#hud-prompts').innerHTML = pad
        ? prompts([['a', 'Open'], [['lb', 'rb'], 'Browse'], ['r3', 'Cursor'], ['select', 'Music'], ['y', 'Classic view']])
        : `<span><span class="kbd">←</span><span class="kbd">→</span> Browse</span><span><span class="kbd">Enter</span> Open</span><span><span class="kbd">Esc</span> Back</span><span>🎮 Controller ready</span>`;
    $('#close-glyph').innerHTML = pad ? glyph('b') : '<span class="kbd">Esc</span>';
    renderBar();
}
// The contextual button bar along the bottom of the screen while a controller is in use.
function subTabs() { return [...body.querySelectorAll('.tabs .pill-btn, .side .side-link')]; }
function renderBar() {
    const bar = $('#pad-bar');
    if (!Pad.connected) { bar.hidden = true; return; }
    bar.hidden = false;
    let list;
    if (Cursor.on) list = [['ls', 'Move cursor'], ['a', 'Click'], ['rs', 'Scroll'], ['r3', 'Exit cursor']];
    else if (consoleMenuActive()) list = [[['lb', 'rb'], 'Browse'], ['a', 'Open'], ['r3', 'Cursor'], ['select', 'Music'], ['y', 'Classic view']];
    else {
        list = [['dpad', 'Move'], ['a', 'Select'], ['b', 'Back'], [['lb', 'rb'], 'Section']];
        if (subTabs().length > 1) list.push([['lt', 'rt'], 'Tab']);
        list.push(['rs', 'Scroll'], ['r3', 'Cursor'], ['select', 'Music'], ['y', root.dataset.mode === 'console' ? 'Classic view' : '3D view']);
    }
    bar.innerHTML = prompts(list);
}
// L2 / R2: step through the tabs or side links of the open page (By year / By area, About tabs...).
function stepTab(dir) {
    const tabs = subTabs();
    if (tabs.length < 2) return;
    const i = Math.max(0, tabs.findIndex((t) => t.classList.contains('is-active')));
    const next = tabs[(i + dir + tabs.length) % tabs.length];
    next.click();
    say(next.textContent.trim().replace(/\s+/g, ' ').slice(0, 40));
}

async function startConsole() {
    if (hub) return;
    try {
        const { createHub } = await import('./hub3d.js');
        hub = createHub($('#hub'), SECTIONS, {
            onFocus: (i) => {
                updateHud(i);
                if (!document.body.classList.contains('display-open')) menu.querySelectorAll('[data-section]').forEach((el, k) => el.classList.toggle('is-active', k === i));
            },
            onOpen: (i) => {
                const id = SECTIONS[i].id;
                if (current.section === id && body.children.length) setOpen(true);
                else { openOnRoute = true; location.hash = `#/${id}`; }
            }
        });
        const i = Math.max(0, SECTIONS.findIndex((s) => s.id === current.section));
        hub.select(i, true);
        updateHud(i);
        renderPrompts();
    } catch (e) {
        console.warn('3D view unavailable, using the classic view.', e);
        setMode('classic', false);
    }
}
function stopConsole() {
    hub?.dispose();
    hub = null;
    document.body.classList.remove('display-open');
}

/* ---------------- full screen on phones (3D view) ---------------- */
// Phones get the whole screen in the 3D view: the first tap (or picking 3D) asks the browser for full
// screen, and the ⛶ button toggles it. iPhones don't allow it for pages, so there the layout just fills
// the visible screen (and it opens edge to edge when saved to the home screen).
const phone = matchMedia('(pointer: coarse) and (max-width: 900px), (pointer: coarse) and (max-height: 500px)');
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
const fsOK = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
const fsBtn = $('#fs-toggle');
function enterFullscreen() {
    if (!fsOK || fsEl() || root.dataset.mode !== 'console' || !phone.matches) return;
    const el = document.documentElement;
    try { (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' })?.catch?.(() => {}); } catch { /* refused */ }
}
function exitFullscreen() {
    if (!fsEl()) return;
    try { (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {}); } catch { /* ignore */ }
}
const syncFs = () => {
    fsBtn.hidden = !(fsOK && phone.matches && root.dataset.mode === 'console');
    fsBtn.classList.toggle('is-active', !!fsEl());
    root.classList.toggle('is-fullscreen', !!fsEl());
};
fsBtn.addEventListener('click', () => (fsEl() ? exitFullscreen() : enterFullscreen()));
['fullscreenchange', 'webkitfullscreenchange'].forEach((t) => document.addEventListener(t, syncFs));
phone.addEventListener?.('change', syncFs);
window.addEventListener('pointerup', (e) => {
    if (e.target?.closest?.('#mode-toggle, #fs-toggle, #welcome')) return;
    enterFullscreen();
}, { once: true, capture: true });

function setMode(mode, remember = true) {
    root.dataset.mode = mode;
    if (remember) try { localStorage.setItem('kp.mode', mode); } catch { /* private mode */ }
    toggle.innerHTML = mode === 'console' ? '<span aria-hidden="true">📄</span> Classic view' : '<span aria-hidden="true">🕹️</span> 3D view';
    if (mode === 'console') { startConsole(); setOpen(false); } else { stopConsole(); exitFullscreen(); }
    renderBar();
    syncFs();
}
toggle.addEventListener('click', () => { setMode(root.dataset.mode === 'console' ? 'classic' : 'console'); enterFullscreen(); });

/* ---------------- input: keyboard ---------------- */
function consoleMenuActive() { return root.dataset.mode === 'console' && !document.body.classList.contains('display-open'); }
function step(dir) {
    const i = SECTIONS.findIndex((s) => s.id === current.section);
    const n = (i + dir + SECTIONS.length) % SECTIONS.length;
    if (consoleMenuActive()) { hub?.select(n); return; }
    location.hash = `#/${SECTIONS[n].id}`;
}
function back() {
    if (root.dataset.mode === 'console' && document.body.classList.contains('display-open')) {
        if (current.sub) history.back(); else setOpen(false);
    } else if (current.sub) history.back();
    else if (current.section !== 'home') location.hash = '#/home';
}

document.addEventListener('keydown', (e) => {
    if (santaActive || e.target.closest('input, textarea, select')) return;
    if (consoleMenuActive() && hub) {
        if (e.key === 'ArrowLeft' || e.key === 'a') { hub.prev(); e.preventDefault(); }
        else if (e.key === 'ArrowRight' || e.key === 'd') { hub.next(); e.preventDefault(); }
        else if (e.key === 'Enter' || e.key === ' ') { hub.open(); e.preventDefault(); }
        return;
    }
    if (e.key === 'Escape') back();
});

/* ---------------- input: controller ---------------- */
const toast = $('#pad-toast');
function say(text) {
    toast.textContent = text;
    toast.classList.add('is-shown');
    clearTimeout(say.t);
    say.t = setTimeout(() => toast.classList.remove('is-shown'), 2600);
}
Pad.on('connect', (name) => { say(`🎮 Controller connected${name ? ': ' + name : ''}`); renderPrompts(); });
Pad.on('style', (s) => { setGlyphStyle(s); root.dataset.pad = s; renderPrompts(); });
Pad.on('disconnect', () => { say('Controller disconnected'); if (!Pad.connected && Cursor.on) toggleCursor(); renderPrompts(); });
function toggleCursor() {
    Pad.cursorMode = Cursor.toggle();
    say(Cursor.on ? 'Cursor on' : 'Cursor off');
    renderBar();
}

function focusables() {
    const scope = [menu, $('.topbar-tools')];
    if (root.dataset.mode !== 'console' || document.body.classList.contains('display-open')) scope.push($('#display'));
    return scope.flatMap((el) => [...el.querySelectorAll('a[href], button:not([disabled]), [tabindex="0"]')])
        .filter((el) => el.offsetParent !== null || getComputedStyle(el).position === 'fixed');
}
// Spatial navigation: move focus to the nearest control in the pushed direction.
function moveFocus(dx, dy) {
    const start = body.querySelector('[data-pad-start]');
    if (freshView && start && start.offsetParent !== null) {
        freshView = false;
        start.focus({ preventScroll: true });
        start.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
    }
    freshView = false;
    const items = focusables();
    const cur = document.activeElement && items.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) { (start || items.find((el) => el.closest('#display')) || items[0])?.focus(); return; }
    const up = dy < 0 && cur.dataset.padUp && body.querySelector(cur.dataset.padUp);
    if (up) { up.focus({ preventScroll: true }); up.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
    const a = cur.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of items) {
        if (el === cur) continue;
        const b = el.getBoundingClientRect();
        const bx = b.left + b.width / 2, by = b.top + b.height / 2;
        const along = (bx - ax) * dx + (by - ay) * dy;
        if (along <= 4) continue;
        const across = Math.abs((bx - ax) * dy) + Math.abs((by - ay) * dx);
        const score = along + across * 2.2;
        if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) {
        best.focus({ preventScroll: true });
        best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
}

Pad.on('button', (btn) => {
    if (santaActive) return;
    root.classList.add('pad-active');
    if (welcomeOpen) { if (btn === 'a') closeWelcome(true); else if (btn === 'b') closeWelcome(false); return; }
    if (btn === 'r3') { toggleCursor(); return; }
    if (Cursor.on && btn === 'a') { Cursor.click(); return; }
    if (consoleMenuActive() && hub) {
        if (btn === 'left' || btn === 'lb') hub.prev();
        else if (btn === 'right' || btn === 'rb') hub.next();
        else if (btn === 'a') hub.open();
        else if (btn === 'up' || btn === 'down') menu.querySelector('.is-active')?.focus();
        else if (btn === 'y') setMode('classic');
        return;
    }
    switch (btn) {
        case 'up': moveFocus(0, -1); break;
        case 'down': moveFocus(0, 1); break;
        case 'left': moveFocus(-1, 0); break;
        case 'right': moveFocus(1, 0); break;
        case 'a': document.activeElement?.click?.(); break;
        case 'b': back(); break;
        case 'lb': step(-1); break;
        case 'rb': step(1); break;
        case 'lt': stepTab(-1); break;
        case 'rt': stepTab(1); break;
        case 'y': setMode(root.dataset.mode === 'console' ? 'classic' : 'console'); break;
        case 'start': location.hash = '#/home'; break;
    }
});
Pad.on('stick', (x, y) => { if (Cursor.on) Cursor.stick(x, y); });
Pad.on('scroll', (dy) => {
    if (santaActive) return;
    const scroller = root.dataset.mode === 'console' ? $('#display') : window;
    scroller.scrollBy({ top: dy, behavior: 'instant' });
});
Pad.on('look', (x, y) => { if (!santaActive) hub?.look(x, y); });
window.addEventListener('mousemove', (e) => { if (e.isTrusted) root.classList.remove('pad-active'); }, { passive: true });

/* ---------------- music ---------------- */
// Ethereal background music. On by default in the 3D view, off in the classic view, and it
// remembers your choice. Browsers only allow sound after an interaction, so it starts on the first one.
const musicBtn = $('#music-toggle');
const musicPref = () => { try { return localStorage.getItem('kp.music'); } catch { return null; } };
const wantMusic = () => (musicPref() ?? (root.dataset.mode === 'console' ? 'on' : 'off')) === 'on';
function toggleMusic() {
    const on = Music.toggle();
    try { localStorage.setItem('kp.music', on ? 'on' : 'off'); } catch { /* private mode */ }
    say(on ? '♪ Music on' : 'Music off');
}
Music.onChange((on) => { musicBtn.setAttribute('aria-pressed', on); musicBtn.classList.toggle('is-on', on); });
musicBtn.addEventListener('click', toggleMusic);
const firstTouch = (e) => {
    if (e.target?.closest?.('#music-toggle, #welcome')) return;
    if (wantMusic()) Music.start();
};
['pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, firstTouch, { once: true, capture: true }));
Pad.on('button', (btn) => {
    if (welcomeOpen || santaActive) return;
    if (btn === 'select') toggleMusic();
    else if (!Music.on && wantMusic() && !toggleMusic.tried) { toggleMusic.tried = true; Music.start(); }
});

/* ---------------- Santa game ---------------- */
// The sled game takes over the screen: hold the music and sounds, stop drawing the ring, and ignore
// our own controls until it closes. Its launch starfield picks up from the ring's own stars.
let santaActive = false;
window.santaHooks = {
    // (the launch moves the whole page down; .santa-launch keeps our fixed layers from being clipped)
    launch() { santaActive = true; root.classList.add('santa-launch'); Music.suspend(); if (Cursor.on) toggleCursor(); },
    ready() { hub?.pause(true); },
    exit() { hub?.pause(false); Music.resume(); setTimeout(() => { santaActive = false; root.classList.remove('santa-launch'); }, 2100); },
    stars() { return root.dataset.mode === 'console' ? hub?.screenStars() || [] : []; }
};

/* ---------------- welcome ---------------- */
// Shown when the 3D view starts. Browsers only allow sound after a click or key press, so this doubles
// as that first press, and it gives anyone who'd rather skip the 3D view an easy way out.
const welcome = $('#welcome');
let welcomeOpen = false;
function renderWelcomeHint() {
    $('#welcome-hint').innerHTML = Pad.connected
        ? prompts([['a', '3D view'], ['b', 'Classic view']])
        : '<span class="kbd">Enter</span> 3D view <span class="kbd">Esc</span> Classic view';
}
function openWelcome() {
    welcomeOpen = true;
    $('#welcome-sound').checked = musicPref() !== 'off';
    renderWelcomeHint();
    welcome.hidden = false;
    requestAnimationFrame(() => welcome.classList.add('is-in'));
    setTimeout(() => $('#welcome-enter').focus({ preventScroll: true }), 60);
}
function closeWelcome(enter3d) {
    if (!welcomeOpen) return;
    welcomeOpen = false;
    const sound = $('#welcome-sound').checked;
    try { audioContext().resume(); } catch { /* no audio */ }
    welcome.classList.remove('is-in');
    welcome.classList.add('is-out');
    setTimeout(() => { welcome.hidden = true; welcome.classList.remove('is-out'); }, 450);
    if (enter3d) {
        try { localStorage.setItem('kp.music', sound ? 'on' : 'off'); } catch { /* private mode */ }
        if (sound) Music.start();
        enterFullscreen();
    } else setMode('classic');
}
$('#welcome-enter').addEventListener('click', () => closeWelcome(true));
$('#welcome-classic').addEventListener('click', () => closeWelcome(false));
document.addEventListener('keydown', (e) => {
    if (!welcomeOpen) return;
    if (e.key === 'Escape') { closeWelcome(false); e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.key === 'Enter' && !e.target.closest('#welcome-classic, .welcome__sound')) { closeWelcome(true); e.preventDefault(); e.stopImmediatePropagation(); }
    else if (!e.target.closest('#welcome')) e.stopImmediatePropagation();
}, true);
Pad.on('connect', renderWelcomeHint);
Pad.on('style', renderWelcomeHint);

/* ---------------- boot ---------------- */
setMode(root.dataset.mode, false);
route();
// fill in the totals (games shipped, projects) once the data is in, then redraw what shows them
loadCounts().then(() => {
    hub?.refreshLabels();
    const i = SECTIONS.findIndex((s) => s.id === current.section);
    if (i >= 0) updateHud(i);
}).catch(() => {});
if (root.dataset.mode === 'console' && !new URLSearchParams(location.search).has('nowelcome')) openWelcome();
