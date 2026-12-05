// The glowing frame that follows the controller around the credits table: one pulsing green border
// around the whole focused row, with a bloom. It is a separate element laid over the table (table rows
// can't draw their own outline or shadow cleanly), and it tracks the row as it grows and shrinks.

const glow = document.createElement('div');
glow.className = 'row-glow';
glow.setAttribute('aria-hidden', 'true');
glow.innerHTML = '<i class="row-glow__bloom"></i><i class="row-glow__edge"></i>';
let row = null;

function activeRow() {
    const vc = document.querySelector('.vcursor-on .credit-row.vc-hover');
    if (vc) return vc;
    const a = document.activeElement;
    return document.documentElement.classList.contains('pad-active') && a?.classList?.contains('credit-row') ? a : null;
}

function frame() {
    requestAnimationFrame(frame);
    const r = activeRow();
    if (!r) {
        if (row) { glow.classList.remove('is-on'); row = null; }
        return;
    }
    const host = r.closest('.table-wrap')?.parentElement;
    if (!host) return;
    if (glow.parentElement !== host) {
        if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
        host.append(glow);
    }
    const hb = host.getBoundingClientRect(), rb = r.getBoundingClientRect();
    const wrap = r.closest('.table-wrap').getBoundingClientRect();
    const left = Math.max(rb.left, wrap.left), right = Math.min(rb.right, wrap.right);
    glow.style.left = `${left - hb.left - host.clientLeft}px`;
    glow.style.top = `${rb.top - hb.top - host.clientTop}px`;
    glow.style.width = `${right - left}px`;
    glow.style.height = `${rb.height}px`;
    if (r !== row) {
        // Snap to a new row without sliding in from the last one's place on the first frame.
        if (!row) glow.classList.add('no-anim');
        row = r;
        glow.classList.add('is-on');
        requestAnimationFrame(() => glow.classList.remove('no-anim'));
    }
}
requestAnimationFrame(frame);
