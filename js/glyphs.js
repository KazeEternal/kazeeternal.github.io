// Controller button icons. PlayStation shapes when a DualSense/DualShock is in use, Xbox letters otherwise.

const PS_SHAPES = {
    a: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    b: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
    x: '<svg viewBox="0 0 24 24"><rect x="6.6" y="6.6" width="10.8" height="10.8" rx="1" fill="none" stroke="currentColor" stroke-width="2.3"/></svg>',
    y: '<svg viewBox="0 0 24 24"><path d="M12 6l6.2 10.6H5.8z" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/></svg>'
};
const LABELS = {
    xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', l3: 'LS', r3: 'RS', start: '☰', select: '⧉', ls: 'L', rs: 'R', dpad: '✥' },
    ps: { lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', l3: 'L3', r3: 'R3', start: 'OPTIONS', select: 'CREATE', ls: 'L', rs: 'R', dpad: '✥' }
};

let style = 'xbox';
export const setGlyphStyle = (s) => { style = s === 'ps' ? 'ps' : 'xbox'; };
export const glyphStyle = () => style;

// glyph('a') -> the face button in the current style; works for lb, rt, r3, start, ls (left stick), dpad...
export function glyph(name, s = style) {
    const face = ['a', 'b', 'x', 'y'].includes(name);
    if (s === 'ps' && face) return `<span class="pg pg--ps pg--${name}" aria-label="${{ a: 'Cross', b: 'Circle', x: 'Square', y: 'Triangle' }[name]}">${PS_SHAPES[name]}</span>`;
    const label = LABELS[s][name] ?? LABELS.xbox[name] ?? name.toUpperCase();
    const kind = face ? 'face' : ['ls', 'rs', 'l3', 'r3'].includes(name) ? 'stick' : name === 'dpad' ? 'dpad' : 'shoulder';
    return `<span class="pg pg--${s} pg--${kind} pg--${name}">${label}</span>`;
}

// prompt([['a', 'Select'], [['lb', 'rb'], 'Section']]) -> a row of icon + label pairs
export function prompts(list, s = style) {
    return list.map(([btns, text]) => `<span class="pp">${[].concat(btns).map((b) => glyph(b, s)).join('')}<span>${text}</span></span>`).join('');
}
