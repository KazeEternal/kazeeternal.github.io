// Gamepad input. Reads every connected pad (not just the first, since Steam, DS4Windows and other
// tools often add a virtual pad at index 0) and merges them. Works with the standard mapping
// (Xbox, PlayStation in Chrome/Edge) and falls back to the common raw layout for the rest.
//
// Emits: button(name) with key-repeat on directions, scroll(dy), look(x, y), stick(x, y) (left stick,
// raw), connect(name), disconnect(), style(kind) where kind is 'ps' or 'xbox'.
// Button names: a b x y lb rb lt rt l3 r3 select start up down left right.
// Set Pad.cursorMode = true to stop the left stick acting as a d-pad (the virtual cursor uses it).
// Add ?pad=1 to the page URL to see what the browser reports.

const STANDARD = { 0: 'a', 1: 'b', 2: 'x', 3: 'y', 4: 'lb', 5: 'rb', 6: 'lt', 7: 'rt', 8: 'select', 9: 'start', 10: 'l3', 11: 'r3', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
// Raw DirectInput-style layout (e.g. DualSense in Firefox): square, cross, circle, triangle, ...
const RAW = { 1: 'a', 2: 'b', 0: 'x', 3: 'y', 4: 'lb', 5: 'rb', 6: 'lt', 7: 'rt', 8: 'select', 9: 'start', 10: 'l3', 11: 'r3' };
const NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'l3', 'r3', 'select', 'start', 'up', 'down', 'left', 'right'];
const REPEAT_DELAY = 380, REPEAT_RATE = 120, DEAD = 0.45;
const listeners = {};
const held = {};
const known = new Set();
let debugEl = null;

export const Pad = {
    connected: false,
    style: 'xbox',
    cursorMode: false,
    on(evt, fn) { (listeners[evt] ||= []).push(fn); }
};
const emit = (evt, ...args) => (listeners[evt] || []).forEach((fn) => fn(...args));

// Sony's USB vendor id is 054c; browsers put it (or the product name) in the id string.
const isPlayStation = (id = '') => /054c|dualsense|dualshock|wireless controller|playstation|ps[345]/i.test(id);

function press(name, down, now) {
    const h = held[name];
    if (down && !h) { held[name] = { next: now + REPEAT_DELAY }; emit('button', name); }
    else if (down && h && ['up', 'down', 'left', 'right'].includes(name) && now >= h.next) { h.next = now + REPEAT_RATE; emit('button', name); }
    else if (!down && h) delete held[name];
}

function readPad(gp, state) {
    const std = gp.mapping === 'standard';
    const map = std ? STANDARD : RAW;
    for (const [i, name] of Object.entries(map)) {
        const b = gp.buttons[i];
        if (b && (b.pressed || b.value > 0.5)) state[name] = true;
    }
    const ax = gp.axes || [];
    const lx = ax[0] || 0, ly = ax[1] || 0;
    const rx = ax[2] || 0, ry = (std ? ax[3] : (ax.length > 5 ? ax[5] : ax[3])) || 0;
    if (!Pad.cursorMode) {
        if (lx < -DEAD) state.left = true; if (lx > DEAD) state.right = true;
        if (ly < -DEAD) state.up = true; if (ly > DEAD) state.down = true;
    }
    if (!std) {
        // Many raw pads report the d-pad as a hat switch on axis 9 (-1 .. 1 in sevenths; ~1.29 = centred).
        const hat = ax[9];
        if (hat != null && Math.abs(hat) <= 1.01) {
            const dir = Math.round((hat + 1) * 3.5);
            if ([7, 0, 1].includes(dir)) state.up = true;
            if ([1, 2, 3].includes(dir)) state.right = true;
            if ([3, 4, 5].includes(dir)) state.down = true;
            if ([5, 6, 7].includes(dir)) state.left = true;
        }
        for (const [i, name] of [[12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']]) if (gp.buttons[i]?.pressed) state[name] = true;
    }
    const pick = (k, v) => { if (Math.abs(v) > Math.abs(state[k] || 0)) state[k] = v; };
    pick('lx', lx); pick('ly', ly); pick('rx', rx); pick('ry', ry);
}

let lastStyle = null;
let activeId = '';
function poll(now) {
    requestAnimationFrame(poll);
    let pads = [];
    try { pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []; } catch { /* blocked */ }

    for (const gp of pads) {
        if (!known.has(gp.id + gp.index)) {
            known.add(gp.id + gp.index);
            Pad.connected = true;
            emit('connect', (gp.id || '').replace(/\s*\(.*\)\s*/g, '').slice(0, 40));
        }
        // The pad you last pressed a button on decides the icon style.
        if (gp.buttons.some((b) => b.pressed)) activeId = gp.id;
    }
    if (!activeId && pads.length) activeId = (pads.find((p) => isPlayStation(p.id)) || pads[pads.length - 1]).id;
    const style = isPlayStation(activeId) ? 'ps' : 'xbox';
    if (pads.length && style !== lastStyle) { lastStyle = style; Pad.style = style; emit('style', style); }

    if (debugEl) showDebug(pads);
    if (!pads.length) return;

    const state = {};
    pads.forEach((gp) => readPad(gp, state));
    for (const name of NAMES) press(name, !!state[name], now);
    const rx = state.rx || 0, ry = state.ry || 0;
    if (Math.abs(ry) > 0.15) emit('scroll', Math.sign(ry) * Math.pow(Math.abs(ry), 1.6) * 28);
    emit('look', Math.abs(rx) > 0.12 ? rx : 0, Math.abs(ry) > 0.12 ? ry : 0);
    emit('stick', state.lx || 0, state.ly || 0);
}

function showDebug(pads) {
    debugEl.textContent = pads.length
        ? `icons: ${Pad.style}  cursor: ${Pad.cursorMode ? 'on' : 'off'}\n\n` + pads.map((gp) => `#${gp.index} ${gp.id}\nmapping: ${gp.mapping || '(none)'}\nbuttons: ${gp.buttons.map((b, i) => (b.pressed ? i : null)).filter((x) => x != null).join(', ') || '-'}\naxes: ${[...gp.axes].map((a) => a.toFixed(2)).join(' ')}`).join('\n\n')
        : 'No controller seen yet. Press any button on it while this page has focus.';
}

window.addEventListener('gamepaddisconnected', (e) => {
    known.delete(e.gamepad.id + e.gamepad.index);
    Pad.connected = known.size > 0;
    if (!Pad.connected) { lastStyle = null; activeId = ''; }
    emit('disconnect');
});

if (new URLSearchParams(location.search).has('pad')) {
    debugEl = document.createElement('pre');
    debugEl.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:99999;max-width:520px;margin:0;padding:12px 14px;border-radius:12px;background:rgba(0,0,0,.82);color:#9effa8;font:12px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap;pointer-events:none';
    const add = () => document.body && !debugEl.isConnected && document.body.append(debugEl);
    document.addEventListener('DOMContentLoaded', add);
    add();
}
if (!navigator.getGamepads) console.warn('This browser has no Gamepad API.');
requestAnimationFrame(poll);
