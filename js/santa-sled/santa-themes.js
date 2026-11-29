// The five stage themes for Santa's Sled: houses, scenery, the decorations at the centre of the
// cylinder, weather, colours, music and the boss for each stage. All models are voxels in model
// space (x forward, y up, z toward the viewer).

import { VoxelModel, C, makeTree, BULB_COLORS } from './voxel-models.js?v=20261129n';

const rnd = (seed) => {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

function ball(m, cx, cy, cz, r, colorFn) {
    for (let x = -r; x <= r; x++) {
        for (let y = -r; y <= r; y++) {
            for (let z = -r; z <= r; z++) {
                if (x * x + y * y + z * z <= r * r + r * 0.6) m.set(cx + x, cy + y, cz + z, colorFn(x, y, z));
            }
        }
    }
    return m;
}

// ---------------------------------------------------------------------------------------------
// Houses. Every house shares one footprint: walls x -5..5, z -4..4, sitting on y = 0 (with two
// voxels below ground so it never floats). Each returns the chimney top, bulb and window spots.

function walls(m, color, opts = {}) {
    const top = opts.top ?? 6;
    m.box(-5, -2, -4, 5, top, 4, color);
    m.box(-1, 0, 4, 0, 2, 4, opts.door ?? C.brown);
    m.set(0, 1, 5, C.gold);
    const windows = [];
    for (const wx of [-4, -3, 2, 3]) {
        for (const wy of [3, 4]) {
            m.set(wx, wy, 4, opts.glass ?? 0x1d2b3a);
            windows.push({ x: wx, y: wy, z: 4 });
        }
    }
    return windows;
}

function gableRoof(m, roof, snowTop, bulbs, rows = 6, overhang = 6) {
    for (let i = 0; i <= rows; i++) {
        const y = 7 + i;
        const half = overhang - i;
        if (half < 0) break;
        for (let x = -half; x <= half; x++) {
            const edge = Math.abs(x) === half;
            m.box(x, y, -5, x, y, 5, edge && snowTop ? snowTop : roof);
        }
        bulbs.push({ x: -half, y: 6.7 + i, z: 6.2 });
        bulbs.push({ x: half + 1, y: 6.7 + i, z: 6.2 });
    }
}

function eaveBulbs(bulbs, y = 6.8, z = 5.3) {
    for (let x = -5; x <= 5; x += 2) bulbs.push({ x: x + 0.5, y, z });
}

function christmasHouse(variant) {
    const WALL = [0xb5523b, 0x6d8fa8, 0xd9c48c, 0x7a9a5a, 0xa86d9a, 0xc98a4b];
    const ROOF = [0x5a2e2e, 0x34404f, 0x4b3a2a, 0x2f4a3a];
    const m = new VoxelModel();
    const windows = walls(m, WALL[variant % WALL.length]);
    m.set(-1, 3, 5, C.green).set(0, 3, 5, C.green);
    const bulbs = [];
    gableRoof(m, ROOF[variant % ROOF.length], C.snow, bulbs);
    eaveBulbs(bulbs);
    const cx = variant % 2 === 0 ? 3 : -4;
    m.box(cx, 9, -1, cx + 1, 14, 0, 0x7a3b2a);
    m.box(cx, 15, -1, cx + 1, 15, 0, C.snow);
    return { model: m, chimney: { x: cx + 1, y: 16, z: 0 }, bulbs, windows };
}

function floridaHouse(variant) {
    const WALL = [0xf4a6b8, 0x5fd3c6, 0xf7e07a, 0xc9a7f0, 0xffc59e, 0x9fe3a8];
    const m = new VoxelModel();
    const windows = walls(m, WALL[variant % WALL.length], { door: 0x2b7a8c, glass: 0x1b3b4a });
    // shutters
    for (const sx of [-5, 1, 4]) m.box(sx, 3, 5, sx, 4, 5, 0xffffff);
    m.box(-5, 3, 5, -5, 4, 5, 0xffffff);
    const bulbs = [];
    const tiles = [0xc8643c, 0xb4532f];
    const steps = [7, 5, 3, 1];
    steps.forEach((half, i) => {
        for (let x = -half; x <= half; x++) m.box(x, 7 + i, -5, x, 7 + i, 5, tiles[(x + i + 20) % 2]);
        bulbs.push({ x: -half, y: 6.7 + i, z: 6.2 });
        bulbs.push({ x: half + 1, y: 6.7 + i, z: 6.2 });
    });
    eaveBulbs(bulbs);
    const cx = variant % 2 === 0 ? 3 : -4;
    m.box(cx, 8, -1, cx + 1, 12, 0, 0xf4f1e8);
    m.box(cx, 13, -1, cx + 1, 13, 0, 0xc8643c);
    return { model: m, chimney: { x: cx + 1, y: 14, z: 0 }, bulbs, windows };
}

function japanHouse(variant) {
    const m = new VoxelModel();
    const plaster = [0xf2efe6, 0xe9e2d0, 0xf6f1e3][variant % 3];
    const wood = 0x3b2a20;
    const windows = walls(m, plaster, { door: 0x5a3e2b, glass: 0x2a2230 });
    for (const x of [-5, 5]) m.box(x, -2, 4, x, 6, 4, wood);
    m.box(-5, 6, 4, 5, 6, 4, wood);
    m.box(-5, 2, 4, 5, 2, 4, wood);
    const tile = 0x3e4652;
    const bulbs = [];
    // curved, overhanging tiled roof in two tiers
    m.box(-7, 7, -6, 7, 7, 6, tile);
    m.set(-8, 8, -6, tile).set(8, 8, -6, tile).set(-8, 8, 6, tile).set(8, 8, 6, tile);
    m.box(-5, 8, -5, 5, 8, 5, tile);
    m.box(-4, 9, -4, 4, 9, 4, 0x2f3640);
    m.box(-4, 10, -3, 4, 10, 3, tile);
    m.box(-3, 11, -2, 3, 11, 2, 0x2f3640);
    m.set(-4, 12, 0, 0xc9a227).set(4, 12, 0, 0xc9a227);
    for (let x = -7; x <= 7; x += 2) bulbs.push({ x: x + 0.5, y: 6.3, z: 7.2 });
    bulbs.push({ x: -8, y: 9.2, z: 7 }, { x: 9, y: 9.2, z: 7 });
    for (let x = -4; x <= 4; x += 2) bulbs.push({ x: x + 0.5, y: 11.4, z: 3.4 });
    const cx = variant % 2 === 0 ? 2 : -3;
    m.box(cx, 11, -1, cx + 1, 13, 0, 0x8a8f96);
    m.box(cx, 14, -1, cx + 1, 14, 0, 0x5b6068);
    return { model: m, chimney: { x: cx + 1, y: 15, z: 0 }, bulbs, windows };
}

function desertHouse(variant) {
    const m = new VoxelModel();
    const adobe = [0xc98d5a, 0xd9a273, 0xb97a4a][variant % 3];
    const windows = walls(m, adobe, { top: 7, door: 0x2f6f8f, glass: 0x23303a });
    const bulbs = [];
    // parapet with gaps, and wooden vigas poking out of the front
    for (let x = -5; x <= 5; x++) {
        if (x % 3 !== 0) m.set(x, 8, 4, adobe).set(x, 8, -4, adobe);
    }
    for (let z = -4; z <= 4; z++) m.set(-5, 8, z, adobe).set(5, 8, z, adobe);
    for (const vx of [-4, -1, 2, 4]) m.set(vx, 6, 5, 0x6b4423);
    for (let x = -5; x <= 5; x += 2) bulbs.push({ x: x + 0.5, y: 9.4, z: 4.5 });
    bulbs.push({ x: -4.5, y: 9.4, z: 0.5 }, { x: 5.5, y: 9.4, z: 0.5 });
    // chili ristra by the door
    for (let y = 1; y <= 4; y++) m.set(-2, y, 5, y % 2 ? 0xc0392b : 0xa93226);
    const cx = variant % 2 === 0 ? 2 : -3;
    m.box(cx, 8, -1, cx + 1, 11, 0, adobe);
    m.box(cx, 12, -1, cx + 1, 12, 0, 0x7a5232);
    return { model: m, chimney: { x: cx + 1, y: 13, z: 0 }, bulbs, windows };
}

function northPoleHouse(variant) {
    const m = new VoxelModel();
    const ginger = [0x9c5a2c, 0xa8673a, 0x8d4f25][variant % 3];
    const windows = walls(m, ginger, { door: 0xc8102e, glass: 0x3a2030 });
    for (const x of [-5, 5]) m.box(x, -2, 4, x, 6, 4, C.white);
    m.box(-5, 6, 4, 5, 6, 4, C.white);
    for (const [x, y, c] of [[-3, 1, 0xe53935], [3, 1, 0x43a047], [-4, 5, 0x1e88e5], [4, 5, 0xfdd835]]) m.set(x, y, 5, c);
    const bulbs = [];
    gableRoof(m, 0xf4f6f8, 0xffffff, bulbs);
    const candy = [0xe53935, 0x43a047, 0xfdd835, 0x8e24aa, 0x1e88e5];
    for (let i = 0; i < 6; i++) {
        const half = 6 - i;
        m.set(-half, 7 + i, 5, candy[i % 5]).set(half, 7 + i, 5, candy[(i + 2) % 5]);
    }
    eaveBulbs(bulbs);
    const cx = variant % 2 === 0 ? 3 : -4;
    for (let y = 9; y <= 14; y++) m.box(cx, y, -1, cx + 1, y, 0, y % 2 ? 0xe53935 : 0xffffff);
    m.box(cx, 15, -1, cx + 1, 15, 0, C.snow);
    return { model: m, chimney: { x: cx + 1, y: 16, z: 0 }, bulbs, windows };
}

// ---------------------------------------------------------------------------------------------
// More building types, so a street isn't one house shape repeated. Same footprint and the same
// { model, chimney, bulbs, windows } contract as the houses above.

function frontWindows(m, xs, ys, glass, z = 4) {
    const out = [];
    for (const x of xs) for (const y of ys) { m.set(x, y, z, glass); out.push({ x, y, z }); }
    return out;
}

function bulbRow(bulbs, x0, x1, y, z, step = 2) {
    for (let x = x0; x <= x1; x += step) bulbs.push({ x: x + 0.5, y, z });
}

function hipRoof(m, y0, half0, depth, color, edge) {
    for (let i = 0; half0 - i >= 0; i++) {
        const h = half0 - i;
        const d = Math.max(0, depth - i);
        m.box(-h, y0 + i, -d, h, y0 + i, d, i === 0 && edge ? edge : color);
    }
}

// Christmas town ----------------------------------------------------------------------------
function church(variant) {
    const m = new VoxelModel();
    const stone = [0xb8b2a6, 0xc9c1b0, 0xa9a39a][variant % 3];
    m.box(-5, -2, -4, 5, 7, 4, stone);
    m.box(-1, 0, 4, 0, 3, 4, 0x5a3420).set(-1, 4, 4, 0x5a3420).set(0, 4, 4, 0x5a3420);
    const windows = frontWindows(m, [-4, 3], [2, 3, 4, 5], 0x1d2b3a);
    m.set(-1, 6, 4, 0x1d2b3a).set(0, 6, 4, 0x1d2b3a);
    windows.push({ x: -1, y: 6, z: 4 }, { x: 0, y: 6, z: 4 });
    const bulbs = [];
    gableRoof(m, 0x3a3f4a, C.snow, bulbs, 6, 6);
    // steeple at the back left with a spire and a gold star
    m.box(-5, 8, -4, -2, 17, -1, stone);
    m.box(-4, 14, -1, -3, 15, -1, 0x2a2230);
    for (let i = 0; i < 6; i++) m.box(-5 + Math.floor(i / 2), 18 + i, -4 + Math.floor(i / 2), -2 - Math.floor(i / 2), 18 + i, -1 - Math.floor(i / 2), 0x3a3f4a);
    m.set(-4, 24, -3, C.gold).set(-4, 25, -3, C.gold).set(-3, 24, -2, C.gold);
    m.box(3, 9, -1, 4, 13, 0, 0x7a6b5a).box(3, 14, -1, 4, 14, 0, C.snow);
    return { model: m, chimney: { x: 4, y: 15, z: 0 }, bulbs, windows };
}

function townhouse(variant) {
    const m = new VoxelModel();
    const brick = [0x8c3b2e, 0x6f4e37, 0x9a5b3c][variant % 3];
    m.box(-5, -2, -4, 5, 12, 4, brick);
    for (let y = 0; y <= 12; y += 4) m.box(-5, y, 4, 5, y, 4, 0x7a3326);
    m.box(-1, 0, 4, 0, 2, 4, 0x1f3a2a).set(0, 1, 5, C.gold);
    const windows = frontWindows(m, [-4, -3, 2, 3], [3, 4, 8, 9], 0x1d2b3a);
    m.box(-4, 7, 5, -3, 7, 5, C.white).box(2, 7, 5, 3, 7, 5, C.white);   // window boxes with snow
    const bulbs = [];
    for (let i = 0; i <= 5; i++) {
        const h = 6 - i;
        m.box(-h, 13 + i, -5, h, 13 + i, 5, h === 0 ? C.snow : 0x34404f);
        bulbs.push({ x: -h, y: 12.7 + i, z: 6.2 }, { x: h + 1, y: 12.7 + i, z: 6.2 });
    }
    bulbRow(bulbs, -5, 5, 6.8, 5.3);
    m.box(3, 15, -1, 4, 19, 0, 0x5a2a20).box(3, 20, -1, 4, 20, 0, C.snow);
    return { model: m, chimney: { x: 4, y: 21, z: 0 }, bulbs, windows };
}

function shop(variant) {
    const m = new VoxelModel();
    const paint = [0x2f6f5a, 0x7a2f3a, 0x2f4f7a][variant % 3];
    m.box(-5, -2, -4, 5, 8, 4, paint);
    m.box(-4, 0, 4, 2, 4, 4, 0xffe9b0);                  // big shop window, warm inside
    const windows = [];
    for (let x = -4; x <= 2; x++) for (let y = 1; y <= 4; y++) windows.push({ x, y, z: 4 });
    m.box(3, 0, 4, 4, 3, 4, 0x3a2a1a);
    for (let x = -5; x <= 5; x++) m.box(x, 5, 5, x, 5, 6, x % 2 ? 0xd62839 : 0xffffff); // striped awning
    m.box(-4, 6, 5, 4, 7, 5, 0xf2c230);                   // sign board
    for (let x = -3; x <= 3; x += 2) m.set(x, 6, 6, 0x7a3b10);
    m.box(-5, 9, -4, 5, 9, 4, C.snow);
    for (let x = -5; x <= 5; x += 2) m.set(x, 10, 4, paint);
    const bulbs = [];
    bulbRow(bulbs, -5, 5, 9.6, 4.6);
    m.box(2, 10, -2, 3, 13, -1, 0x6b5a4a).box(2, 14, -2, 3, 14, -1, C.snow);
    return { model: m, chimney: { x: 3, y: 15, z: -1 }, bulbs, windows };
}

// Florida ----------------------------------------------------------------------------------
function stiltHouse(variant) {
    const m = new VoxelModel();
    const wall = [0x7fd6e6, 0xf4a6b8, 0xfff1a8][variant % 3];
    for (const x of [-5, 5]) for (const z of [-4, 4]) m.box(x, -2, z, x, 3, z, 0x8a6a4a);
    m.box(-6, 3, -4, 6, 3, 6, 0xb08a5a);                  // deck
    for (let x = -6; x <= 6; x += 2) m.set(x, 4, 6, 0xffffff);
    m.box(-6, 5, 6, 6, 5, 6, 0xffffff);
    m.box(-4, 4, -4, 4, 10, 3, wall);
    m.box(-1, 4, 3, 0, 6, 3, 0x2b7a8c);
    const windows = frontWindows(m, [-3, 2], [7, 8], 0x1b3b4a, 3);
    const bulbs = [];
    hipRoof(m, 11, 6, 5, 0x2b6f8c);
    bulbRow(bulbs, -6, 6, 10.6, 5.8);
    m.box(2, 13, -1, 3, 16, 0, 0xf4f1e8);
    return { model: m, chimney: { x: 3, y: 17, z: 0 }, bulbs, windows };
}

function motel(variant) {
    const m = new VoxelModel();
    const wall = [0xffc59e, 0xc9a7f0, 0x9fe3a8][variant % 3];
    m.box(-5, -2, -4, 5, 10, 4, wall);
    m.box(-5, 5, 5, 5, 5, 6, 0xf4f1e8);                   // upper walkway
    for (let x = -5; x <= 5; x++) m.set(x, 6, 6, x % 2 ? 0x2ee6d6 : 0xf4f1e8);
    const windows = [];
    for (const x of [-4, -1, 2]) {
        m.box(x, 0, 4, x, 2, 4, 0x2b7a8c).box(x, 6, 4, x, 8, 4, 0x2b7a8c);
        m.set(x + 1, 1, 4, 0x1b3b4a).set(x + 1, 7, 4, 0x1b3b4a);
        windows.push({ x: x + 1, y: 1, z: 4 }, { x: x + 1, y: 7, z: 4 });
    }
    m.box(-5, 11, -4, 5, 11, 4, 0xf4f1e8);
    // neon sign on a pole
    m.box(5, 11, 3, 5, 15, 3, 0x9aa0a6);
    m.box(3, 16, 3, 7, 18, 3, 0xff4fa3);
    m.box(4, 17, 4, 6, 17, 4, 0x2ee6d6);
    const bulbs = [];
    bulbRow(bulbs, -5, 5, 11.6, 4.6);
    m.box(-3, 12, -1, -2, 14, 0, 0xf4f1e8);
    return { model: m, chimney: { x: -2, y: 15, z: 0 }, bulbs, windows };
}

function lighthouseCottage(variant) {
    const m = new VoxelModel();
    const wall = [0xf4f1e8, 0xfff6d8, 0xe8f6ff][variant % 3];
    m.box(-5, -2, -4, 1, 6, 4, wall);
    m.box(-3, 0, 4, -2, 2, 4, 0x2b7a8c);
    const windows = frontWindows(m, [-4, 0], [3, 4], 0x1b3b4a);
    hipRoof(m, 7, 4, 5, 0xc8643c);
    // striped tower with a lamp room
    for (let y = -2; y <= 18; y++) {
        const c = Math.floor((y + 2) / 3) % 2 ? 0xd62839 : 0xffffff;
        for (let x = 2; x <= 5; x++) for (let z = -2; z <= 1; z++) {
            const edge = (x === 2 || x === 5) && (z === -2 || z === 1);
            if (!edge) m.set(x, y, z, c);
        }
    }
    m.box(1, 19, -3, 6, 19, 2, 0x2f3640);
    m.box(2, 20, -2, 5, 22, 1, 0xfff59d);
    m.box(2, 23, -2, 5, 23, 1, 0x2f3640).box(3, 24, -1, 4, 24, 0, 0x2f3640);
    windows.push({ x: 3, y: 21, z: 1 }, { x: 4, y: 21, z: 1 });
    const bulbs = [];
    bulbRow(bulbs, -5, 1, 6.6, 4.6);
    for (let y = 2; y <= 18; y += 3) bulbs.push({ x: 6, y, z: 1.5 });
    m.box(-4, 9, -1, -3, 12, 0, 0xf4f1e8);
    return { model: m, chimney: { x: -3, y: 13, z: 0 }, bulbs, windows };
}

// Japan ------------------------------------------------------------------------------------
function pagodaHouse(variant) {
    const m = new VoxelModel();
    const red = [0xb03a2e, 0x9c2f25, 0xc0442f][variant % 3];
    const tile = 0x3e4652;
    const bulbs = [];
    const windows = [];
    let y = -2;
    for (let tier = 0; tier < 3; tier++) {
        const half = 4 - tier;
        const h = tier === 0 ? 6 : 3;
        m.box(-half, y, -half, half, y + h, half, red);
        for (let x = -half + 1; x <= half - 1; x += 2) { m.set(x, y + h - 1, half, 0xfff1c1); windows.push({ x, y: y + h - 1, z: half }); }
        y += h + 1;
        const r = half + 2;
        m.box(-r, y, -r, r, y, r, tile);
        m.set(-r - 1, y + 1, -r, tile).set(r + 1, y + 1, -r, tile).set(-r - 1, y + 1, r, tile).set(r + 1, y + 1, r, tile);
        bulbRow(bulbs, -r, r, y - 0.4, r + 1.2);
        y += 1;
    }
    m.box(0, y, 0, 0, y + 5, 0, 0xc9a227);
    for (let k = 0; k < 4; k++) m.set(0, y + 1 + k, 0, 0xc9a227);
    m.box(-1, y, -1, 1, y, 1, tile);
    return { model: m, chimney: { x: 1, y: y + 1, z: 0 }, bulbs, windows };
}

function teaHouse(variant) {
    const m = new VoxelModel();
    const wood = 0x5a3e2b;
    const paper = [0xf2efe6, 0xf6f1e3, 0xe9e2d0][variant % 3];
    m.box(-5, -2, -4, 5, 5, 4, paper);
    for (let x = -5; x <= 5; x += 2) m.box(x, -2, 4, x, 5, 4, wood);
    m.box(-5, 5, 4, 5, 5, 4, wood);
    const windows = frontWindows(m, [-4, -2, 2, 4], [2, 3], 0xfff1c1);
    m.box(-1, 0, 5, 1, 3, 5, 0x1f3f7a);                    // indigo noren curtain
    m.set(0, 2, 6, 0xffffff);
    const bulbs = [];
    // steep thatched roof
    for (let i = 0; i <= 7; i++) {
        const half = 7 - i;
        m.box(-half, 6 + i, -6, half, 6 + i, 6, i % 2 ? 0x8a6a3a : 0x9c7a44);
        bulbs.push({ x: -half, y: 5.8 + i, z: 7 }, { x: half + 1, y: 5.8 + i, z: 7 });
    }
    m.box(-2, 14, -6, 2, 14, 6, 0x3e4652);
    m.box(3, 10, -1, 3, 13, 0, 0x8a8f96);
    return { model: m, chimney: { x: 4, y: 14, z: 0 }, bulbs, windows };
}

function machiya(variant) {
    const m = new VoxelModel();
    const wood = [0x4a3222, 0x3b2a20, 0x5a3e2b][variant % 3];
    m.box(-5, -2, -4, 5, 11, 4, 0xe9e2d0);
    for (let x = -5; x <= 5; x++) if (x % 2 === 0) m.box(x, 0, 4, x, 4, 4, wood); // lattice front
    m.box(-5, 5, 4, 5, 5, 5, 0x3e4652);                     // small first-floor roof
    m.box(-5, 6, 5, 5, 6, 5, 0x3e4652);
    for (let x = -4; x <= 4; x++) m.set(x, 8, 5, x % 2 ? wood : 0x2a1a10); // balcony rail
    const windows = frontWindows(m, [-3, -1, 1, 3], [2, 3, 9], 0xfff1c1);
    const bulbs = [];
    m.box(-7, 12, -6, 7, 12, 6, 0x3e4652);
    m.box(-5, 13, -4, 5, 13, 4, 0x2f3640);
    m.box(-3, 14, -2, 3, 14, 2, 0x3e4652);
    bulbRow(bulbs, -7, 7, 11.6, 7);
    bulbRow(bulbs, -5, 5, 4.6, 6);
    m.box(3, 15, -1, 4, 16, 0, 0x8a8f96);
    return { model: m, chimney: { x: 4, y: 17, z: 0 }, bulbs, windows };
}

// Desert -----------------------------------------------------------------------------------
function pueblo(variant) {
    const m = new VoxelModel();
    const adobe = [0xc98d5a, 0xd9a273, 0xb97a4a][variant % 3];
    m.box(-5, -2, -4, 5, 5, 4, adobe);
    m.box(-4, 6, -4, 2, 10, 1, adobe);
    m.box(-3, 11, -4, 0, 14, -1, adobe);
    const windows = [...frontWindows(m, [-4, 3], [2, 3], 0x23303a), ...frontWindows(m, [-2, 1], [8], 0x23303a, 1), ...frontWindows(m, [-2], [12], 0x23303a, -1)];
    m.box(-1, 0, 4, 0, 2, 4, 0x2f6f8f);
    for (const [x, y, z] of [[-4, 5, 5], [-1, 5, 5], [2, 5, 5], [-3, 10, 2], [0, 10, 2]]) m.set(x, y, z, 0x6b4423);
    // ladders
    for (let y = 0; y <= 6; y++) m.set(4, y, 5, 0x7a5232).set(5, y, 5, y % 2 ? 0x7a5232 : adobe);
    for (let y = 6; y <= 11; y++) m.set(2, y, 2, 0x7a5232);
    const bulbs = [];
    bulbRow(bulbs, -5, 5, 6.4, 4.6);
    bulbRow(bulbs, -4, 2, 11.4, 1.6);
    m.box(-2, 15, -3, -1, 16, -2, adobe).box(-2, 17, -3, -1, 17, -2, 0x7a5232);
    return { model: m, chimney: { x: -1, y: 18, z: -2 }, bulbs, windows };
}

function mission(variant) {
    const m = new VoxelModel();
    const stucco = [0xf3ead8, 0xefe2c6, 0xf6efe0][variant % 3];
    m.box(-5, -2, -4, 5, 8, 4, stucco);
    for (let x = -5; x <= 5; x++) {
        const top = 9 + Math.round(3 * Math.cos((x / 5) * Math.PI / 2));
        m.box(x, 9, 4, x, top, 4, stucco);
    }
    m.box(-1, 0, 4, 0, 4, 4, 0x5a3420);
    const windows = frontWindows(m, [-4, 3], [3, 4], 0x23303a);
    m.set(-1, 9, 4, 0x23303a).set(0, 9, 4, 0x23303a);
    windows.push({ x: -1, y: 9, z: 4 }, { x: 0, y: 9, z: 4 });
    // bell tower with an open arch and a bell
    m.box(3, 9, -4, 5, 17, -2, stucco);
    m.box(4, 13, -3, 4, 15, -2, 0x2a2018);
    m.set(4, 14, -3, 0xc9a227);
    m.box(3, 18, -4, 5, 18, -2, 0xc0743a);
    m.set(4, 19, -3, 0xc0743a);
    const bulbs = [];
    bulbRow(bulbs, -5, 5, 8.6, 4.6);
    m.box(-4, 9, -2, -3, 11, -1, stucco);
    return { model: m, chimney: { x: -3, y: 12, z: -1 }, bulbs, windows };
}

function diner(variant) {
    const m = new VoxelModel();
    const body = [0x7fd6d2, 0xf4a6b8, 0xfff1a8][variant % 3];
    m.box(-5, -2, -4, 5, 6, 4, body);
    for (let x = -5; x <= 5; x++) m.set(x, 2, 4, 0xc0c6cc);        // chrome stripe
    const windows = frontWindows(m, [-4, -3, -2, 2, 3, 4], [3, 4, 5], 0xfff1c1);
    m.box(-1, 0, 4, 0, 4, 4, 0xd0d6dc);
    m.box(-5, 7, -4, 5, 7, 4, 0xd62839);
    // big roadside sign
    m.box(-5, 8, 0, -5, 14, 0, 0x9aa0a6);
    m.box(-7, 15, 0, -2, 18, 0, 0xd62839);
    m.box(-6, 16, 1, -3, 17, 1, 0xfff59d);
    const bulbs = [];
    bulbRow(bulbs, -5, 5, 7.6, 4.6);
    for (let x = -7; x <= -2; x++) bulbs.push({ x: x + 0.5, y: 18.6, z: 0.5 });
    m.box(3, 8, -1, 3, 10, 0, 0x9aa0a6);
    return { model: m, chimney: { x: 4, y: 11, z: 0 }, bulbs, windows };
}

// North Pole -------------------------------------------------------------------------------
function iglooHouse(variant) {
    const m = new VoxelModel();
    const ice = [0xe8f4ff, 0xdff0ff, 0xf0f8ff][variant % 3];
    for (let x = -6; x <= 6; x++) for (let y = -2; y <= 7; y++) for (let z = -5; z <= 5; z++) {
        const d = (x * x) / 36 + ((y + 1) * (y + 1)) / 64 + (z * z) / 25;
        if (d <= 1) m.set(x, y, z, (x + y + z) % 3 ? ice : 0xc9e3f5);
    }
    m.box(-2, -2, 4, 1, 3, 7, ice);                       // entrance tunnel
    m.box(-1, -1, 7, 0, 2, 7, 0x2a3a4a);
    const windows = [{ x: -1, y: 0, z: 7 }, { x: 0, y: 0, z: 7 }, { x: -1, y: 1, z: 7 }, { x: 0, y: 1, z: 7 }];
    const bulbs = [];
    for (let i = 0; i < 12; i++) {
        const a = (i / 11) * Math.PI;
        bulbs.push({ x: Math.cos(a) * 6.5, y: -1 + Math.sin(a) * 8.4, z: 3 });
    }
    m.box(2, 6, -1, 2, 10, -1, 0x5b6068).set(2, 11, -1, 0x2f3640); // stove pipe
    return { model: m, chimney: { x: 3, y: 12, z: -1 }, bulbs, windows };
}

function workshop(variant) {
    const m = new VoxelModel();
    const red = [0xb71c1c, 0x2e7d32, 0x1565c0][variant % 3];
    m.box(-5, -2, -4, 5, 8, 4, red);
    for (let y = -2; y <= 8; y += 2) m.box(-5, y, 4, 5, y, 4, 0x8e1414);
    m.box(-2, 0, 4, 1, 4, 4, 0x6b3f1d);
    m.box(-2, 2, 5, 1, 2, 5, 0xf2c230);
    const windows = frontWindows(m, [-4, 3], [5, 6], 0xfff1c1);
    for (const x of [-6, 6]) for (let y = -2; y <= 10; y++) m.set(x, y, 5, y % 2 ? 0xe53935 : 0xffffff); // candy cane pillars
    m.box(-2, 9, 5, 1, 11, 5, 0xf2c230);                   // gift-box sign
    m.box(-1, 9, 6, 0, 11, 6, 0xd62839);
    const bulbs = [];
    gableRoof(m, 0x1b5e20, 0xffffff, bulbs, 6, 6);
    m.box(-4, 9, -1, -3, 15, 0, 0xe53935).box(-4, 16, -1, -3, 16, 0, C.snow);
    return { model: m, chimney: { x: -3, y: 17, z: 0 }, bulbs, windows };
}

function gingerTower(variant) {
    const m = new VoxelModel();
    const ginger = [0x9c5a2c, 0xa8673a, 0x8d4f25][variant % 3];
    m.box(-5, -2, -4, 5, 5, 4, ginger);
    m.box(-3, 6, -3, 3, 15, 3, ginger);
    for (const y of [5, 10, 15]) m.box(-3, y, 4, 3, y, 4, 0xffffff);
    for (const [x, y, c] of [[-2, 8, 0xe53935], [2, 8, 0x43a047], [0, 12, 0xfdd835], [-2, 12, 0x1e88e5]]) m.set(x, y, 4, c);
    m.box(-1, 0, 4, 0, 3, 4, 0xc8102e);
    const windows = [...frontWindows(m, [-4, 3], [2, 3], 0x3a2030), ...frontWindows(m, [-1, 1], [7, 13], 0x3a2030, 3)];
    const bulbs = [];
    for (let i = 0; i <= 5; i++) {
        const h = 4 - Math.floor(i * 0.8);
        if (h < 0) break;
        m.box(-h, 16 + i, -h, h, 16 + i, h, i % 2 ? 0xffffff : 0xe53935);
        bulbs.push({ x: -h, y: 15.8 + i, z: h + 1.2 }, { x: h + 1, y: 15.8 + i, z: h + 1.2 });
    }
    bulbRow(bulbs, -5, 5, 5.6, 4.6);
    m.box(4, 6, -2, 4, 9, -1, 0xe53935).set(4, 10, -2, C.snow);
    return { model: m, chimney: { x: 5, y: 11, z: -1 }, bulbs, windows };
}

// A street mixes the classic house with the region's other buildings.
const withExtras = (base, extras) => (variant) => (variant < 6 ? base(variant) : extras[(variant - 6) % extras.length](variant));

// ---------------------------------------------------------------------------------------------
// Inside each snow globe: a little town, a landmark, and something silly.

function clockTower() {
    const m = new VoxelModel();
    m.box(-3, 0, -3, 3, 22, 3, 0xb8b2a6);
    for (let y = 0; y <= 22; y += 6) m.box(-3, y, -3, 3, y, 3, 0x9a948a);
    m.box(-2, 15, 4, 2, 19, 4, 0xfff6d8);                  // lit clock face
    m.set(0, 17, 5, 0x1a1a1a).set(0, 18, 5, 0x1a1a1a).set(1, 17, 5, 0x1a1a1a);
    for (let i = 0; i <= 5; i++) m.box(-4 + i, 23 + i, -4 + i, 4 - i, 23 + i, 4 - i, i % 2 ? 0x2f4a3a : 0x3a5a46);
    m.set(0, 29, 0, C.gold).set(0, 30, 0, C.gold);
    return m;
}

// The reindeer, out of a job since the huskies took over, working on a tan.
function reindeerLounger() {
    const m = new VoxelModel();
    const fur = 0x8a5a3a;
    m.box(-7, 0, -3, 7, 1, 3, 0x2a9dd8);                    // sun lounger
    for (let x = -7; x <= 7; x += 2) m.set(x, 2, -3, 0xffffff).set(x, 2, 3, 0xffffff);
    m.box(-7, 2, -3, -5, 5, 3, 0x2a9dd8);                   // back rest
    m.box(-5, 2, -2, 4, 4, 2, fur);                         // lounging body
    m.box(4, 3, -2, 8, 3, -1, fur).box(4, 3, 1, 8, 3, 2, fur); // legs stretched out
    m.box(-6, 5, -1, -4, 8, 1, fur);                        // head
    m.box(-4, 6, -1, -3, 7, 1, 0xa06c48);
    m.set(-2, 7, 0, 0xff1a1a);                              // that red nose
    m.box(-5, 8, -2, -5, 8, 2, 0x111111).set(-4, 8, -2, 0x111111).set(-4, 8, 2, 0x111111); // shades
    for (const z of [-2, 2]) m.set(-6, 9, z, 0xd8c3a0).set(-6, 10, z, 0xd8c3a0).set(-7, 11, z, 0xd8c3a0).set(-5, 11, z, 0xd8c3a0); // antlers
    m.box(9, 0, 3, 9, 4, 3, 0xffffff).set(9, 5, 3, 0xffe082).set(10, 5, 3, 0xff6f91); // cocoa with a straw
    return m;
}

function ferrisWheel() {
    const m = new VoxelModel();
    const R = 11;
    const cy = R + 3;
    for (let a = 0; a < 360; a += 3) {
        const r = (a * Math.PI) / 180;
        m.set(Math.round(Math.cos(r) * R), cy + Math.round(Math.sin(r) * R), 0, 0xf4f1e8);
    }
    for (let k = 0; k < 8; k++) {
        const r = (k / 8) * Math.PI * 2;
        for (let t = 0; t <= R; t++) m.set(Math.round(Math.cos(r) * t), cy + Math.round(Math.sin(r) * t), 0, 0xcfd8dc);
        const px = Math.round(Math.cos(r) * (R + 1));
        const py = cy + Math.round(Math.sin(r) * (R + 1)) - 2;
        m.box(px - 1, py, -1, px + 1, py + 1, 1, [0xff4fa3, 0x2ee6d6, 0xf7e07a, 0xc9a7f0][k % 4]);
    }
    for (const s of [-1, 1]) for (let y = 0; y <= cy; y++) { m.set(Math.round(s * (cy - y) * 0.45), y, -2, 0x9aa0a6); m.set(Math.round(s * (cy - y) * 0.45), y, 2, 0x9aa0a6); }
    m.box(-1, cy - 1, -2, 1, cy + 1, 2, 0x5b6068);
    return m;
}

function fountainLake() {
    const m = new VoxelModel();
    for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) if (x * x + z * z <= 64) m.set(x, 0, z, x * x + z * z > 52 ? 0xd9c9a0 : 0x2a9dd8);
    for (let y = 1; y <= 4; y++) m.box(-1, y, -1, 1, y, 1, 0xf4f1e8);
    for (const [x, z] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) for (let y = 5; y <= 9; y++) if ((x === 0 && z === 0) || y < 7) m.set(x, y, z, 0xbfe9ff);
    for (const [x, z] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) m.set(x, 5, z, 0xbfe9ff).set(x * 1.5, 4, z * 1.5, 0xbfe9ff);
    return m;
}

// A gator living its best life: floatie, shades, umbrella drink.
function gatorFloatie() {
    const m = new VoxelModel();
    for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) {
        const d = Math.sqrt(x * x + z * z);
        if (d <= 8 && d >= 4.5) for (let y = 0; y <= 2; y++) m.set(x, y, z, Math.floor(Math.atan2(z, x) * 3) % 2 ? 0xff4fa3 : 0xffffff);
    }
    const g = 0x4f7a3a;
    m.box(-10, 2, -2, 8, 4, 2, g);                          // long body lying across the ring
    for (let x = -10; x <= 8; x += 2) m.set(x, 5, 0, 0x3a5a2a);
    m.box(8, 2, -2, 13, 4, 2, g);                           // head
    m.box(12, 2, -2, 15, 3, 2, 0x5a8a44);                   // snout
    for (let x = 12; x <= 15; x++) m.set(x, 2, -3, 0xffffff).set(x, 2, 3, 0xffffff);
    m.box(10, 5, -3, 11, 5, 3, 0x111111).set(12, 5, -3, 0x111111).set(12, 5, 3, 0x111111); // sunglasses
    m.box(-15, 2, -1, -10, 3, 1, g);                        // tail
    m.box(2, 5, 3, 3, 8, 3, 0x5a8a44);                      // arm raising a drink
    m.box(2, 9, 3, 3, 11, 4, 0xffa94d);                     // drink
    m.set(3, 12, 4, 0xff4fa3).set(2, 13, 4, 0xff4fa3).set(4, 13, 4, 0xff4fa3).set(3, 13, 4, 0xff4fa3); // tiny umbrella
    return m;
}

function pagodaBig() {
    return pagodaHouse(1).model;
}

function mountFuji() {
    const m = new VoxelModel();
    for (let y = 0; y <= 16; y++) {
        const r = 18 - y;
        for (let x = -r; x <= r; x++) {
            const z0 = -3;
            m.box(x, y, z0, x, y, z0 + 1, y > 11 ? 0xffffff : y > 9 && (x + y) % 3 === 0 ? 0xffffff : 0x5a6a8a);
        }
    }
    return m;
}

// A snow monkey soaking in a hot spring with a towel on its head.
function onsenMonkey() {
    const m = new VoxelModel();
    for (let x = -7; x <= 7; x++) for (let z = -6; z <= 6; z++) {
        const d = (x * x) / 49 + (z * z) / 36;
        if (d <= 1) m.set(x, 0, z, d > 0.75 ? 0x7a7f86 : 0x7fc8d8);
        if (d <= 1 && d > 0.75) m.set(x, 1, z, 0x8a8f96);
    }
    const fur = 0x9a8a7a;
    m.box(-2, 1, -2, 2, 3, 2, fur);                         // shoulders in the water
    m.box(-2, 4, -2, 2, 7, 2, fur);                         // head
    m.box(-1, 4, 2, 1, 6, 3, 0xe58a8a);                      // pink face
    m.set(-1, 6, 4, 0x1a1a1a).set(1, 6, 4, 0x1a1a1a);
    m.box(-2, 8, -2, 2, 8, 2, 0xffffff).box(-1, 9, -1, 1, 9, 1, 0xffffff); // folded towel
    for (let i = 0; i < 8; i++) m.set(((i * 37) % 11) - 5, 3 + (i % 4) * 2, ((i * 53) % 9) - 4, 0xe8f4ff); // steam
    return m;
}

function luckyCat() {
    const m = new VoxelModel();
    m.box(-3, 0, -2, 3, 6, 2, 0xffffff);
    m.box(-3, 7, -2, 3, 11, 2, 0xffffff);
    m.set(-3, 12, 0, 0xffffff).set(3, 12, 0, 0xffffff).set(-3, 12, -1, 0xf4a6b8).set(3, 12, -1, 0xf4a6b8);
    m.set(-1, 9, 3, 0x1a1a1a).set(1, 9, 3, 0x1a1a1a).set(0, 8, 3, 0xf4a6b8);
    m.box(-3, 6, 3, 3, 6, 3, 0xd62839).set(0, 5, 3, C.gold);
    m.box(3, 7, 0, 4, 12, 1, 0xffffff);                      // raised waving paw
    m.box(-2, 1, 3, 2, 3, 3, C.gold);                        // gold coin
    return m;
}

function mesaArch() {
    const m = new VoxelModel();
    const rock = [0xb5562b, 0xc4683a, 0xa84a22];
    for (let x = -12; x <= 12; x++) for (let y = 0; y <= 18; y++) for (let z = -3; z <= 3; z++) {
        const pillar = Math.abs(x) >= 7 && Math.abs(x) <= 12 - Math.floor(y / 6);
        const span = y >= 13 && y <= 17 && Math.abs(x) <= 10;
        if (pillar || span) m.set(x, y, z, rock[(y >> 1) % 3]);
    }
    return m;
}

// A camel who has fully embraced the season.
function santaCamel() {
    const m = new VoxelModel();
    const tan = 0xc9a26b;
    m.box(-6, 6, -2, 5, 10, 2, tan);                        // body
    m.box(-3, 11, -2, 0, 13, 2, tan);                       // hump
    for (const [x, z] of [[-5, -2], [-5, 2], [4, -2], [4, 2]]) m.box(x, 0, z, x, 5, z, tan);
    m.box(5, 9, -1, 7, 16, 1, tan);                         // neck
    m.box(6, 16, -2, 10, 19, 2, tan);                       // head
    m.box(10, 16, -2, 11, 17, 2, 0xb8905a);
    m.box(7, 19, -2, 9, 19, 2, 0x111111).set(10, 19, -2, 0x111111).set(10, 19, 2, 0x111111); // shades
    m.box(6, 20, -2, 10, 20, 2, 0xffffff);                  // santa hat brim
    m.box(7, 21, -2, 9, 22, 2, 0xd62839).box(6, 23, -1, 7, 23, 1, 0xd62839).set(5, 23, 0, 0xffffff);
    m.box(-5, 11, -3, 4, 11, 3, 0xd62839);                  // saddle blanket
    return m;
}

// The one snowman who moved to the desert.
function meltingSnowman() {
    const m = new VoxelModel();
    for (let x = -5; x <= 5; x++) for (let z = -4; z <= 4; z++) if (x * x + z * z * 1.4 <= 26) m.set(x, 0, z, 0xdff0ff);
    ball(m, 0, 2, 0, 2, () => 0xf4f8ff);
    ball(m, 0, 5, 0, 1, () => 0xf4f8ff);
    m.set(0, 5, 2, 0xff8c1a).set(0, 4, 3, 0xff8c1a);        // drooping carrot
    m.box(-3, 7, -3, 3, 7, 3, 0x7a5232).box(-1, 8, -1, 1, 9, 1, 0x7a5232); // cowboy hat
    return m;
}

function northPoleSign() {
    const m = new VoxelModel();
    for (let y = 0; y <= 20; y++) m.box(0, y, 0, 1, y, 1, (y >> 1) % 2 ? 0xe53935 : 0xffffff);
    ball(m, 0, 23, 0, 2, () => C.gold);
    m.box(2, 14, 0, 8, 16, 0, 0x6b3f1d);
    m.box(3, 15, 1, 7, 15, 1, 0xffffff);
    return m;
}

// Not every chimney delivery goes to plan.
function stuckPolarBear() {
    const m = new VoxelModel();
    m.box(-4, 0, -4, 4, 9, 4, 0xb5523b);                    // big brick chimney
    for (let y = 0; y <= 9; y += 3) m.box(-4, y, 4, 4, y, 4, 0x8c3b2e);
    m.box(-5, 10, -5, 5, 10, 5, C.snow);
    m.box(-3, 11, -3, 3, 13, 3, 0xf4f6f8);                  // bear's rear end sticking out
    m.box(-2, 11, 3, 2, 11, 4, 0xd62839);                   // red Santa trousers
    m.box(-3, 14, -2, -2, 19, -1, 0xf4f6f8).box(2, 14, 1, 3, 18, 2, 0xf4f6f8); // legs kicking
    m.box(-3, 20, -2, -2, 20, -1, 0x1a1a1a).box(2, 19, 1, 3, 19, 2, 0x1a1a1a);   // boots
    m.set(0, 14, 0, 0xf4f6f8);                              // little tail
    return m;
}

// ---------------------------------------------------------------------------------------------
// Scenery

function palm(seed = 1) {
    const r = rnd(seed);
    const m = new VoxelModel();
    const h = 9 + Math.floor(r() * 4);
    let x = 0;
    for (let y = 0; y < h; y++) {
        if (y > 3 && r() < 0.35) x += 1;
        m.set(x, y, 0, y % 2 ? 0x8b6b4a : 0x7a5c3e);
    }
    const top = h;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        for (let k = 1; k <= 4; k++) {
            m.set(x + dx * k, top - Math.floor((k * k) / 5), dz * k, k % 2 ? 0x2e8b3a : 0x3fa84a);
        }
    }
    m.set(x, top, 0, 0x2e8b3a).set(x, top + 1, 0, 0x3fa84a);
    m.set(x + 1, top - 1, 1, 0x6b4a2b).set(x - 1, top - 1, 0, 0x6b4a2b);
    return m;
}

function flamingo() {
    const m = new VoxelModel();
    const pink = 0xff7eb6;
    m.set(0, 0, 0, pink).set(0, 1, 0, pink).set(0, 2, 0, pink);
    m.box(-1, 3, 0, 1, 4, 0, pink).set(-2, 4, 0, 0xff9ccc);
    m.set(1, 5, 0, pink).set(1, 6, 0, pink).set(2, 7, 0, pink).set(3, 7, 0, 0x222222);
    return m;
}

function cherryTree(seed = 1) {
    const r = rnd(seed);
    const m = new VoxelModel();
    for (let y = 0; y < 5; y++) m.set(y > 3 ? 1 : 0, y, 0, 0x4a3226);
    ball(m, 0, 7, 0, 3, () => (r() < 0.25 ? 0xffd1e3 : r() < 0.5 ? 0xf7a8c8 : 0xf08bb4));
    return m;
}

function stoneLantern() {
    const m = new VoxelModel();
    m.box(-1, 0, -1, 1, 0, 1, 0x8a8f96);
    m.set(0, 1, 0, 0x8a8f96).set(0, 2, 0, 0x8a8f96);
    m.box(-1, 3, -1, 1, 3, 1, 0x9aa0a8);
    m.set(0, 4, 0, 0xffcf6b);
    m.box(-2, 5, -2, 2, 5, 2, 0x7d838b);
    m.set(0, 6, 0, 0x7d838b);
    return m;
}

function torii() {
    const m = new VoxelModel();
    const red = 0xd93a2b;
    m.box(-4, 0, 0, -4, 9, 0, red).box(4, 0, 0, 4, 9, 0, red);
    m.box(-6, 10, 0, 6, 10, 0, 0x222222).box(-5, 8, 0, 5, 8, 0, red);
    m.set(-6, 11, 0, 0x222222).set(6, 11, 0, 0x222222);
    return m;
}

function saguaro(seed = 1) {
    const r = rnd(seed);
    const m = new VoxelModel();
    const g = 0x3f8f4a;
    const h = 8 + Math.floor(r() * 4);
    m.box(0, 0, 0, 0, h, 0, g);
    m.box(-1, 0, 0, -1, h - 1, 0, 0x357a3f);
    const a = 3 + Math.floor(r() * 2);
    m.box(1, a, 0, 2, a, 0, g).box(2, a, 0, 2, a + 3, 0, g);
    const b = a + 2;
    m.box(-2, b, 0, -3, b, 0, g).box(-3, b, 0, -3, b + 2, 0, g);
    if (r() < 0.6) m.set(0, h + 1, 0, 0xff6f91);
    return m;
}

function rockPile() {
    const m = new VoxelModel();
    m.box(-2, 0, -1, 2, 0, 1, 0x9a7b5a).box(-1, 1, -1, 1, 1, 0, 0x8a6b4a).set(0, 2, 0, 0x7a5b3a);
    return m;
}

function candyCane() {
    const m = new VoxelModel();
    for (let y = 0; y <= 8; y++) m.set(0, y, 0, y % 2 ? 0xffffff : 0xe53935);
    m.set(1, 9, 0, 0xe53935).set(2, 9, 0, 0xffffff).set(3, 8, 0, 0xe53935).set(3, 7, 0, 0xffffff);
    return m;
}

function snowman() {
    const m = new VoxelModel();
    ball(m, 0, 1, 0, 2, () => 0xffffff);
    ball(m, 0, 4, 0, 1, () => 0xffffff);
    m.set(0, 4, 2, 0xff8c1a).set(-1, 5, 1, 0x111111).set(1, 5, 1, 0x111111);
    m.box(-1, 6, -1, 1, 6, 1, 0x111111).set(0, 7, 0, 0x111111);
    m.box(-2, 3, -1, 2, 3, 1, 0xc8102e);
    return m;
}

function iceCrystal() {
    const m = new VoxelModel();
    for (let y = 0; y <= 6; y++) m.set(0, y, 0, y % 2 ? 0xbfefff : 0x9fe3ff);
    for (const [dx, dy] of [[1, 3], [-1, 3], [2, 4], [-2, 4], [1, 5], [-1, 5]]) m.set(dx, dy, 0, 0xdaf6ff);
    return m;
}

function giftPile() {
    const m = new VoxelModel();
    m.box(-2, 0, -1, 0, 2, 1, 0xd62839).box(-1, 0, -1, -1, 2, 1, 0xf2c230);
    m.box(1, 0, -1, 2, 1, 1, 0x1f9d55).box(1, 2, 0, 1, 2, 0, 0xd62839);
    m.box(-1, 3, -1, 0, 4, 0, 0x2a6fdb).set(0, 5, 0, 0xffffff);
    return m;
}

function beachBall() {
    const m = new VoxelModel();
    ball(m, 0, 2, 0, 2, (x, y, z) => [0xe53935, 0xffffff, 0x1e88e5, 0xfdd835][(Math.floor(Math.atan2(z, x) * 2 / Math.PI) + 4) % 4]);
    return m;
}

// Hanging decorations: they hang from the inside of the ring toward the centre (model -y).
function ornamentBall(color) {
    const m = new VoxelModel();
    for (let y = 0; y > -4; y--) m.set(0, y, 0, 0xb0b0b0);
    ball(m, 0, -6, 0, 2, (x, y) => (y === 0 ? 0xf2c230 : color));
    m.set(0, -4, 0, 0xc9a227);
    return m;
}

function paperLantern(color = 0xd93a2b) {
    const m = new VoxelModel();
    for (let y = 0; y > -3; y--) m.set(0, y, 0, 0x333333);
    m.box(-1, -4, -1, 1, -4, 1, 0x222222);
    m.box(-2, -8, -2, 2, -5, 2, color);
    m.box(-1, -9, -1, 1, -9, 1, 0x222222);
    m.set(0, -10, 0, 0xffcf6b);
    return m;
}

function shellString() {
    const m = new VoxelModel();
    for (let y = 0; y > -8; y--) m.set(0, y, 0, y % 3 === 0 ? 0xffc0cb : 0xbfa780);
    ball(m, 0, -10, 0, 1, () => 0xfff1d6);
    m.set(0, -12, 0, 0xffa07a);
    return m;
}

function ristra() {
    const m = new VoxelModel();
    m.set(0, 0, 0, 0x8b6b4a).set(0, -1, 0, 0x8b6b4a);
    for (let y = -2; y > -10; y--) {
        m.set(0, y, 0, y % 2 ? 0xc0392b : 0xa93226);
        if (y % 2) m.set(1, y, 0, 0xc0392b).set(-1, y, 0, 0xa93226);
    }
    return m;
}

function icicle() {
    const m = new VoxelModel();
    m.box(-1, 0, -1, 1, -2, 1, 0xd8f4ff);
    m.box(0, -3, 0, 0, -8, 0, 0xbfefff);
    m.set(0, -9, 0, 0xffffff);
    return m;
}

// ---------------------------------------------------------------------------------------------
// Bosses (one per stage)

export function makeBossMothership() {
    const m = new VoxelModel();
    for (let x = -11; x <= 11; x++) {
        for (let z = -11; z <= 11; z++) {
            const d = x * x + z * z;
            if (d <= 30) m.set(x, -1, z, 0x3a4250);
            if (d <= 60) m.set(x, 0, z, 0x56606f);
            if (d <= 124) m.set(x, 1, z, d > 100 && (x + z) % 2 === 0 ? 0x3bff6a : 0xaab6c3);
            if (d <= 90) m.set(x, 2, z, 0x8796a5);
            if (d <= 36) m.set(x, 3, z, 0x7fe7ff);
            if (d <= 16) m.set(x, 4, z, 0x7fe7ff);
            if (d <= 4) m.set(x, 5, z, 0xb9f4ff);
        }
    }
    m.set(-1, 4, 4, 0x5dff5d).set(1, 4, 4, 0x5dff5d).set(-1, 5, 3, 0x111111).set(1, 5, 3, 0x111111);
    return m;
}

export function makeBossGator() {
    const m = new VoxelModel();
    const g = 0x3d7a3a;
    const dg = 0x2c5c2a;
    for (let x = -8; x <= 8; x++) {
        for (let z = -8; z <= 8; z++) {
            const d = x * x + z * z;
            if (d <= 64) m.set(x, 0, z, d > 49 && (x + z) % 2 === 0 ? 0xff9f1c : 0xaab6c3);
            if (d <= 25) m.set(x, -1, z, 0x56606f);
        }
    }
    // alligator head riding on top, snout pointing +x
    m.box(-5, 1, -3, 4, 3, 3, g);
    m.box(5, 1, -2, 12, 2, 2, g);
    m.box(5, 1, -2, 12, 1, 2, 0xd7c48a);
    for (let x = 5; x <= 12; x += 2) m.set(x, 2, 3, 0xffffff).set(x, 2, -3, 0xffffff);
    m.set(12, 3, 0, dg).set(12, 3, 1, 0x111111).set(12, 3, -1, 0x111111);
    m.box(0, 4, -3, 2, 5, -2, g).box(0, 4, 2, 2, 5, 3, g);
    m.set(2, 5, -3, 0xffd400).set(2, 5, 3, 0xffd400).set(3, 5, -3, 0x111111).set(3, 5, 3, 0x111111);
    for (let x = -5; x <= 3; x += 2) m.set(x, 4, 0, dg);
    m.box(-9, 1, -1, -6, 2, 1, g).set(-10, 2, 0, dg);
    return m;
}

export function makeDragonHead() {
    const m = new VoxelModel();
    const red = 0xd32f2f;
    const gold = 0xf2c230;
    m.box(0, 0, -2, 5, 3, 2, red);
    m.box(6, 0, -2, 8, 1, 2, red);
    m.box(6, 0, -2, 8, 0, 2, gold);
    m.set(8, 2, -1, 0x111111).set(8, 2, 1, 0x111111);
    m.set(4, 4, -1, 0xffffff).set(4, 4, 1, 0xffffff).set(5, 3, -2, 0xffeb3b).set(5, 3, 2, 0xffeb3b);
    m.box(1, 4, -2, 1, 6, -2, gold).box(1, 4, 2, 1, 6, 2, gold).set(0, 7, -2, gold).set(0, 7, 2, gold);
    for (let z = -2; z <= 2; z += 4) m.set(8, -1, z, 0xffffff);
    m.box(-1, 1, -1, -1, 2, 1, gold);
    m.set(9, 1, -2, gold).set(10, 0, -3, gold).set(9, 1, 2, gold).set(10, 0, 3, gold);
    return m;
}

export function makeDragonSegment(i) {
    const m = new VoxelModel();
    const c = i % 2 ? 0xd32f2f : 0xb71c1c;
    m.box(-2, -2, -2, 2, 2, 2, c);
    m.box(-2, -2, -2, 2, -2, 2, 0xf2c230);
    m.set(0, 3, 0, 0xf2c230).set(-1, 3, 0, 0xffe082);
    return m;
}

export function makeBossScorpion() {
    const m = new VoxelModel();
    const b = 0x7a4a2a;
    const d = 0x5a321b;
    m.box(-5, 0, -3, 5, 3, 3, b);
    m.box(-5, 3, -2, 5, 3, 2, d);
    for (const z of [-4, 4]) {
        for (let x = -4; x <= 4; x += 2) m.set(x, -1, z, d).set(x, -2, z + Math.sign(z), d);
    }
    // claws
    for (const z of [-3, 3]) {
        m.box(6, 1, z, 9, 1, z, b);
        m.box(10, 0, z - 1, 11, 2, z + 1, d);
        m.set(12, 2, z, b).set(12, 0, z, b);
    }
    m.set(6, 3, -1, 0xff1744).set(6, 3, 1, 0xff1744);
    // tail over the back
    const tail = [[-6, 2], [-7, 4], [-7, 6], [-6, 8], [-4, 9], [-2, 9], [0, 8]];
    tail.forEach(([x, y], i) => m.box(x, y, -1, x, y + 1, 1, i % 2 ? b : d));
    m.set(1, 7, 0, 0x76ff03).set(2, 6, 0, 0x76ff03);
    // hover jets
    m.box(-3, -2, -1, -2, -1, 1, 0x56606f).box(2, -2, -1, 3, -1, 1, 0x56606f);
    return m;
}

export function makeBossFrost() {
    const m = new VoxelModel();
    for (let y = -7; y <= 7; y++) {
        const r = 7 - Math.abs(y);
        for (let x = -r; x <= r; x++) {
            for (let z = -r; z <= r; z++) {
                if (Math.abs(x) + Math.abs(z) <= r) {
                    const shell = Math.abs(x) + Math.abs(z) >= r - 1;
                    m.set(x, y, z, shell ? ((x + y + z) % 3 === 0 ? 0xe1f8ff : 0x9fe3ff) : 0x5fb8e8);
                }
            }
        }
    }
    for (const [x, z] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) {
        const h = x === 0 && z === 0 ? 6 : 3;
        for (let y = 8; y < 8 + h; y++) m.set(x, y, z, 0xdaf6ff);
    }
    m.set(-2, 1, 6, 0x0d47a1).set(2, 1, 6, 0x0d47a1).box(-2, -1, 6, 2, -1, 6, 0x0d47a1);
    return m;
}

export function makeFrostOrb() {
    return ball(new VoxelModel(), 0, 0, 0, 2, (x, y, z) => ((x + y + z) % 2 === 0 ? 0xbfefff : 0x7fd3ff));
}

export function makeBossShot(color) {
    return ball(new VoxelModel(), 0, 0, 0, 1, () => color);
}

// ---------------------------------------------------------------------------------------------
// The themes

export const THEMES = [
    {
        id: 'christmas',
        name: 'Christmas Eve',
        blurb: 'Light up the town! Toss a present down every chimney.',
        sky: 0x050914, fog: 0x0a1430, hemi: [0xa8bcff, 0x2a2440], moon: 0xfff6d6,
        ground: { top: [0xf1f6fb, 0xd8e6f5], under: 0xc4d3e3, soil: 0x5a4a40, deep: 0x3c3640 },
        core: [0x2f6b3a, 0x245a2f],
        weather: 'snow',
        bulbs: BULB_COLORS,
        house: withExtras(christmasHouse, [church, townhouse, shop]),
        globe: { town: [church, townhouse, shop, christmasHouse], landmarks: [() => makeTree(12), clockTower], comic: reindeerLounger },
        props: [() => makeTree(6), () => makeTree(8), () => makeTree(10), () => snowman(), () => giftPile()],
        center: [() => makeTree(12), () => makeTree(10), () => giftPile(), () => candyCane(), () => snowman()],
        hanging: [() => ornamentBall(0xd62839), () => ornamentBall(0xf2c230), () => ornamentBall(0x1f9d55), () => ornamentBall(0x2a6fdb)],
        song: 0,
        boss: 'mothership', bossName: 'THE MOTHER SAUCER'
    },
    {
        id: 'florida',
        name: 'Florida Christmas',
        blurb: 'Palm trees, warm nights and flamingos. Same job, less snow.',
        sky: 0x120a2a, fog: 0x2a1a48, hemi: [0xffc8a8, 0x3a2a40], moon: 0xffe0b0,
        ground: { top: [0xf2deb0, 0xe8d09c], under: 0xd9bf88, soil: 0x9a7b5a, deep: 0x5a4a3a },
        core: [0x1e88c8, 0x1a6fa8],
        weather: 'fireflies',
        bulbs: [0xff4fa3, 0x2ee6d6, 0xffd23f, 0xff7b29, 0x7cff4f, 0xffffff],
        house: withExtras(floridaHouse, [stiltHouse, motel, lighthouseCottage]),
        globe: { town: [motel, stiltHouse, floridaHouse, lighthouseCottage], landmarks: [ferrisWheel, fountainLake], comic: gatorFloatie },
        props: [() => palm(1), () => palm(2), () => palm(3), () => flamingo(), () => beachBall()],
        center: [() => palm(4), () => palm(5), () => flamingo(), () => beachBall(), () => palm(6)],
        hanging: [() => shellString(), () => ornamentBall(0xff4fa3), () => ornamentBall(0x2ee6d6)],
        song: 1,
        boss: 'gator', bossName: 'THE GATOR SAUCER'
    },
    {
        id: 'japan',
        name: 'Snowy Kyoto',
        blurb: 'Lanterns, blossoms and tiled roofs. Mind the dragon.',
        sky: 0x0b0a1e, fog: 0x1c1a38, hemi: [0xd8c8ff, 0x2a2238], moon: 0xffeef5,
        ground: { top: [0xf4f0f4, 0xf7dbe6], under: 0xcdbfc8, soil: 0x4a3a40, deep: 0x2e2830 },
        core: [0x5a3e5a, 0x4a324a],
        weather: 'petals',
        bulbs: [0xff3b30, 0xff8a3d, 0xfff1c1, 0xff5e7a],
        house: withExtras(japanHouse, [pagodaHouse, teaHouse, machiya]),
        globe: { town: [machiya, teaHouse, japanHouse, machiya], landmarks: [pagodaBig, mountFuji, luckyCat], comic: onsenMonkey },
        props: [() => cherryTree(1), () => cherryTree(2), () => stoneLantern(), () => torii(), () => cherryTree(3)],
        center: [() => cherryTree(4), () => torii(), () => cherryTree(5), () => stoneLantern()],
        hanging: [() => paperLantern(0xd93a2b), () => paperLantern(0xff8a3d), () => paperLantern(0xfff1c1)],
        song: 2,
        boss: 'dragon', bossName: 'THE LANTERN DRAGON'
    },
    {
        id: 'desert',
        name: 'Desert Nights',
        blurb: 'Adobe homes and luminarias under a huge desert moon.',
        sky: 0x0d0b1f, fog: 0x2a1c30, hemi: [0xffd6a8, 0x3a2420], moon: 0xfff0c8,
        ground: { top: [0xe0b07a, 0xd49e66], under: 0xc48c58, soil: 0x9a6a40, deep: 0x6a4a30 },
        core: [0xb86a3a, 0x9a5a30],
        weather: 'sand',
        bulbs: [0xff9a2e, 0xffc65a, 0xff5a2e, 0x43a047],
        house: withExtras(desertHouse, [pueblo, mission, diner]),
        globe: { town: [pueblo, mission, desertHouse, diner], landmarks: [mesaArch, () => saguaro(7)], comic: santaCamel, extra: meltingSnowman },
        props: [() => saguaro(1), () => saguaro(2), () => rockPile(), () => saguaro(3)],
        center: [() => saguaro(4), () => saguaro(5), () => rockPile(), () => saguaro(6)],
        hanging: [() => ristra(), () => ristra()],
        song: 3,
        boss: 'scorpion', bossName: 'THE SCORPION SAUCER'
    },
    {
        id: 'northpole',
        name: 'The North Pole',
        blurb: "Last stop: Santa's own neighbourhood. Don't let it go dark.",
        sky: 0x030714, fog: 0x0a1a2a, hemi: [0xbfe6ff, 0x203040], moon: 0xeaf6ff,
        ground: { top: [0xffffff, 0xeaf6ff], under: 0xcfe8f8, soil: 0x9fc4dc, deep: 0x6f94b0 },
        core: [0xe53935, 0xffffff],
        weather: 'blizzard',
        aurora: true,
        bulbs: [0xff3b3b, 0x3bff6a, 0xffffff, 0xffd83b, 0x3b8cff],
        house: withExtras(northPoleHouse, [iglooHouse, workshop, gingerTower]),
        globe: { town: [gingerTower, iglooHouse, northPoleHouse, iglooHouse], landmarks: [() => workshop(0).model, northPoleSign], comic: stuckPolarBear },
        props: [() => candyCane(), () => makeTree(8), () => iceCrystal(), () => snowman(), () => giftPile()],
        center: [() => candyCane(), () => makeTree(12), () => giftPile(), () => iceCrystal(), () => snowman()],
        hanging: [() => icicle(), () => ornamentBall(0xe53935), () => icicle(), () => ornamentBall(0xffffff)],
        song: 4,
        boss: 'frost', bossName: 'THE FROST KING'
    }
];
