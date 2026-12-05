// A Destiny-style virtual cursor for controllers. Toggle it with R3; the left stick moves it, with
// acceleration and a little "stickiness" (it slows down over anything clickable), and A / Cross clicks
// whatever is under it. The cursor also focuses what it hovers, so hover effects (like the expanding
// credit rows) follow it.

const el = document.createElement('div');
el.className = 'vcursor';
el.innerHTML = '<i class="vcursor__ring"></i><i class="vcursor__dot"></i>';
el.setAttribute('aria-hidden', 'true');

let on = false, x = innerWidth / 2, y = innerHeight / 2, vx = 0, vy = 0;
let hoverEl = null, last = 0, raf = 0;
const SPEED = 1500, ACCEL = 2.2, FRICTION = 0.0001, STICKY = 0.45, DEAD = 0.14;
let stick = [0, 0];

const CLICKABLE = 'a[href], button, [tabindex="0"], summary, label, input, select, textarea, canvas#hub';

function under() {
    el.style.display = 'none';
    const t = document.elementFromPoint(x, y);
    el.style.display = '';
    return t;
}

function setHover(target) {
    const hit = target?.closest?.(CLICKABLE) || null;
    el.classList.toggle('is-over', !!hit && hit.id !== 'hub');
    if (hit === hoverEl) return;
    hoverEl?.classList.remove('vc-hover');
    hoverEl = hit;
    if (hit) {
        hit.classList.add('vc-hover');
        if (hit.id !== 'hub' && hit.focus) hit.focus({ preventScroll: true });
    }
}

function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((t - (last || t)) / 1000, 0.05);
    last = t;
    let [sx, sy] = stick;
    const mag = Math.hypot(sx, sy);
    if (mag < DEAD) { sx = 0; sy = 0; } else { const m = (mag - DEAD) / (1 - DEAD); sx = (sx / mag) * Math.pow(m, ACCEL); sy = (sy / mag) * Math.pow(m, ACCEL); }
    const slow = el.classList.contains('is-over') ? STICKY : 1;
    const k = 1 - Math.pow(FRICTION, dt);
    vx += (sx * SPEED * slow - vx) * k;
    vy += (sy * SPEED * slow - vy) * k;
    x = Math.max(4, Math.min(innerWidth - 4, x + vx * dt));
    y = Math.max(4, Math.min(innerHeight - 4, y + vy * dt));
    el.style.transform = `translate(${x}px, ${y}px)`;

    // Push against the top or bottom edge to scroll whatever is scrollable there.
    const edge = 60;
    if (y > innerHeight - edge && sy > 0.2) scrollUnder(sy * 18);
    if (y < edge + 90 && sy < -0.2) scrollUnder(sy * 18);

    const target = under();
    setHover(target);
    if (target && target.id === 'hub') fire(target, 'pointermove');
}

function scrollUnder(dy) {
    let n = under();
    while (n && n !== document.body) {
        const cs = getComputedStyle(n);
        if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight) { n.scrollBy(0, dy); return; }
        n = n.parentElement;
    }
    window.scrollBy(0, dy);
}

function fire(target, type) {
    const opts = { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window };
    target.dispatchEvent(type.startsWith('pointer') ? new PointerEvent(type, opts) : new MouseEvent(type, opts));
}

export const Cursor = {
    get on() { return on; },
    toggle(force) {
        on = force ?? !on;
        if (on) {
            if (!el.isConnected) document.body.append(el);
            const a = document.activeElement;
            const f = a && a !== document.body ? a.getBoundingClientRect() : null;
            x = innerWidth / 2; y = innerHeight / 2;
            if (f && f.width && f.bottom > 0 && f.top < innerHeight) { x = f.left + Math.min(f.width / 2, 120); y = f.top + f.height / 2; }
            vx = vy = 0; last = 0;
            el.classList.add('is-on');
            raf = requestAnimationFrame(frame);
        } else {
            el.classList.remove('is-on', 'is-over');
            cancelAnimationFrame(raf);
            hoverEl?.classList.remove('vc-hover');
            hoverEl = null;
        }
        document.documentElement.classList.toggle('vcursor-on', on);
        return on;
    },
    stick(sx, sy) { stick = [sx, sy]; },
    click() {
        const t = under();
        if (!t) return;
        el.classList.remove('is-click'); void el.offsetWidth; el.classList.add('is-click');
        fire(t, 'pointerdown'); fire(t, 'mousedown'); fire(t, 'pointerup'); fire(t, 'mouseup');
        const target = t.closest('a[href], button, summary, label, input, [tabindex="0"]');
        if (target) { target.focus?.({ preventScroll: true }); target.click(); } else fire(t, 'click');
    }
};
