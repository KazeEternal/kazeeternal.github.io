// The Credits badge: real controllers through the generations, cross-fading with a little spin.
// Photos come from Wikimedia Commons: Evan-Amos's public-domain collection, plus a CC BY-SA 4.0
// DualSense photo by Alex Cochrane (credited on the Credits page).

const T = (path) => `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}/330px-${path.split('/').pop()}`;
export const PADS = [
    ['1991', 'Super NES', T('1/12/Nintendo-Super-NES-Controller.jpg')],
    ['1993', 'Genesis 6-Button', T('6/66/Sega-Genesis-6But-Cont.jpg')],
    ['1995', 'PlayStation', T('f/f9/PSX-Original-Controller.jpg')],
    ['1995', 'Saturn', T('e/e0/Sega-Saturn-Controller-NA-Mk-II-FL.jpg')],
    ['1996', 'Nintendo 64', T('e/e9/Nintendo-64-Controller-Gray-Flat.jpg')],
    ['1999', 'Dreamcast', T('8/8a/Sega-Dreamcast-Controller-FL.jpg')],
    ['2000', 'DualShock 2', T('8/8a/PS2-DualShock2.jpg')],
    ['2001', 'GameCube', T('0/03/Gamecube-controller.jpg')],
    ['2002', 'Xbox Controller S', T('e/e3/Xbox-Controller-S-FR.jpg')],
    ['2005', 'Xbox 360', T('4/4d/Xbox-360-Wireless-Controller-White.jpg')],
    ['2007', 'DualShock 3', T('d/dd/PS3-DualShock3.jpg')],
    ['2012', 'Wii U Pro', T('7/74/Nintendo-Wii-U-Pro-Controller-Black.jpg')],
    ['2013', 'DualShock 4', T('5/59/DualShock_4.jpg')],
    ['2013', 'Xbox One', T('6/67/Microsoft-Xbox-One-controller.jpg')],
    ['2017', 'Switch Pro', T('d/d5/Nintendo-Switch-Pro-Controller-FL.jpg')],
    ['2020', 'DualSense', T('3/3c/Playstation_DualSense_Controller.png')]
];

export const controllerCredit = `Controller photos via Wikimedia Commons: <a href="https://commons.wikimedia.org/wiki/User:Evan-Amos" target="_blank" rel="noopener">Evan-Amos</a> (public domain) and <a href="https://commons.wikimedia.org/wiki/File:Playstation_DualSense_Controller.png" target="_blank" rel="noopener">Alex Cochrane</a> (DualSense, CC BY-SA 4.0).`;

export function controllerMorph() {
    const last = PADS[PADS.length - 1];
    return `<span class="banner__badge cmorph" aria-hidden="true">
        ${PADS.map(([, , src], i) => `<img class="cmorph__pad ${i === PADS.length - 1 ? 'is-on' : ''}" src="${src}" alt="" decoding="async" ${i ? 'loading="lazy"' : ''}>`).join('')}
        <span class="cmorph__label"><b>${last[0]}</b> ${last[1]}</span>
    </span>`;
}

// Step through the generations while the badge is on screen.
export function startControllerMorph(root) {
    const el = root.querySelector('.cmorph');
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const pads = [...el.querySelectorAll('.cmorph__pad')];
    pads.forEach((p) => { p.loading = 'eager'; });
    const label = el.querySelector('.cmorph__label');
    let i = pads.length - 1;
    const t = setInterval(() => {
        if (!el.isConnected) { clearInterval(t); return; }
        const prev = pads[i];
        prev.classList.replace('is-on', 'is-off');
        setTimeout(() => prev.classList.remove('is-off'), 800);
        i = (i + 1) % pads.length;
        pads[i].classList.add('is-on');
        label.innerHTML = `<b>${PADS[i][0]}</b> ${PADS[i][1]}`;
        label.classList.remove('is-tick'); void label.offsetWidth; label.classList.add('is-tick');
    }, 2000);
}
