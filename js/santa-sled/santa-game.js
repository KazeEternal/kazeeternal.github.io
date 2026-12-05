// Santa's Sled: the game behind the Home page easter egg. Loaded only after someone clicks the
// sled (see santa-sled.js). Everything on screen is voxels: the town wraps around a cylinder,
// Santa throws presents in an arc to light up the houses, and UFOs try to steal them.

import * as THREE from './vendor/three.module.min.js';
import {
    VoxelModel, makeSled, makeHusky, makeReindeer, makePresent, makeUfo, makeCookie,
    makeParachute, makeCannon, makeMastiffHead, makeMastiffBody, PRESENT_COLORS, BULB_COLORS
} from './voxel-models.js?v=20261129n';
import {
    THEMES, makeBossMothership, makeBossGator, makeDragonHead, makeDragonSegment, makeBossScorpion,
    makeBossFrost, makeFrostOrb, makeBossShot
} from './santa-themes.js?v=20261129n';
import { Music } from './santa-music.js?v=20261129n';

// ---------------------------------------------------------------------------------------------
// Tuning

// The play area is the outside of an upright cylinder around a snow globe. Gameplay runs in
// "plane" coordinates (x = distance around the circumference, y = height, z = depth toward the
// viewer), which are wrapped onto the cylinder for drawing.
const RP = 70;                // radius of the play ring; about four screens around at sled distance
const CIRC = Math.PI * 2 * RP;
const FLOOR_R = RP + 12;      // the snowy floor disc under everything
const GLOBE_R = 33;           // snow globe in the middle
const GLOBE_BASE = 6;
const TOP_Y = 58;             // roughly the top of the screen
const GRAVITY = 30;
const SLED_SCALE = 0.4;
const HOUSE_SCALE = 0.5;
const SLED_MIN_Y = 16;
const SLED_MAX_Y = 46;
const SLED_MAX_SPEED = 30;
const TURBO_MULT = 1.85;
const AIM_HALF_FAN = (85 * Math.PI) / 180;   // throws go within 85 degrees either side of straight up
const POWER_MIN = 10;
const POWER_MAX = 36;
const BOSS_TIME = 100;
const TEAM = { lead: 0.6, deer: [5.9, 11.6], sled: 17.6 }; // distances along the trail behind Sasha's nose
const MUSIC_KEY = 'pondSantaSled.music';
const SCORE_KEY = 'pondSantaSled.scores.v1';
const INITIALS_KEY = 'pondSantaSled.initials';
const MUTE_KEY = 'pondSantaSled.muted';
const LEGEND_KEY = 'pondSantaSled.legend';
const TOUCH_KEY = 'pondSantaSled.touchScheme';
// Graphics quality. 'high' for desktop GPUs; 'low' for phones, tablets and modest machines
// (no shadows, coarser voxels, fewer lights, 1x pixels). Override with ?santaq=low|high.
const QUALITY = (() => {
    let q = null;
    try { q = new URLSearchParams(location.search).get('santaq') || localStorage.getItem('pondSantaSled.quality'); } catch (e) { q = null; }
    if (q !== 'low' && q !== 'high') {
        const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
        const weak = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
        q = coarse || weak ? 'low' : 'high';
    }
    return q === 'low'
        ? { name: 'low', detail: 2, shadows: false, pixelRatio: 1, homeLights: 2, cookieLights: 1 }
        : { name: 'high', detail: 4, shadows: true, pixelRatio: 1.5, homeLights: 6, cookieLights: 2 };
})();
const IDLE_PAUSE_MS = 3 * 60 * 1000;   // pause after 3 idle minutes in play
const IDLE_EXIT_MS = 10 * 60 * 1000;   // close the game after 10 idle minutes
const Z_TOP = 2147483600;

const WEAPONS = {
    snowball:    { name: 'Snowball Cannon',    rate: 5,   speed: 80,  dmg: 1, grav: 3,  life: 2.2 },
    candycane:   { name: 'Candy Cane Spread',  rate: 4,   speed: 75,  dmg: 1, grav: 4,  life: 1.4, spread: [-0.2, 0, 0.2], duration: 25 },
    ornament:    { name: 'Ornament Bombs',     rate: 1.6, speed: 52,  dmg: 3, grav: 22, life: 2.5, blast: 10, ammo: 18 },
    icicle:      { name: 'Icicle Lances',      rate: 8,   speed: 120, dmg: 1, grav: 0,  life: 1.0, pierce: true, ammo: 60 },
    gingerbread: { name: 'Gingerbread Homing', rate: 3,   speed: 42,  dmg: 2, grav: 0,  life: 3.0, homing: true, ammo: 24 },
    jingle:      { name: 'Jingle Bell Ring',   rate: 1.3, speed: 60,  dmg: 2, grav: 0,  life: 0.9, ring: 12, ammo: 12 }
};
const POWERUPS = ['candycane', 'ornament', 'icicle', 'gingerbread', 'jingle'];
// colour and icon for each weapon: used for the glowing cookies and the weapon slots
const WEAPON_LOOK = {
    snowball:    { color: 0xe3f2fd, icon: '❄', short: 'SNOWBALL' },
    candycane:   { color: 0xff3b5c, icon: '🍬', short: 'CANDY SPREAD' },
    ornament:    { color: 0xffc400, icon: '🎄', short: 'ORNAMENT BOMB' },
    icicle:      { color: 0x4dd0e1, icon: '🧊', short: 'ICICLE LANCE' },
    gingerbread: { color: 0xc77d3a, icon: '🍪', short: 'GINGER HOMING' },
    jingle:      { color: 0xffe14d, icon: '🔔', short: 'JINGLE RING' }
};
const SLOT_COUNT = 3;
const hexCss = (h) => '#' + h.toString(16).padStart(6, '0');

// ---------------------------------------------------------------------------------------------
// Small helpers

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const angDiff = (a, b) => {
    let d = (a - b) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
};
// shortest signed distance around the ring from b to a
const wrapDs = (a, b) => {
    let d = (a - b) % CIRC;
    if (d > CIRC / 2) d -= CIRC;
    if (d < -CIRC / 2) d += CIRC;
    return d;
};
// plane (s, y, depth) -> world position on the cylinder
// Distance measured on the play surface only (around the ring and up), ignoring depth, so
// shots, UFOs and the sled always meet on the same plane whatever the sled's turning arc does.
const planeDist = (a, b) => Math.hypot(wrapDs(a.x, b.x), a.y - b.y);
const toWorld = (p, out = new THREE.Vector3()) => {
    const th = p.x / RP;
    const r = RP + p.z;
    return out.set(Math.sin(th) * r, p.y, Math.cos(th) * r);
};
// plane direction -> world direction at around-the-ring position s
const dirToWorld = (s, v, out = new THREE.Vector3()) => {
    const th = s / RP;
    const c = Math.cos(th);
    const sn = Math.sin(th);
    return out.set(c * v.x + sn * v.z, v.y, -sn * v.x + c * v.z);
};
// place a mesh at plane position p; roll turns it within the play surface
const placeMesh = (mesh, p, roll = 0, yaw = 0, pitch = 0) => {
    toWorld(p, mesh.position);
    mesh.rotation.set(pitch, p.x / RP + yaw, roll, 'YXZ');
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function hash3(x, y, z) {
    let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// ---------------------------------------------------------------------------------------------
// Voxel geometry: one BufferGeometry per model, hidden faces dropped, colours baked per vertex.

const FACES = [
    { n: [1, 0, 0], d: [1, 0, 0], tint: 0.9, c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
    { n: [-1, 0, 0], d: [-1, 0, 0], tint: 0.9, c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
    { n: [0, 1, 0], d: [0, 1, 0], tint: 1.08, c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
    { n: [0, -1, 0], d: [0, -1, 0], tint: 0.7, c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { n: [0, 0, 1], d: [0, 0, 1], tint: 1.0, c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    { n: [0, 0, -1], d: [0, 0, -1], tint: 0.85, c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] }
];

class GeoBuilder {
    constructor() {
        this.pos = [];
        this.nor = [];
        this.col = [];
        this.idx = [];
        this.n = 0;
    }

    face(f, x, y, z, s, color, ox, oy, oz) {
        const F = FACES[f];
        const t = F.tint;
        for (const c of F.c) {
            this.pos.push((x + c[0]) * s + ox, (y + c[1]) * s + oy, (z + c[2]) * s + oz);
            this.nor.push(F.n[0], F.n[1], F.n[2]);
            this.col.push(color.r * t, color.g * t, color.b * t);
        }
        const n = this.n;
        this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
        this.n += 4;
    }

    build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
        g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
        g.computeBoundingSphere();
        return g;
    }
}

const _c = new THREE.Color();

// Voxel models are drawn at twice their authored resolution: every voxel becomes a 2x2x2 block
// of finer voxels, exposed outer corners are shaved off (so silhouettes read rounder), each fine
// voxel gets its own slight colour grain, and every vertex is shaded with ambient occlusion so
// creases and undersides fall into soft shadow.
function modelGeometry(model, { scale = 1, center = 'bottom', offset = null, variation = 0.06, detail = 2 } = {}) {
    const b = model.bounds();
    let ox = 0;
    let oy = 0;
    let oz = 0;
    if (offset) {
        [ox, oy, oz] = offset;
    } else if (center === 'center') {
        ox = -(b.minX + b.maxX + 1) / 2 * scale;
        oy = -(b.minY + b.maxY + 1) / 2 * scale;
        oz = -(b.minZ + b.maxZ + 1) / 2 * scale;
    } else if (center === 'bottom') {
        ox = -(b.minX + b.maxX + 1) / 2 * scale;
        oy = -b.minY * scale;
        oz = -(b.minZ + b.maxZ + 1) / 2 * scale;
    }
    const gb = new GeoBuilder();
    const voxels = model.voxels();
    detail = Math.min(detail, QUALITY.detail);
    if (detail < 2) {
        for (const v of voxels) {
            _c.setHex(v.c);
            const k = 1 + (hash3(v.x, v.y, v.z) - 0.5) * 2 * variation;
            _c.r *= k; _c.g *= k; _c.b *= k;
            for (let f = 0; f < 6; f++) {
                const d = FACES[f].d;
                if (!model.has(v.x + d[0], v.y + d[1], v.z + d[2])) gb.face(f, v.x, v.y, v.z, scale, _c, ox, oy, oz);
            }
        }
        return gb.build();
    }
    // fine grid: each voxel becomes N x N x N, with its exposed edges bevelled and corners
    // rounded (only across features at least two voxels thick, so planks and rails keep their shape)
    const N = detail;
    const key = (x, y, z) => ((x + 1024) * 2048 + (y + 1024)) * 2048 + (z + 1024);
    const fine = new Map();
    const m = (x, y, z) => model.has(x, y, z);
    for (const v of voxels) {
        let nb = 0;
        for (const d of FACES) if (m(v.x + d.d[0], v.y + d.d[1], v.z + d.d[2])) nb++;
        for (let sx = 0; sx < N; sx++) for (let sy = 0; sy < N; sy++) for (let sz = 0; sz < N; sz++) {
            if (nb >= 2) {
                const u = [(sx + 0.5) / N - 0.5, (sy + 0.5) / N - 0.5, (sz + 0.5) / N - 0.5];
                let r = 0;
                let axes = 0;
                for (let ax = 0; ax < 3; ax++) {
                    if (Math.abs(u[ax]) < 0.2) continue;
                    const dir = Math.sign(u[ax]);
                    const o = [0, 0, 0];
                    o[ax] = dir;
                    const out = !m(v.x + o[0], v.y + o[1], v.z + o[2]);
                    const thick = m(v.x - o[0], v.y - o[1], v.z - o[2]);
                    if (out && thick) { r += (Math.abs(u[ax]) * 2) ** 2; axes++; }
                }
                if (axes >= 2 && r > (N >= 3 ? 0.8 : 1.9)) continue;
            }
            fine.set(key(v.x * N + sx, v.y * N + sy, v.z * N + sz), v.c);
        }
    }
    const has = (x, y, z) => fine.has(key(x, y, z));
    const s2 = scale / N;
    const col = new THREE.Color();
    for (const [k, c] of fine) {
        const z = (k % 2048) - 1024;
        const y = (Math.floor(k / 2048) % 2048) - 1024;
        const x = Math.floor(k / 4194304) - 1024;
        col.setHex(c);
        const g = 1 + (hash3(x, y, z) - 0.5) * 2 * variation * 1.25;
        col.r *= g; col.g *= g; col.b *= g;
        for (let f = 0; f < 6; f++) {
            const F = FACES[f];
            const nx = x + F.d[0];
            const ny = y + F.d[1];
            const nz = z + F.d[2];
            if (has(nx, ny, nz)) continue;
            // the two in-plane axes of this face
            const axis = F.d[0] ? 0 : F.d[1] ? 1 : 2;
            const ta = (axis + 1) % 3;
            const tb = (axis + 2) % 3;
            const ao = [];
            for (const cn of F.c) {
                const sa = cn[ta] ? 1 : -1;
                const sb = cn[tb] ? 1 : -1;
                const p = [nx, ny, nz];
                const pa = p.slice(); pa[ta] += sa;
                const pb = p.slice(); pb[tb] += sb;
                const pc = p.slice(); pc[ta] += sa; pc[tb] += sb;
                const s1 = has(pa[0], pa[1], pa[2]) ? 1 : 0;
                const s3 = has(pb[0], pb[1], pb[2]) ? 1 : 0;
                const cc = has(pc[0], pc[1], pc[2]) ? 1 : 0;
                const occ = s1 && s3 ? 3 : s1 + s3 + cc;
                ao.push(1 - occ * 0.17);
            }
            const t = F.tint;
            const base = gb.n;
            for (let i = 0; i < 4; i++) {
                const cn = F.c[i];
                gb.pos.push((x + cn[0]) * s2 + ox, (y + cn[1]) * s2 + oy, (z + cn[2]) * s2 + oz);
                gb.nor.push(F.n[0], F.n[1], F.n[2]);
                const a = ao[i] * t;
                gb.col.push(col.r * a, col.g * a, col.b * a);
            }
            // flip the quad's diagonal where that keeps the occlusion gradient smooth
            if (ao[0] + ao[2] < ao[1] + ao[3]) gb.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
            else gb.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
            gb.n += 4;
        }
    }
    return gb.build();
}

function modelColors(model) {
    return model.voxels().map((v) => v.c);
}

// A flat voxel disc (or ring) lying on y = 0 around the cylinder's axis, as a true voxel grid.
// colorFn(radius, hash, angle, layer) picks each voxel's colour.
function discGeometry(rOut, rIn, y0, y1, colorFn) {
    const size = Math.ceil(rOut) + 2;
    const W = size * 2;
    const solid = new Uint8Array(W * W);
    const radius = new Float32Array(W * W);
    for (let j = 0; j < W; j++) {
        for (let i = 0; i < W; i++) {
            const d = Math.hypot(i - size + 0.5, j - size + 0.5);
            solid[j * W + i] = d <= rOut && d > rIn ? 1 : 0;
            radius[j * W + i] = d;
        }
    }
    const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= W) ? 0 : solid[j * W + i];
    const gb = new GeoBuilder();
    const col = new THREE.Color();
    for (let j = 0; j < W; j++) {
        for (let i = 0; i < W; i++) {
            if (!solid[j * W + i]) continue;
            const x = i - size;
            const z = j - size;
            const ang = Math.atan2(x + 0.5, z + 0.5);
            for (let y = y0; y <= y1; y++) {
                const h = hash3(i, y, j);
                col.setHex(colorFn(radius[j * W + i], h, ang, y));
                const k = 1 + (h - 0.5) * 0.1;
                col.r *= k; col.g *= k; col.b *= k;
                if (y === y1) gb.face(2, x, y, z, 1, col, 0, 0, 0);
                if (!at(i + 1, j)) gb.face(0, x, y, z, 1, col, 0, 0, 0);
                if (!at(i - 1, j)) gb.face(1, x, y, z, 1, col, 0, 0, 0);
                if (!at(i, j + 1)) gb.face(4, x, y, z, 1, col, 0, 0, 0);
                if (!at(i, j - 1)) gb.face(5, x, y, z, 1, col, 0, 0, 0);
            }
        }
    }
    return gb.build();
}

function floorGeometry(theme) {
    const g = theme.ground;
    return discGeometry(FLOOR_R, 0, -3, -1, (r, h, ang, y) => {
        if (y === -1) return h < 0.12 ? g.top[1] : g.top[0];
        if (y === -2) return g.under;
        return g.soil;
    });
}

// The snow globe's plinth: a stepped round base with a band of the stage's colours.
function globeBaseGeometry(theme) {
    const [a, b] = theme.core;
    return discGeometry(GLOBE_R + 2, 0, 0, GLOBE_BASE - 1, (r, h, ang, y) => {
        if (y === GLOBE_BASE - 1) return 0xf2c230;
        if (y === 0) return 0x5a3a22;
        return Math.floor((ang + Math.PI) / (Math.PI / 10)) % 2 ? a : b;
    });
}

function globeMoundGeometry(theme) {
    const g = theme.ground;
    return discGeometry(GLOBE_R - 2, 0, GLOBE_BASE, GLOBE_BASE + 1, (r, h) => (h < 0.15 ? g.top[1] : g.top[0]));
}

function sphereModel(radius, colorFn) {
    const m = new VoxelModel();
    for (let x = -radius; x <= radius; x++) {
        for (let y = -radius; y <= radius; y++) {
            for (let z = -radius; z <= radius; z++) {
                if (x * x + y * y + z * z <= radius * radius + radius) m.set(x, y, z, colorFn(x, y, z));
            }
        }
    }
    return m;
}

function projectileModels() {
    const snowball = sphereModel(1, () => 0xf4f8ff);
    const candy = new VoxelModel();
    for (let x = 0; x < 5; x++) candy.set(x, 0, 0, x % 2 ? 0xffffff : 0xe53935);
    candy.set(4, 1, 0, 0xe53935).set(3, 2, 0, 0xffffff);
    const ornament = sphereModel(1, (x, y) => (y === 0 ? 0xf2c230 : 0xd62839));
    ornament.set(0, 2, 0, 0xb0b0b0);
    const icicle = new VoxelModel().box(0, 0, 0, 5, 0, 0, 0x9be7ff).set(6, 0, 0, 0xe1f8ff).box(0, 1, 0, 2, 1, 0, 0x9be7ff);
    const ginger = new VoxelModel();
    ginger.box(0, 0, 0, 2, 2, 0, 0xb5651d).box(-1, 1, 0, 3, 1, 0, 0xb5651d).box(0, 3, 0, 2, 4, 0, 0xb5651d);
    ginger.set(0, -1, 0, 0xb5651d).set(2, -1, 0, 0xb5651d).set(1, 1, 1, 0xffffff).set(0, 4, 1, 0x222222).set(2, 4, 1, 0x222222);
    const bell = sphereModel(1, () => 0xf2c230);
    bell.set(0, 2, 0, 0xd62839);
    return { snowball, candycane: candy, ornament, icicle, gingerbread: ginger, jingle: bell };
}

// ---------------------------------------------------------------------------------------------
// Voxel particles: debris, sparkles and the streams that pour presents into chimneys.

class VoxelParticles {
    constructor(scene, cap = 3000) {
        this.cap = cap;
        this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false }), cap);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        this.mesh.count = 0;
        scene.add(this.mesh);
        this.list = [];
        this.m = new THREE.Matrix4();
        this.q = new THREE.Quaternion();
        this.e = new THREE.Euler();
        this.s = new THREE.Vector3();
        this.p = new THREE.Vector3();
        this.col = new THREE.Color();
    }

    spawn(o) {
        if (this.list.length >= this.cap) this.list.shift();
        const p = {
            mode: o.mode || 'debris',
            pos: o.pos.clone(),
            vel: o.vel ? o.vel.clone() : new THREE.Vector3(),
            color: o.color ?? 0xffffff,
            size: o.size ?? 0.6,
            life: o.life ?? 1.2,
            age: 0,
            grav: o.grav ?? 1,
            drag: o.drag ?? 0.6,
            rot: new THREE.Vector3(rand(0, TAU), rand(0, TAU), 0),
            spin: new THREE.Vector3(rand(-8, 8), rand(-8, 8), 0),
            delay: o.delay || 0,
            from: o.from, ctrl: o.ctrl, to: o.to, toFn: o.toFn,
            onArrive: o.onArrive,
            world: !!o.world
        };
        this.list.push(p);
        return p;
    }

    burst(pos, colors, count, speed = 14, size = 0.7, life = 1.3, grav = 1) {
        for (let i = 0; i < count; i++) {
            const v = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.3, 1));
            this.spawn({ pos, vel: v, color: Array.isArray(colors) ? pick(colors) : colors, size: size * rand(0.6, 1.2), life: life * rand(0.6, 1.2), grav });
        }
    }

    update(dt) {
        const w = new THREE.Vector3();
        let n = 0;
        for (let i = this.list.length - 1; i >= 0; i--) {
            const p = this.list[i];
            if (p.delay > 0) {
                p.delay -= dt;
                if (p.mode !== 'stream') continue;
            } else {
                p.age += dt;
            }
            if (p.age >= p.life) {
                if (p.onArrive) p.onArrive();
                this.list.splice(i, 1);
                continue;
            }
            let scale = p.size;
            if (p.mode === 'stream') {
                if (p.delay > 0) {
                    p.pos.copy(p.from);
                } else {
                    const t = p.age / p.life;
                    const e = t * t * (3 - 2 * t);
                    const to = p.toFn ? p.toFn() : p.to;
                    const a = 1 - e;
                    p.pos.set(
                        a * a * p.from.x + 2 * a * e * p.ctrl.x + e * e * to.x,
                        a * a * p.from.y + 2 * a * e * p.ctrl.y + e * e * to.y,
                        a * a * p.from.z + 2 * a * e * p.ctrl.z + e * e * to.z
                    );
                    if (t > 0.8) scale *= (1 - t) / 0.2;
                }
            } else {
                p.vel.y -= GRAVITY * p.grav * dt;
                p.vel.multiplyScalar(Math.exp(-p.drag * dt));
                p.pos.addScaledVector(p.vel, dt);
                if (p.grav > 0 && p.pos.y < p.size * 0.5) {
                    p.pos.y = p.size * 0.5;
                    p.vel.multiplyScalar(0.25);
                    p.spin.multiplyScalar(0.5);
                }
                const fade = p.age / p.life;
                if (fade > 0.6) scale *= 1 - (fade - 0.6) / 0.4;
                p.rot.addScaledVector(p.spin, dt);
            }
            this.e.set(p.rot.x, p.rot.y, 0);
            this.q.setFromEuler(this.e);
            this.s.set(scale, scale, scale);
            this.m.compose(p.world ? p.pos : toWorld(p.pos, w), this.q, this.s);
            this.mesh.setMatrixAt(n, this.m);
            this.col.setHex(p.color);
            this.mesh.setColorAt(n, this.col);
            n++;
        }
        this.mesh.count = n;
        this.mesh.instanceMatrix.needsUpdate = true;
        if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }

    clear() {
        this.list.length = 0;
        this.mesh.count = 0;
    }
}

// ---------------------------------------------------------------------------------------------
// Input: keyboard, mouse and the Gamepad API (standard mapping).

class Input {
    constructor(game) {
        this.game = game;
        this.keys = new Set();
        this.pressed = new Set();
        this.typed = [];
        this.mouse = { x: 0, y: 0, left: false, right: false, leftPressed: false, moved: false, lastMove: 0 };
        this.pad = null;
        this.padButtons = [];
        this.padPrev = [];
        this.padAxes = [0, 0, 0, 0];
        this.navHold = { dir: null, t: 0 };
        this.lastDevice = 'mouse';
        this.on = [];
        const add = (target, type, fn, opts) => {
            target.addEventListener(type, fn, opts);
            this.on.push([target, type, fn, opts]);
        };
        add(window, 'keydown', (e) => {
            if (!game.active) return;
            const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
            if (!e.repeat) this.pressed.add(k);
            this.keys.add(k);
            if (e.key.length === 1 && /[a-z0-9]/i.test(e.key) && !e.repeat) this.typed.push(e.key.toUpperCase());
            if (!e.repeat && e.key === 'Backspace') this.typed.push('BACK');
            this.lastDevice = 'mouse';
            if (!(e.key === 'F11' || (e.key === 'Escape'))) e.preventDefault();
            e.stopPropagation();
        }, true);
        add(window, 'keyup', (e) => {
            if (!game.active) return;
            const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
            this.keys.delete(k);
            e.stopPropagation();
        }, true);
        add(window, 'blur', () => this.keys.clear());
        const el = game.root;
        // The mouse is captured (pointer lock) while flying so a stray click can never land on
        // another window or monitor; a drawn crosshair stands in for the hidden cursor.
        this.locked = false;
        add(document, 'pointerlockchange', () => {
            this.locked = document.pointerLockElement === game.root;
            if (this.locked && !this.mouse.seen) {
                this.mouse.x = window.innerWidth / 2;
                this.mouse.y = window.innerHeight * 0.4;
            }
            game.root.classList.toggle('ss-locked', this.locked);
            if (!this.locked && game.active && game.isPlaying() && !game.menu) game.pause();
        });
        add(document, 'pointerlockerror', () => { this.locked = false; });
        // Some browsers only report a controller after its connect event has been seen.
        add(window, 'gamepadconnected', (e) => { if (this.padIndex == null) this.padIndex = e.gamepad.index; game.padToast(e.gamepad.id, true); });
        add(window, 'gamepaddisconnected', (e) => { if (this.padIndex === e.gamepad.index) this.padIndex = null; game.padToast(e.gamepad.id, false); });
        add(el, 'mousemove', (e) => {
            // phones fire pretend mouse events after a touch; ignore those
            if (performance.now() - (this.touchAt || 0) < 1000) return;
            if (this.locked) {
                this.mouse.x = clamp(this.mouse.x + e.movementX, 0, window.innerWidth - 1);
                this.mouse.y = clamp(this.mouse.y + e.movementY, 0, window.innerHeight - 1);
            } else {
                this.mouse.x = e.clientX;
                this.mouse.y = e.clientY;
            }
            this.mouse.moved = true;
            this.mouse.seen = true;
            this.mouse.lastMove = performance.now();
            this.lastDevice = 'mouse';
        });
        add(el, 'mousedown', (e) => {
            if (performance.now() - (this.touchAt || 0) < 1000) return;
            if (e.target.closest && e.target.closest('button')) return;
            if (!this.locked && !game.menu) {
                // The first click only captures the mouse, so it doesn't also throw a present.
                this.lock();
                if (e.button === 0) return;
            }
            if (e.button === 0) { this.mouse.left = true; this.mouse.leftPressed = true; }
            if (e.button === 2) this.mouse.right = true;
            this.lastDevice = 'mouse';
            game.sfx.resume();
        });
        add(window, 'mouseup', (e) => {
            if (e.button === 0) this.mouse.left = false;
            if (e.button === 2) this.mouse.right = false;
        });
        add(el, 'contextmenu', (e) => e.preventDefault());
        this.wheel = 0;
        this.wheelAt = 0;
        add(el, 'wheel', (e) => {
            e.preventDefault();
            const now = performance.now();
            // one notch per step, however chatty the wheel or trackpad is
            if (now - this.wheelAt > 140 && Math.abs(e.deltaY) > 2) { this.wheel += Math.sign(e.deltaY); this.wheelAt = now; }
        }, { passive: false });
    }

    lock() {
        const el = this.game.root;
        if (this.lastDevice === 'touch') return;
        if (!el.requestPointerLock || document.pointerLockElement === el) return;
        try {
            const r = el.requestPointerLock();
            if (r && r.catch) r.catch(() => {});
        } catch (err) {
            // not allowed right now (no click yet); the next click tries again
        }
    }

    unlock() {
        if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    }

    poll(dt) {
        let pads = [];
        try { pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch (err) { pads = []; }
        // Prefer the pad the player last used, then any pad with the standard layout, then any
        // pad at all (some headsets and wheels register as gamepads too).
        const live = pads.filter((p) => p && p.connected !== false && p.buttons && p.buttons.length);
        // Stick with one controller. Only hand over to another one when the current pad has been
        // idle for a while and a button (not just an axis: wheels and some virtual pads rest with an
        // axis pinned) is pressed on the other. Flipping between devices every frame used to make
        // a held d-pad look like a stream of fresh presses.
        const now = performance.now();
        const pressing = (p) => p.buttons.some((b) => b && (b.pressed || b.value > 0.5));
        const moving = (p) => p.axes.slice(0, 4).some((a) => Math.abs(a) > 0.5);
        let pad = live.find((p) => p.index === this.padIndex) || null;
        if (pad && (pressing(pad) || moving(pad))) this.padActiveAt = now;
        if (!pad || now - (this.padActiveAt || 0) > 1500) {
            const other = live.find((p) => p !== pad && pressing(p));
            if (other) pad = other;
        }
        if (!pad) pad = live.find((p) => p.mapping === 'standard') || live[0] || null;
        const switched = !!pad && pad.index !== this.padIndex;
        if (pad) this.padIndex = pad.index;
        if (switched) this.padActiveAt = now;
        this.pad = pad;
        this.padPrev = this.padButtons;
        // Debounced buttons: a press counts the moment it happens, but a button that just let go
        // only counts as released after a short steady moment, which swallows contact bounce.
        const raw = pad ? Array.from(pad.buttons, (b) => !!b && (b.pressed || b.value > 0.5)) : [];
        if (!this.btnUp) this.btnUp = [];
        // a freshly picked controller starts with whatever it's holding treated as old news
        if (switched) this.padPrev = raw.slice();
        this.padButtons = raw.map((down, i) => {
            if (down) { this.btnUp[i] = 0; return true; }
            if (!this.padPrev[i]) return false;
            // only let go once it has read as released for 50ms in a row
            if (!this.btnUp[i]) this.btnUp[i] = now;
            return now - this.btnUp[i] < 50;
        });
        const dz = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
        this.padAxes = pad ? [dz(pad.axes[0] || 0), dz(pad.axes[1] || 0), dz(pad.axes[2] || 0), dz(pad.axes[3] || 0)] : [0, 0, 0, 0];
        if (pad && (this.padButtons.some(Boolean) || this.padAxes.some((a) => a !== 0))) {
            if (this.lastDevice !== 'pad') this.game.sfx.resume();
            this.lastDevice = 'pad';
        }
        if (this.game.touch) this.game.touch.apply(this);
        this.updateNav(now);
    }

    // Menu navigation that behaves like a person expects: one step per tap, then after a pause
    // a steady repeat while held. A direction only counts as released once it has stayed released
    // for a moment, a held direction locks out the others until it's let go, and the stick needs to
    // travel well past centre to engage and come well back to release.
    updateNav(now) {
        const h = this.navHold;
        this.navDir = null;
        const dir = this.rawDir();
        if (h.dir) {
            if (dir === h.dir || (dir && dir !== h.dir)) {
                h.lastSeen = now;
                if (dir === h.dir && now >= h.next) {
                    this.navDir = h.dir;
                    h.repeats = (h.repeats || 0) + 1;
                    h.next = now + Math.max(100, 170 - h.repeats * 6);
                }
            } else if (now - h.lastSeen > 90) {
                h.dir = null;
                h.releasedAt = now;
            }
            return;
        }
        if (dir && now - (h.releasedAt || 0) > 60 && now - (h.pressedAt || 0) > 110) {
            h.dir = dir;
            h.lastSeen = now;
            h.pressedAt = now;
            h.repeats = 0;
            h.next = now + 500;
            this.navDir = dir;
        }
    }

    rawDir() {
        const b = this.padButtons;
        const [ax, ay] = this.padAxes;
        // stick hysteresis: push past 0.65 to engage, keep counting it until it drops under 0.35
        const held = this.navHold.dir;
        const thr = (d) => (held === d ? 0.35 : 0.65);
        if (b[12] || ay < -thr('up') || this.keys.has('ArrowUp')) return 'up';
        if (b[13] || ay > thr('down') || this.keys.has('ArrowDown')) return 'down';
        if (b[14] || ax < -thr('left') || this.keys.has('ArrowLeft')) return 'left';
        if (b[15] || ax > thr('right') || this.keys.has('ArrowRight')) return 'right';
        return null;
    }

    padDown(i) { return !!this.padButtons[i]; }
    padPressed(i) { return !!this.padButtons[i] && !this.padPrev[i]; }
    key(k) { return this.keys.has(k); }
    keyPressed(...ks) { return ks.some((k) => this.pressed.has(k)); }

    moveX() {
        let x = this.padAxes[0];
        if (this.key('a') || this.key('ArrowLeft')) x = -1;
        if (this.key('d') || this.key('ArrowRight')) x = 1;
        return clamp(x, -1, 1);
    }

    moveY() {
        let y = -this.padAxes[1];
        if (this.key('w') || this.key('ArrowUp')) y = 1;
        if (this.key('s') || this.key('ArrowDown')) y = -1;
        return clamp(y, -1, 1);
    }

    // weapon slots: d-pad left/right or the mouse wheel cycle, 1-3 pick directly
    slotStep() {
        let d = 0;
        const now = performance.now();
        if (now - (this.slotStepAt || 0) > 160) {
            if (this.padPressed(14)) { d--; this.slotStepAt = now; }
            if (this.padPressed(15)) { d++; this.slotStepAt = now; }
        }
        if (this.wheel) d += Math.sign(this.wheel);
        return d;
    }
    slotPick() {
        for (let i = 1; i <= SLOT_COUNT; i++) if (this.keyPressed(String(i))) return i - 1;
        return -1;
    }

    firing() { return this.mouse.right || this.key(' ') || this.key('f') || this.padDown(7); }
    throwPressed() { return this.mouse.leftPressed || this.keyPressed('Enter', 'q') || this.padPressed(0) || this.padPressed(5); }
    chutePressed() { return this.keyPressed('e', 'c') || this.padPressed(1) || this.padPressed(4); }
    turbo() { return this.key('Shift') || this.padDown(6) || this.padDown(2); }
    pausePressed() { return this.keyPressed('p', 'Escape') || this.padPressed(9); }
    legendPressed() { return this.keyPressed('h') || this.padPressed(8); }
    mutePressed() { return this.keyPressed('m'); }
    musicPressed() { return this.keyPressed('n'); }
    confirmPressed() { return this.keyPressed('Enter', ' ') || this.padPressed(0); }
    backPressed() { return this.keyPressed('Escape') || this.padPressed(1); }

    endFrame() {
        this.pressed.clear();
        this.typed.length = 0;
        this.mouse.leftPressed = false;
        this.mouse.moved = false;
        this.wheel = 0;
    }

    dispose() {
        for (const [t, type, fn, opts] of this.on) t.removeEventListener(type, fn, opts);
    }
}

// ---------------------------------------------------------------------------------------------
// Touch controls for phones and tablets: a floating stick on the left half of the screen to fly,
// an aim stick on the right that also fires the current weapon when pushed hard, and buttons for
// presents, turbo and the parachute. They feed the same virtual "pad" the game already reads, and
// hide themselves whenever a real controller, keyboard or mouse is used.

const TOUCH_CSS = `
.ss-root{touch-action:none;-webkit-touch-callout:none}
.ss-touch{position:absolute;inset:0;display:none;z-index:2;pointer-events:none}
.ss-touch .ss-tzone,.ss-touch .ss-tb,.ss-touch .ss-aim,.ss-touch .ss-rotate{pointer-events:auto}
.ss-root.ss-menuopen .ss-touch>:not(.ss-rotate){display:none}
.ss-root.ss-touchmode .ss-touch{display:block}
.ss-root.ss-touchmode .ss-legend,.ss-root.ss-touchmode .ss-cross{display:none!important}
.ss-root.ss-touchmode{--sl:max(10px,env(safe-area-inset-left));--sr:max(10px,env(safe-area-inset-right));--st:max(6px,env(safe-area-inset-top));--sb:max(6px,env(safe-area-inset-bottom));
  --S:clamp(118px,36vmin,180px);--B:clamp(56px,16vmin,84px);--b:clamp(44px,12vmin,62px);--g:1.6vmin}
.ss-root.ss-touchmode .ss-slot{pointer-events:auto}
.ss-root.ss-touchmode .ss-tl{left:var(--sl);top:var(--st)}
.ss-root.ss-touchmode .ss-tr{right:var(--sr);top:var(--st)}
.ss-root.ss-touchmode .ss-tc{top:var(--st)}
.ss-root.ss-touchmode .ss-big{font-size:clamp(15px,4.6vmin,24px)}
.ss-root.ss-touchmode .ss-small{font-size:clamp(9px,2.6vmin,12px)}
.ss-root.ss-touchmode .ss-tr>.ss-small:first-child{display:none}
.ss-root.ss-touchmode .ss-gift{width:clamp(6px,2vmin,10px);height:clamp(6px,2vmin,10px)}
.ss-root.ss-touchmode .ss-gifts{max-width:44vw;margin-top:3px}
.ss-root.ss-touchmode .ss-slots{gap:4px;margin-top:0}
.ss-root.ss-touchmode .ss-slot{width:clamp(46px,13vmin,72px);padding:3px 2px 5px}
.ss-root.ss-touchmode .ss-slot .ss-nm{font-size:clamp(7px,2vmin,9px)}
.ss-root.ss-touchmode .ss-combo{left:calc(var(--sl) + 44px);top:calc(var(--st) + clamp(48px,14vmin,66px))}
.ss-root.ss-touchmode .ss-toast,.ss-root.ss-touchmode .ss-danger{top:calc(var(--st) + 16vmin);font-size:12px}
.ss-root.ss-touchmode .ss-turbo{left:50%;transform:translateX(-50%);bottom:var(--sb);font-size:10px;text-align:center}
.ss-root.ss-touchmode .ss-turbo .ss-bar{width:clamp(90px,24vmin,160px);margin:3px auto 0}
.ss-root.ss-touchmode .ss-boss{bottom:calc(var(--sb) + 30px)}
.ss-root.ss-touchmode .ss-banner h1{font-size:clamp(26px,8vmin,54px)}
.ss-root.ss-touchmode .ss-banner p{font-size:clamp(12px,3.4vmin,18px)}
.ss-tzone{position:absolute;top:22%;bottom:0;left:0;width:42%}
.ss-stick{position:absolute;width:var(--S);height:var(--S);margin:calc(var(--S) / -2) 0 0 calc(var(--S) / -2);border-radius:50%;border:3px solid rgba(255,255,255,.3);background:rgba(10,20,45,.3);pointer-events:none;box-sizing:border-box}
.ss-stick i{position:absolute;left:50%;top:50%;width:43%;height:43%;margin:-21.5% 0 0 -21.5%;border-radius:50%;background:rgba(255,213,79,.7);box-shadow:0 0 12px rgba(255,213,79,.5)}
.ss-stick.ss-idle{opacity:.35}
.ss-move{left:calc(var(--sl) + var(--S) / 2 + var(--g));top:calc(100% - var(--sb) - var(--S) / 2 - var(--g))}
.ss-aim{left:auto;top:auto;right:calc(var(--sr) + var(--g));bottom:calc(var(--sb) + var(--g));margin:0;pointer-events:auto}
.ss-aim i{background:rgba(128,216,255,.75);box-shadow:0 0 12px rgba(128,216,255,.5)}
.ss-tb{position:absolute;border-radius:50%;border:3px solid rgba(255,255,255,.4);background:rgba(10,20,45,.45);color:#fff;font:800 clamp(9px,2.6vmin,12px) ui-monospace,Menlo,monospace;
  display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.1;letter-spacing:.04em;box-sizing:border-box;opacity:.85}
.ss-tb.ss-down{background:rgba(255,213,79,.55);border-color:#ffd54f;opacity:1}
.ss-tb-throw{width:var(--B);height:var(--B);right:calc(var(--sr) + var(--g) + (var(--S) - var(--B)) / 2);bottom:calc(var(--sb) + var(--g) * 2 + var(--S));border-color:#f2c230}
.ss-tb-turbo{width:var(--B);height:var(--B);right:calc(var(--sr) + var(--g) * 2 + var(--S));bottom:calc(var(--sb) + var(--g))}
.ss-tb-chute{width:var(--b);height:var(--b);right:calc(var(--sr) + var(--g) * 2 + var(--S) + (var(--B) - var(--b)) / 2);bottom:calc(var(--sb) + var(--g) * 2 + var(--B))}
.ss-tb-fire{width:var(--B);height:var(--B);right:calc(var(--sr) + var(--g) + (var(--S) - var(--B)) / 2);bottom:calc(var(--sb) + var(--g) * 2 + var(--S));border-color:#80d8ff;display:none}
.ss-tb-swap{width:var(--b);height:var(--b);right:calc(var(--sr) + var(--g) * 2 + var(--S) + (var(--B) - var(--b)) / 2);bottom:calc(var(--sb) + var(--g) * 3 + var(--B) + var(--b));border-color:#f2c230;font-size:clamp(8px,2.3vmin,11px);display:none}
.ss-touch.ss-s1 .ss-tb-throw{display:none}
.ss-touch.ss-s1 .ss-tb-fire{display:flex}
.ss-touch.ss-s2 .ss-tb-swap{display:flex}
.ss-touch.ss-gift-stick .ss-aim{border-color:rgba(255,213,79,.6)}
.ss-touch.ss-gift-stick .ss-aim i{background:rgba(255,213,79,.8);box-shadow:0 0 12px rgba(255,213,79,.55)}
.ss-aim b{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:clamp(16px,5vmin,26px);pointer-events:none;opacity:.9;z-index:1}
.ss-aim.ss-armed{box-shadow:0 0 0 3px rgba(255,213,79,.55),0 0 22px rgba(255,213,79,.5)}
.ss-tb-pause{width:34px;height:34px;border-radius:9px;font-size:13px;left:var(--sl);top:calc(var(--st) + clamp(44px,13vmin,62px))}
.ss-rotate{position:absolute;inset:0;display:none;align-items:center;justify-content:center;text-align:center;background:rgba(5,9,20,.92);font-weight:800;font-size:18px;z-index:5;padding:20px}
@media (orientation:portrait){.ss-root.ss-touchmode .ss-rotate{display:flex}}
`;

class TouchControls {
    constructor(game) {
        this.game = game;
        this.state = { move: [0, 0], aim: [0, 0], aimMag: 0, buttons: {} };
        this.active = false;
        const el = document.createElement('div');
        el.className = 'ss-touch';
        el.innerHTML = `
<div class="ss-tzone"></div>
<div class="ss-stick ss-move ss-idle"><i></i></div>
<div class="ss-stick ss-aim ss-idle"><i></i><b>❄</b></div>
<div class="ss-tb ss-tb-throw" data-b="throw">🎁<br>GIFT</div>
<div class="ss-tb ss-tb-fire" data-b="fire">❄<br>FIRE</div>
<div class="ss-tb ss-tb-swap" data-b="swap">⇄<br>🎁 AIM</div>
<div class="ss-tb ss-tb-turbo" data-b="turbo">🐕<br>ZOOM</div>
<div class="ss-tb ss-tb-chute" data-b="chute">☂<br>CHUTE</div>
<div class="ss-tb ss-tb-pause" data-b="pause">❚❚</div>
<div class="ss-rotate">↻<br><br>Turn your phone sideways to play</div>`;
        const style = document.createElement('style');
        style.textContent = TOUCH_CSS;
        game.style.after(style);
        this.styleEl = style;
        game.root.appendChild(el);
        this.el = el;
        this.moveStick = el.querySelector('.ss-move');
        this.aimStick = el.querySelector('.ss-aim');
        this.aimIcon = this.aimStick.querySelector('b');
        this.swapBtn = el.querySelector('.ss-tb-swap');
        // Option 1: snowballs fly the way the sled is going (FIRE button), the right stick only
        // throws presents, on release. Option 2: the original layout, plus a button that flips the
        // right stick between the snowball cannon and presents.
        let saved = null;
        try { saved = localStorage.getItem(TOUCH_KEY); } catch (err) { saved = null; }
        this.stickMode = 'gun';
        this.setScheme(saved === '2' ? 2 : 1, false);
        this.pointers = new Map();
        this.on = [];
        const add = (t, type, fn) => { t.addEventListener(type, fn, { passive: false }); this.on.push([t, type, fn]); };
        add(game.root, 'pointerdown', (e) => this.down(e));
        add(window, 'pointermove', (e) => this.move(e));
        add(window, 'pointerup', (e) => this.up(e));
        add(window, 'pointercancel', (e) => this.up(e));
        // stop the browser turning touches into scrolling, zooming or long-press menus
        add(game.root, 'touchstart', (e) => { if (!e.target.closest('button')) e.preventDefault(); });
        add(game.root, 'touchmove', (e) => e.preventDefault());
        // weapon slots in the HUD can be tapped directly
        add(game.ui.slots, 'pointerdown', (e) => {
            const slot = e.target.closest('.ss-slot');
            if (!slot || !this.active) return;
            const i = Array.from(game.ui.slots.children).indexOf(slot);
            if (i >= 0 && game.slots) game.selectSlot(i);
        });
        const touchy = (navigator.maxTouchPoints || 0) > 0 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        if (touchy) { this.setActive(true); game.input.lastDevice = 'touch'; }
    }

    setScheme(n, save = true) {
        this.scheme = n === 2 ? 2 : 1;
        if (save) try { localStorage.setItem(TOUCH_KEY, String(this.scheme)); } catch (err) { /* private mode */ }
        this.el.classList.toggle('ss-s1', this.scheme === 1);
        this.el.classList.toggle('ss-s2', this.scheme === 2);
        this.syncStick();
    }

    // true when the right stick is throwing presents rather than aiming the cannon
    giftStick() { return this.scheme === 1 || this.stickMode === 'gift'; }

    syncStick() {
        const gift = this.giftStick();
        this.el.classList.toggle('ss-gift-stick', gift);
        this.aimIcon.textContent = gift ? '🎁' : '❄';
        // shows what a tap switches the right stick to
        this.swapBtn.innerHTML = gift ? '⇄<br>❄ AIM' : '⇄<br>🎁 AIM';
    }

    setActive(on) {
        if (on === this.active) return;
        this.active = on;
        this.game.root.classList.toggle('ss-touchmode', on);
        if (!on) this.reset();
    }

    reset() {
        this.pointers.clear();
        this.state.move = [0, 0];
        this.state.aim = [0, 0];
        this.state.aimMag = 0;
        this.state.buttons = {};
        this.moveStick.classList.add('ss-idle');
        this.aimStick.classList.add('ss-idle');
        this.moveStick.firstElementChild.style.transform = '';
        this.aimStick.firstElementChild.style.transform = '';
        this.el.querySelectorAll('.ss-down').forEach((b) => b.classList.remove('ss-down'));
    }

    down(e) {
        if (e.pointerType !== 'touch') return;
        const game = this.game;
        game.input.touchAt = performance.now();
        this.setActive(true);
        game.input.lastDevice = 'touch';
        game.sfx.resume();
        // menus use ordinary taps on their buttons
        if (game.menu || e.target.closest('button') || e.target.closest('.ss-slot')) return;
        e.preventDefault();
        const btn = e.target.closest('.ss-tb');
        if (btn) {
            const b = btn.dataset.b;
            if (b === 'swap') {
                this.stickMode = this.stickMode === 'gift' ? 'gun' : 'gift';
                this.syncStick();
                game.sfx.select();
                if (game.ui && game.ui.toast) {
                    game.ui.toast.textContent = this.stickMode === 'gift' ? '🎁 Right stick: presents (let go to throw)' : '❄ Right stick: snowball cannon';
                    game.ui.toast.style.opacity = '1';
                    clearTimeout(game.toastT);
                    game.toastT = setTimeout(() => { if (game.ui) game.ui.toast.style.opacity = '0'; }, 1600);
                }
            }
            this.state.buttons[b] = true;
            this.state.buttons[b + 'Hit'] = true;
            btn.classList.add('ss-down');
            this.pointers.set(e.pointerId, { kind: 'button', b, btn });
            return;
        }
        if (e.target.closest('.ss-aim')) {
            const r = this.aimStick.getBoundingClientRect();
            this.pointers.set(e.pointerId, { kind: 'aim', cx: r.left + r.width / 2, cy: r.top + r.height / 2, R: r.width * 0.43 });
            this.aimStick.classList.remove('ss-idle');
            this.move(e);
            return;
        }
        if (e.target.closest('.ss-tzone')) {
            // the fly stick appears wherever the thumb lands
            this.pointers.set(e.pointerId, { kind: 'move', cx: e.clientX, cy: e.clientY, R: this.moveStick.getBoundingClientRect().width * 0.43 });
            this.moveStick.style.left = e.clientX + 'px';
            this.moveStick.style.top = e.clientY + 'px';
            this.moveStick.classList.remove('ss-idle');
        }
    }

    move(e) {
        const p = this.pointers.get(e.pointerId);
        if (!p || p.kind === 'button') return;
        e.preventDefault();
        const R = p.R || 52;
        let dx = e.clientX - p.cx;
        let dy = e.clientY - p.cy;
        const d = Math.hypot(dx, dy);
        if (d > R) { dx *= R / d; dy *= R / d; }
        const knob = (p.kind === 'aim' ? this.aimStick : this.moveStick).firstElementChild;
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        if (p.kind === 'move') this.state.move = [dx / R, dy / R];
        else {
            this.state.aim = [dx / R, dy / R];
            this.state.aimMag = Math.min(d / R, 1);
            this.aimStick.classList.toggle('ss-armed', this.giftStick() && this.state.aimMag > 0.3);
        }
    }

    up(e) {
        const p = this.pointers.get(e.pointerId);
        if (!p) return;
        this.pointers.delete(e.pointerId);
        if (p.kind === 'button') {
            this.state.buttons[p.b] = false;
            p.btn.classList.remove('ss-down');
        } else if (p.kind === 'move') {
            this.state.move = [0, 0];
            this.moveStick.classList.add('ss-idle');
            this.moveStick.style.left = '';
            this.moveStick.style.top = '';
            this.moveStick.firstElementChild.style.transform = '';
        } else {
            // the aim stays where it was pointed; only the firing stops. In present mode letting go
            // throws the present along the arc that was showing (slide back to the middle to cancel).
            if (this.giftStick() && this.state.aimMag > 0.3) this.state.buttons.throwHit = true;
            this.aimStick.classList.remove('ss-armed');
            this.state.aimMag = 0;
            this.aimStick.classList.add('ss-idle');
            this.aimStick.firstElementChild.style.transform = '';
        }
    }

    // Write this frame's touch state into the virtual pad (standard mapping indices).
    apply(inp) {
        if (inp.lastDevice !== 'touch') { if (this.active) this.setActive(false); return; }
        if (!this.active) return;
        const menu = !!this.game.menu;
        if (menu !== this.menuOpen) { this.menuOpen = menu; this.game.root.classList.toggle('ss-menuopen', menu); if (menu) this.reset(); }
        const s = this.state;
        const b = s.buttons;
        inp.padAxes = [s.move[0], s.move[1], s.aimMag > 0.25 ? s.aim[0] : 0, s.aimMag > 0.25 ? s.aim[1] : 0];
        const btn = inp.padButtons.slice();
        const gift = this.giftStick();
        inp.touchAim = gift ? 'gift' : 'gun';
        inp.touchScheme = this.scheme;
        btn[0] = btn[0] || !!(b.throwHit || (this.scheme === 2 && b.throw));
        btn[1] = btn[1] || !!(b.chute || b.chuteHit);
        btn[6] = btn[6] || !!b.turbo;
        btn[7] = btn[7] || (this.scheme === 1 ? !!b.fire : !gift && s.aimMag > 0.7);
        btn[9] = btn[9] || !!(b.pause || b.pauseHit);
        inp.padButtons = btn;
        for (const k of Object.keys(b)) if (k.endsWith('Hit')) delete b[k];
    }

    dispose() {
        for (const [t, type, fn] of this.on) t.removeEventListener(type, fn, { passive: false });
        this.el.remove();
        this.styleEl.remove();
    }
}

// ---------------------------------------------------------------------------------------------
// Tiny synthesized sound effects (no audio files).

class Sfx {
    constructor() {
        this.muted = localStorage.getItem(MUTE_KEY) === '1';
        this.loops = {};
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.ctx = ctx;
            this.master = ctx.createGain();
            this.master.gain.value = this.muted ? 0 : 0.34;
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -14;
            comp.knee.value = 8;
            comp.ratio.value = 4;
            comp.attack.value = 0.003;
            comp.release.value = 0.15;
            this.master.connect(comp).connect(ctx.destination);
            // effects bus: punchy dry signal plus a short bright room
            this.fx = ctx.createGain();
            this.fx.connect(this.master);
            this.room = ctx.createConvolver();
            const len = Math.floor(ctx.sampleRate * 0.9);
            const ir = ctx.createBuffer(2, len, ctx.sampleRate);
            for (let ch = 0; ch < 2; ch++) {
                const d = ir.getChannelData(ch);
                for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
            }
            this.room.buffer = ir;
            const roomGain = ctx.createGain();
            roomGain.gain.value = 0.35;
            this.room.connect(roomGain).connect(this.master);
            this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
            const nd = this.noiseBuf.getChannelData(0);
            for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
            this.crush = ctx.createWaveShaper();
            const curve = new Float32Array(1024);
            for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 4); }
            this.crush.curve = curve;
            this.crush.connect(this.fx);
        } catch (e) {
            this.ctx = null;
        }
    }

    resume() {
        if (this.sleeping) return;
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }

    // Paused or hidden: stop the music clock and suspend the audio device entirely, so nothing
    // is scheduled or mixed while nobody is listening.
    sleep() {
        if (!this.ctx || this.sleeping) return;
        this.sleeping = true;
        if (this.music && this.music.song) this.parked = { index: this.music.songIndex, boss: this.music.song.boss };
        if (this.music) this.music.stop();
        this.ctx.suspend().catch(() => {});
    }

    wake() {
        if (!this.ctx || !this.sleeping) return;
        this.sleeping = false;
        this.ctx.resume().catch(() => {});
        if (this.parked && this.music) this.music.play(this.parked.index, this.parked.boss);
        this.parked = null;
    }

    toggle() {
        this.muted = !this.muted;
        localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
        if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.34, this.ctx.currentTime, 0.02);
        this.applyMusic();
    }

    // Music has its own switch (N) on top of the overall mute (M).
    initMusic() {
        if (!this.ctx || this.music) return;
        this.musicOn = localStorage.getItem(MUSIC_KEY) !== '0';
        this.music = new Music(this.ctx, this.master);
        this.applyMusic();
    }

    toggleMusic() {
        this.musicOn = !this.musicOn;
        localStorage.setItem(MUSIC_KEY, this.musicOn ? '1' : '0');
        this.applyMusic();
    }

    applyMusic() {
        if (this.music) this.music.out.gain.value = this.muted || !this.musicOn ? 0 : 0.5;
    }

    playSong(index, boss = false) {
        this.initMusic();
        if (this.sleeping) { this.parked = { index, boss }; return; }
        if (this.music) this.music.play(index, boss);
    }

    stopSong() {
        if (this.music) this.music.stop();
        this.stopLoops();
    }

    get on() { return !!this.ctx && !this.muted; }

    // One synth voice: oscillator with pitch sweep, amp envelope, optional filter sweep.
    v({ type = 'square', f = 440, to = null, dur = 0.15, vol = 0.3, attack = 0.002, when = 0, lp = null, lpTo = null, q = 1, dest = null, room = 0, detune = 0 }) {
        if (!this.on) return null;
        const t = this.ctx.currentTime + when;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type;
        o.detune.value = detune;
        o.frequency.setValueAtTime(f, t);
        if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        let node = o;
        if (lp) {
            const fl = this.ctx.createBiquadFilter();
            fl.type = 'lowpass';
            fl.Q.value = q;
            fl.frequency.setValueAtTime(lp, t);
            if (lpTo) fl.frequency.exponentialRampToValueAtTime(lpTo, t + dur);
            node = node.connect(fl);
        }
        node.connect(g);
        g.connect(dest || this.fx);
        if (room) {
            const r = this.ctx.createGain();
            r.gain.value = room;
            g.connect(r).connect(this.room);
        }
        o.start(t);
        o.stop(t + dur + 0.05);
        return o;
    }

    // Filtered noise burst.
    n({ dur = 0.2, vol = 0.3, type = 'lowpass', f = 2000, fTo = null, q = 0.8, attack = 0.002, when = 0, dest = null, room = 0 }) {
        if (!this.on) return;
        const t = this.ctx.currentTime + when;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const fl = this.ctx.createBiquadFilter();
        fl.type = type;
        fl.Q.value = q;
        fl.frequency.setValueAtTime(f, t);
        if (fTo) fl.frequency.exponentialRampToValueAtTime(fTo, t + dur);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(fl).connect(g).connect(dest || this.fx);
        if (room) {
            const r = this.ctx.createGain();
            r.gain.value = room;
            g.connect(r).connect(this.room);
        }
        src.start(t, Math.random());
        src.stop(t + dur + 0.05);
    }

    // kept for older callers
    tone(freq, dur = 0.12, type = 'square', vol = 0.5, slideTo = null, when = 0) { this.v({ type, f: freq, to: slideTo, dur, vol: vol * 0.6, when }); }
    noise(dur = 0.3, vol = 0.5, freq = 800) { this.n({ dur, vol: vol * 0.6, f: freq }); }

    // ----- continuous sounds: rocket turbo, UFO warble, beams ------------------------------------
    loop(name, build) {
        if (!this.ctx) return null;
        if (!this.loops[name]) {
            const g = this.ctx.createGain();
            g.gain.value = 0;
            g.connect(this.fx);
            const stoppers = build(g);
            this.loops[name] = { g, stoppers, level: 0 };
        }
        return this.loops[name];
    }

    level(name, build, target, tc = 0.06) {
        if (!this.ctx) return;
        if (target <= 0 && !this.loops[name]) return;
        const l = this.loop(name, build);
        if (Math.abs(l.level - target) < 0.005) return;
        l.level = target;
        l.g.gain.setTargetAtTime(target, this.ctx.currentTime, tc);
    }

    stopLoops() {
        for (const l of Object.values(this.loops)) l.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
        for (const l of Object.values(this.loops)) l.level = 0;
    }

    noiseSrc(dest, type, f, q) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        src.loop = true;
        const fl = this.ctx.createBiquadFilter();
        fl.type = type;
        fl.frequency.value = f;
        fl.Q.value = q;
        src.connect(fl).connect(dest);
        src.start();
        return { src, fl };
    }

    setRocket(on) {
        this.level('rocket', (g) => {
            // roaring exhaust: two noise bands plus a growling sub, with a little flutter
            const a = this.noiseSrc(g, 'lowpass', 900, 0.7);
            const b = this.noiseSrc(g, 'bandpass', 2600, 1.2);
            const sub = this.ctx.createOscillator();
            sub.type = 'sawtooth';
            sub.frequency.value = 46;
            const sg = this.ctx.createGain();
            sg.gain.value = 0.35;
            const sl = this.ctx.createBiquadFilter();
            sl.type = 'lowpass';
            sl.frequency.value = 220;
            sub.connect(sl).connect(sg).connect(g);
            sub.start();
            const lfo = this.ctx.createOscillator();
            lfo.frequency.value = 17;
            const lg = this.ctx.createGain();
            lg.gain.value = 250;
            lfo.connect(lg).connect(a.fl.frequency);
            lfo.start();
            return [a.src, b.src, sub, lfo];
        }, on ? 0.55 : 0, on ? 0.04 : 0.12);
    }

    setUfo(level, pitch = 1) {
        const l = this.loop('ufo', (g) => {
            // classic flying-saucer warble: a sine with fast vibrato, ring-modulated shimmer
            const o = this.ctx.createOscillator();
            o.type = 'sine';
            o.frequency.value = 340;
            const vib = this.ctx.createOscillator();
            vib.frequency.value = 7;
            const vg = this.ctx.createGain();
            vg.gain.value = 60;
            vib.connect(vg).connect(o.frequency);
            const o2 = this.ctx.createOscillator();
            o2.type = 'triangle';
            o2.frequency.value = 170;
            const g2 = this.ctx.createGain();
            g2.gain.value = 0.5;
            o2.connect(g2).connect(g);
            o.connect(g);
            o.start(); vib.start(); o2.start();
            this.ufoOsc = [o, o2];
            return [o, vib, o2];
        });
        if (!l) return;
        if (this.ufoOsc) {
            const t = this.ctx.currentTime;
            this.ufoOsc[0].frequency.setTargetAtTime(340 * pitch, t, 0.1);
            this.ufoOsc[1].frequency.setTargetAtTime(170 * pitch, t, 0.1);
        }
        this.level('ufo', null, level, 0.15);
    }

    setBeam(level) {
        this.level('beam', (g) => {
            // humming tractor beam: detuned saws through a slowly sweeping band filter
            const fl = this.ctx.createBiquadFilter();
            fl.type = 'bandpass';
            fl.frequency.value = 700;
            fl.Q.value = 4;
            fl.connect(g);
            const os = [110, 110.7, 220.4].map((f) => {
                const o = this.ctx.createOscillator();
                o.type = 'sawtooth';
                o.frequency.value = f;
                o.connect(fl);
                o.start();
                return o;
            });
            const lfo = this.ctx.createOscillator();
            lfo.frequency.value = 3;
            const lg = this.ctx.createGain();
            lg.gain.value = 400;
            lfo.connect(lg).connect(fl.frequency);
            lfo.start();
            return [...os, lfo];
        }, level, 0.05);
    }

    setSteal(level) {
        this.level('steal', (g) => {
            const o = this.ctx.createOscillator();
            o.type = 'square';
            o.frequency.value = 90;
            const am = this.ctx.createOscillator();
            am.frequency.value = 23;
            const ag = this.ctx.createGain();
            ag.gain.value = 0.5;
            const mix = this.ctx.createGain();
            mix.gain.value = 0.5;
            am.connect(ag).connect(mix.gain);
            const fl = this.ctx.createBiquadFilter();
            fl.type = 'lowpass';
            fl.frequency.value = 1400;
            o.connect(fl).connect(mix).connect(g);
            o.start(); am.start();
            return [o, am];
        }, level, 0.05);
    }

    beamHum() { /* the beam loop is driven from the frame update */ }

    // ----- one-shots ------------------------------------------------------------------------------
    throw() {
        this.n({ dur: 0.22, vol: 0.35, type: 'bandpass', f: 600, fTo: 3500, q: 1.5 });
        this.v({ type: 'triangle', f: 260, to: 620, dur: 0.16, vol: 0.25 });
    }

    shoot() {
        // tight, punchy blaster: pitch-dropping square, a sine thump and a transient click
        const d = 1 + (Math.random() - 0.5) * 0.08;
        this.v({ type: 'square', f: 1250 * d, to: 210, dur: 0.09, vol: 0.13, lp: 5000, lpTo: 900 });
        this.v({ type: 'sine', f: 190 * d, to: 70, dur: 0.08, vol: 0.32 });
        this.n({ dur: 0.03, vol: 0.18, type: 'highpass', f: 4000 });
    }

    hit() {
        this.v({ type: 'square', f: 1800, to: 900, dur: 0.06, vol: 0.12, lp: 6000 });
        this.n({ dur: 0.05, vol: 0.2, type: 'bandpass', f: 3000, q: 2 });
    }

    boom() {
        // layered explosion: sub drop, distorted crackle with a closing filter, airy tail
        this.v({ type: 'sine', f: 120, to: 32, dur: 0.55, vol: 0.9 });
        this.v({ type: 'sawtooth', f: 70, to: 30, dur: 0.35, vol: 0.4, lp: 600, lpTo: 80, dest: this.crush });
        this.n({ dur: 0.7, vol: 0.75, f: 5000, fTo: 160, dest: this.crush, room: 0.6 });
        this.n({ dur: 1.1, vol: 0.18, type: 'highpass', f: 2500, when: 0.05, attack: 0.05, room: 0.4 });
    }

    deliver() {
        [988, 1319, 1568, 1976].forEach((f, i) => this.v({ type: 'triangle', f, dur: 0.35, vol: 0.22, when: i * 0.06, room: 0.5 }));
        this.v({ type: 'sine', f: 3951, dur: 0.6, vol: 0.06, when: 0.24, room: 0.6 });
        this.n({ dur: 0.5, vol: 0.12, type: 'highpass', f: 6000, attack: 0.08, room: 0.5 });
    }

    miss() {
        this.n({ dur: 0.3, vol: 0.45, f: 1200, fTo: 120 });
        this.v({ type: 'sine', f: 150, to: 60, dur: 0.2, vol: 0.4 });
    }

    chute() {
        this.n({ dur: 0.25, vol: 0.3, type: 'bandpass', f: 1500, fTo: 400, q: 2 });
        this.v({ type: 'triangle', f: 300, to: 760, dur: 0.18, vol: 0.2 });
    }

    steal() {
        this.v({ type: 'sawtooth', f: 900, to: 90, dur: 0.6, vol: 0.2, lp: 3000, lpTo: 300, q: 6 });
        this.v({ type: 'square', f: 450, to: 60, dur: 0.6, vol: 0.12, detune: 15 });
    }

    ufoArrive() {
        this.v({ type: 'sine', f: 200, to: 900, dur: 0.5, vol: 0.18, room: 0.4 });
        this.v({ type: 'sine', f: 900, to: 300, dur: 0.4, vol: 0.14, when: 0.45, room: 0.4 });
    }

    cookie() {
        [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.v({ type: 'square', f, dur: 0.16, vol: 0.1, when: i * 0.05, lp: 4000, room: 0.4 }));
        this.v({ type: 'sine', f: 2093, dur: 0.5, vol: 0.12, when: 0.3, room: 0.6 });
    }

    select() { this.v({ type: 'square', f: 1320, dur: 0.05, vol: 0.1, lp: 4000 }); }

    bark() {
        for (const w of [0, 0.17]) {
            this.v({ type: 'sawtooth', f: 520, to: 260, dur: 0.11, vol: 0.28, when: w, lp: 1800, lpTo: 600, q: 5 });
            this.n({ dur: 0.08, vol: 0.2, type: 'bandpass', f: 900, q: 2, when: w });
        }
    }

    catch() {
        [784, 1175, 1568].forEach((f, i) => this.v({ type: 'triangle', f, dur: 0.18, vol: 0.22, when: i * 0.05, room: 0.4 }));
        this.v({ type: 'sine', f: 300, to: 1200, dur: 0.2, vol: 0.12 });
    }

    hurt() {
        this.n({ dur: 0.35, vol: 0.55, f: 3000, fTo: 200, dest: this.crush });
        this.v({ type: 'square', f: 320, to: 70, dur: 0.35, vol: 0.2 });
    }

    turbo() {
        // ignition: a hard thump and a rising whoosh before the roar takes over
        this.v({ type: 'sine', f: 90, to: 40, dur: 0.25, vol: 0.6 });
        this.n({ dur: 0.45, vol: 0.45, type: 'bandpass', f: 400, fTo: 3000, q: 1, dest: this.crush });
    }

    enemyShot() {
        this.v({ type: 'sawtooth', f: 900, to: 220, dur: 0.22, vol: 0.14, lp: 3000, q: 4 });
        this.v({ type: 'square', f: 450, to: 110, dur: 0.2, vol: 0.08, detune: 20 });
    }

    charge() {
        this.v({ type: 'sawtooth', f: 160, to: 1100, dur: 0.65, vol: 0.09, lp: 2500, q: 6 });
    }

    warn() {
        this.v({ type: 'square', f: 1400, dur: 0.07, vol: 0.09, lp: 5000 });
        this.v({ type: 'square', f: 1050, dur: 0.07, vol: 0.09, lp: 5000, when: 0.09 });
    }

    streetBonus() {
        [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => this.v({ type: 'square', f, dur: 0.25, vol: 0.1, when: i * 0.07, lp: 5000, room: 0.5 }));
        this.v({ type: 'sine', f: 2093, dur: 1.2, vol: 0.12, when: 0.5, room: 0.8 });
        this.n({ dur: 1.4, vol: 0.15, type: 'highpass', f: 5000, attack: 0.3, when: 0.3, room: 0.6 });
    }

    sputter() {
        for (let i = 0; i < 4; i++) this.n({ dur: 0.06, vol: 0.25, f: 1200, when: i * 0.09 + Math.random() * 0.03 });
    }

    alarm() {
        [0, 0.3, 0.6].forEach((w) => {
            this.v({ type: 'sawtooth', f: 440, to: 880, dur: 0.25, vol: 0.18, when: w, lp: 3000 });
        });
    }
}

// ---------------------------------------------------------------------------------------------
// High scores (this browser)

const GLOBAL_URL = 'SantaScores';
const PENDING_KEY = 'pondSantaSled.pendingGlobal.v1';

function loadPending() {
    try {
        const p = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null');
        return p && p.score > 0 ? p : null;
    } catch (e) {
        return null;
    }
}

// fetch that gives up after a few seconds, so a dead connection never hangs the menu
function timedFetch(url, opts = {}, ms = 8000) {
    const ctl = window.AbortController ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), ms) : 0;
    return fetch(url, ctl ? { ...opts, signal: ctl.signal } : opts).finally(() => clearTimeout(t));
}

function loadScores() {
    try {
        const s = JSON.parse(localStorage.getItem(SCORE_KEY) || '[]');
        return Array.isArray(s) ? s : [];
    } catch (e) {
        return [];
    }
}

function saveScore(entry) {
    const scores = loadScores();
    scores.push(entry);
    scores.sort((a, b) => b.score - a.score);
    const top = scores.slice(0, 10);
    try {
        localStorage.setItem(SCORE_KEY, JSON.stringify(top));
    } catch (e) {
        // storage full or blocked: the score just isn't kept
    }
    return top;
}

function qualifies(score) {
    if (score <= 0) return false;
    const s = loadScores();
    return s.length < 10 || score > s[s.length - 1].score;
}

// ---------------------------------------------------------------------------------------------
// Styles for the HUD and menus

const CSS = `
.ss-root{position:fixed;inset:0;z-index:${Z_TOP};background:#050914;opacity:0;transition:opacity .8s ease;cursor:crosshair;
  font-family:ui-monospace,"Cascadia Mono",Consolas,Menlo,monospace;color:#fff;user-select:none;-webkit-user-select:none;overflow:hidden}
.ss-root.ss-show{opacity:1}
.ss-root canvas{display:block;width:100%;height:100%}
.ss-hud{position:absolute;inset:0;pointer-events:none;text-shadow:0 2px 0 #000,0 0 8px rgba(0,0,0,.6)}
.ss-tl,.ss-tr,.ss-tc{position:absolute;top:14px;font-weight:800;letter-spacing:.06em}
.ss-tl{left:18px}.ss-tr{right:18px;text-align:right}.ss-tc{left:50%;transform:translateX(-50%);text-align:center}
.ss-big{font-size:26px}.ss-small{font-size:13px;opacity:.85}
.ss-gifts{display:flex;gap:3px;justify-content:center;margin-top:6px;flex-wrap:wrap;max-width:60vw}
.ss-gift{width:12px;height:12px;background:#d62839;box-shadow:inset 0 0 0 2px #f2c230}
.ss-gift.ss-alt{background:#1f9d55;box-shadow:inset 0 0 0 2px #d62839}
.ss-bar{width:180px;height:8px;background:rgba(255,255,255,.15);margin:6px 0 0 auto}
.ss-bar>i{display:block;height:100%;background:linear-gradient(90deg,#ffd54f,#ff7043)}
.ss-banner{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;font-weight:900;opacity:0;transition:opacity .4s}
.ss-banner.ss-on{opacity:1}
.ss-banner h1{font-size:54px;margin:0;letter-spacing:.08em;color:#ffd54f;text-shadow:0 4px 0 #8e0b20,0 0 24px rgba(255,213,79,.5)}
.ss-banner p{font-size:18px;margin:10px 0 0}
.ss-hint{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);font-size:13px;opacity:.85;text-align:center;transition:opacity 1s;line-height:1.6}
.ss-hint b{color:#ffd54f}
.ss-root.ss-locked,.ss-root.ss-locked *{cursor:none!important}
.ss-cross{position:absolute;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;pointer-events:none;display:none}
.ss-locked .ss-cross{display:block}
.ss-cross:before,.ss-cross:after{content:"";position:absolute;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.6)}
.ss-cross:before{left:12px;top:0;width:2px;height:26px}.ss-cross:after{top:12px;left:0;height:2px;width:26px}
.ss-cross i{position:absolute;left:9px;top:9px;width:8px;height:8px;border:2px solid #ffd54f;box-sizing:border-box}
.ss-legend{position:absolute;right:16px;bottom:16px;font-size:12px;line-height:1.75;background:rgba(5,10,25,.72);border:2px solid #33497f;padding:8px 12px;min-width:190px;transition:opacity .3s}
.ss-legend b{color:#ffd54f;display:inline-block;min-width:118px;margin-right:8px}
.ss-legend h4{margin:0 0 4px;font-size:12px;letter-spacing:.12em;color:#9fb4e8}
.ss-legend.ss-min{min-width:0;padding:4px 10px;opacity:.7}
.ss-toast{position:absolute;left:50%;top:96px;transform:translateX(-50%);font-size:14px;background:rgba(5,10,25,.8);border:2px solid #33497f;padding:6px 14px;opacity:0;transition:opacity .4s}
.ss-slots{display:flex;gap:6px;justify-content:flex-end;margin-top:4px}
.ss-slot{position:relative;width:92px;padding:5px 6px 7px;background:rgba(5,10,25,.72);border:2px solid #33497f;text-align:center;opacity:.6;transition:transform .15s,opacity .15s}
.ss-slot.ss-on{opacity:1;border-color:var(--wc);box-shadow:0 0 12px var(--wc);transform:translateY(2px) scale(1.06)}
.ss-slots.ss-flash .ss-slot.ss-on{background:rgba(255,255,255,.25)}
.ss-slot b{position:absolute;left:4px;top:2px;font-size:10px;color:#9fb4e8}
.ss-slot em{position:absolute;right:4px;top:2px;font-size:10px;font-style:normal;color:#fff}
.ss-ic{display:block;font-size:22px;line-height:28px;text-shadow:0 0 8px var(--wc)}
.ss-nm{display:block;font-size:9px;letter-spacing:.04em;color:var(--wc);white-space:nowrap;overflow:hidden}
.ss-am{display:block;height:4px;margin-top:3px;background:rgba(255,255,255,.15)}.ss-am>i{display:block;height:100%;background:var(--wc)}
.ss-cookie-tag{position:absolute;transform:translate(-50%,-100%);font-size:11px;font-weight:800;white-space:nowrap;padding:2px 6px;background:rgba(5,10,25,.75);border:2px solid #fff;pointer-events:none}
.ss-cookie-tag span{margin-right:4px}
.ss-hurt{position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 160px 40px rgba(255,0,0,.85)}
.ss-hurt.ss-on{animation:ssHurt .7s ease-out}
@keyframes ssHurt{0%{opacity:1}100%{opacity:0}}
.ss-danger{position:absolute;left:50%;top:118px;transform:translateX(-50%);font-weight:900;font-size:18px;color:#ff5252;letter-spacing:.1em;opacity:0;text-shadow:0 0 10px #f00,0 2px 0 #000;transition:opacity .1s}
.ss-pop{position:absolute;font-weight:900;font-size:18px;transform:translate(-50%,-50%);white-space:nowrap;pointer-events:none}
.ss-combo{position:absolute;left:18px;top:78px;font-weight:900;color:#ffd54f;font-size:18px}
.ss-menu{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,6,16,.62);pointer-events:auto;cursor:default}
.ss-panel{min-width:360px;max-width:min(560px,92vw);padding:26px 30px;background:#0d1630;border:4px solid #f2c230;box-shadow:0 0 0 4px #8e0b20,0 20px 60px rgba(0,0,0,.6);text-align:center}
.ss-panel h2{margin:0 0 14px;font-size:30px;color:#ffd54f;letter-spacing:.08em;text-shadow:0 3px 0 #8e0b20}
.ss-panel .ss-body{font-size:15px;line-height:1.7;margin-bottom:16px}
.ss-panel button{display:block;width:100%;margin:8px 0 0;padding:10px 12px;font:inherit;font-weight:800;font-size:16px;color:#fff;background:#1b2a52;border:3px solid #33497f;cursor:pointer;letter-spacing:.05em}
.ss-panel button.ss-sel{background:#c8102e;border-color:#ffd54f}
.ss-titlemode .ss-hud>*:not(.ss-toast){display:none!important}
.ss-menu.ss-title{background:radial-gradient(ellipse at 50% 55%,rgba(3,6,16,0) 35%,rgba(3,6,16,.55) 100%);align-items:stretch}
.ss-title .ss-panel{background:none;border:0;box-shadow:none;max-width:none;width:100%;min-width:0;padding:3vh 4vw;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box}
.ss-title .ss-panel h2{display:none}
.ss-title .ss-items{width:min(340px,80vw);margin:auto auto 0}
.ss-title .ss-body{margin:0}
.ss-title .ss-panel button{background:rgba(13,22,48,.78)}
.ss-title .ss-panel button.ss-sel{background:#c8102e}
.ss-logo{animation:ss-drop 1.6s cubic-bezier(.2,.9,.25,1.15) both}
.ss-logo-a{font-size:clamp(18px,3.4vw,38px);font-weight:900;letter-spacing:.22em;color:#e8f1ff;text-shadow:0 3px 0 #1b2a52,0 0 18px rgba(128,216,255,.55)}
.ss-logo-b{font-size:clamp(34px,8.4vw,104px);font-weight:900;line-height:.95;letter-spacing:.06em;color:#ffd54f;
  text-shadow:0 5px 0 #8e0b20,0 9px 0 #4a0612,0 0 40px rgba(255,213,79,.55);animation:ss-glow 3s ease-in-out infinite}
.ss-logo-c{margin-top:10px;font-size:clamp(11px,1.5vw,15px);color:#cfe3ff;letter-spacing:.08em;opacity:0;animation:ss-fade 1s 1.4s forwards}
.ss-press{margin-top:10px;font-size:13px;letter-spacing:.2em;color:#fff;animation:ss-blink 1.4s steps(2) infinite}
@keyframes ss-drop{from{transform:translateY(-60px) scale(1.25);opacity:0;filter:blur(6px)}to{transform:none;opacity:1;filter:none}}
@keyframes ss-glow{50%{text-shadow:0 5px 0 #8e0b20,0 9px 0 #4a0612,0 0 70px rgba(255,213,79,.9)}}
@keyframes ss-fade{to{opacity:.9}}
@keyframes ss-blink{50%{opacity:.25}}
/* menus never clip: they scroll if they must, and centre safely */
.ss-menu{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));box-sizing:border-box}
.ss-menu>.ss-panel{margin:auto;box-sizing:border-box}
.ss-menu.ss-title>.ss-panel{margin:0;min-height:100%}
.ss-logo-a{font-size:min(3.4vw,5.5vh)}
.ss-logo-b{font-size:min(8.4vw,15vh)}
/* phones in landscape and other short screens: a compact, wide menu with buttons side by side */
@media (max-height:600px){
  .ss-panel{min-width:0;width:min(720px,100%);max-width:none;padding:10px 18px 12px;border-width:3px;box-shadow:0 0 0 3px #8e0b20,0 10px 30px rgba(0,0,0,.6)}
  .ss-panel h2{font-size:clamp(18px,6vh,28px);margin:0 0 6px}
  .ss-panel .ss-body{font-size:clamp(11px,3.2vh,14px);line-height:1.45;margin-bottom:8px}
  .ss-items{display:flex;flex-wrap:wrap;gap:8px}
  .ss-panel button{flex:1 1 30%;margin:0;min-height:44px;padding:6px 8px;font-size:clamp(12px,3.6vh,15px)}
  .ss-tally{display:grid;grid-template-columns:1fr 1fr;column-gap:28px;text-align:left}
  .ss-tally>div:last-child{grid-column:1 / -1}
  .ss-table{font-size:12px;margin:2px 0}.ss-table td{padding:1px 6px}
  .ss-initials{margin:6px 0}.ss-initials span{width:40px;height:46px;line-height:46px;font-size:30px}
  .ss-title .ss-panel{padding:2vh 4vw}
  .ss-title .ss-items{width:min(640px,94vw);flex-wrap:nowrap}
  .ss-title .ss-panel button{flex:1 1 0;min-height:42px}
  .ss-logo-c,.ss-press{display:none}
}
.ss-table{width:100%;border-collapse:collapse;font-size:14px;margin:6px 0 4px}
.ss-tabs{display:flex;justify-content:center;gap:6px;margin:4px 0 6px;font-size:11px;letter-spacing:.12em}
.ss-tabs span{padding:3px 10px;border:2px solid #33497f;opacity:.55;cursor:pointer}
.ss-tabs span.ss-on{border-color:#ffd54f;color:#ffd54f;opacity:1}
.ss-global{min-height:3em}
.ss-table td{padding:3px 6px;text-align:left}.ss-table td.ss-n{text-align:right}
.ss-table tr.ss-me td{color:#ffd54f}
.ss-initials{display:flex;gap:10px;justify-content:center;margin:12px 0}
.ss-initials span{width:48px;height:58px;line-height:58px;font-size:40px;font-weight:900;background:#1b2a52;border:3px solid #33497f}
.ss-initials span.ss-sel{border-color:#ffd54f;color:#ffd54f}
.ss-tally div{display:flex;justify-content:space-between;gap:20px}
.ss-turbo{position:absolute;left:18px;bottom:18px;font-weight:800;font-size:12px;letter-spacing:.08em}
.ss-turbo .ss-bar{margin:4px 0 0;width:180px;height:10px;border:2px solid #33497f}.ss-turbo .ss-bar>i{background:linear-gradient(90deg,#4fc3f7,#e1f5fe);transition:background .2s}
.ss-turbo.ss-burn .ss-bar>i{background:linear-gradient(90deg,#ff9100,#ffd54f)}
.ss-turbo.ss-tired{color:#ff5252;animation:ssBlink .5s steps(2) infinite}.ss-turbo.ss-tired .ss-bar>i{background:#ff5252}
@keyframes ssBlink{50%{opacity:.45}}
.ss-boss{position:absolute;left:50%;bottom:64px;transform:translateX(-50%);text-align:center;font-weight:900;display:none}
.ss-boss .ss-bar{width:min(520px,70vw);height:12px;margin:6px auto 0;border:2px solid #ffd54f}
.ss-boss .ss-bar>i{background:linear-gradient(90deg,#ff1744,#ff9100)}
`;

// ---------------------------------------------------------------------------------------------
// The game

class SantaGame {
    constructor(opts) {
        this.opts = opts;
        this.exitLabel = opts.exitLabel || 'Back to Pond';
        this.globalScores = opts.globalScores !== false;
        this.active = true;
        this.time = 0;
        this.buildDom();
        // let the game reach under notches and rounded corners; the HUD keeps clear of them
        this.viewportMeta = document.querySelector('meta[name="viewport"]');
        if (this.viewportMeta) {
            this.viewportWas = this.viewportMeta.getAttribute('content') || '';
            if (!/viewport-fit/.test(this.viewportWas)) this.viewportMeta.setAttribute('content', (this.viewportWas ? this.viewportWas + ', ' : '') + 'viewport-fit=cover');
        }
        this.sfx = new Sfx();
        this.input = new Input(this);
        this.touch = new TouchControls(this);
        this.buildRenderer();
        this.buildStaticWorld();
        this.highScore = loadScores()[0]?.score || 0;
        this.showTitle();
        this.last = performance.now();
        this.loop = this.loop.bind(this);
        this.raf = requestAnimationFrame(this.loop);
        this.onFullscreen = () => {
            if (!document.fullscreenElement && this.isPlaying() && !this.menu) this.pause();
        };
        this.onVisibility = () => {
            if (document.visibilityState !== 'visible') {
                if (this.isPlaying() && !this.menu) this.pause();
                this.sfx.sleep();
            } else if (!this.menu || this.menu.title !== 'PAUSED') {
                this.sfx.wake();
            }
        };
        this.onResize = () => this.resize();
        this.onOnline = () => this.syncGlobal();
        window.addEventListener('online', this.onOnline);
        setTimeout(() => { if (this.active) this.syncGlobal(); }, 4000);
        // The phone's back button (or gesture) pauses the game, and a second press leaves it.
        this.onPopState = (e) => {
            e.stopImmediatePropagation();
            if (this.leavingHistory || !this.active) {
                window.removeEventListener('popstate', this.onPopState, true);
                return;
            }
            if (this.isPlaying() && !this.menu) {
                this.pause();
                try { history.pushState(Object.assign({}, history.state, { santaGame: true }), '', location.href); } catch (err) { /* ignore */ }
                return;
            }
            this.historyPopped = true;
            this.exit();
        };
        try {
            history.pushState(Object.assign({}, history.state, { santaGame: true }), '', location.href);
            window.addEventListener('popstate', this.onPopState, true);
        } catch (err) {
            // no history API; the menus still have Back to Pond
        }
        document.addEventListener('fullscreenchange', this.onFullscreen);
        document.addEventListener('visibilitychange', this.onVisibility);
        window.addEventListener('resize', this.onResize);
        requestAnimationFrame(() => {
            this.root.classList.add('ss-show');
            if (opts.onReady) opts.onReady();
        });
    }

    isPlaying() {
        return ['intro', 'play', 'bossIntro', 'boss'].includes(this.phase);
    }

    // ----- setup -------------------------------------------------------------------------------

    buildDom() {
        const style = document.createElement('style');
        style.textContent = CSS;
        this.style = style;
        document.head.appendChild(style);
        const root = document.createElement('div');
        root.className = 'ss-root';
        root.innerHTML = `
<div class="ss-hud">
  <div class="ss-tl"><div class="ss-small">SCORE</div><div class="ss-big" data-k="score">0</div><div class="ss-small" data-k="hi"></div></div>
  <div class="ss-tc"><div class="ss-small" data-k="stage"></div><div class="ss-big" data-k="lit"></div><div class="ss-gifts" data-k="gifts"></div></div>
  <div class="ss-tr"><div class="ss-small">WEAPONS <span data-k="slotHint"></span></div><div class="ss-slots" data-k="slots"></div><div class="ss-small" data-k="mute" style="margin-top:6px"></div></div>
  <div class="ss-combo" data-k="combo"></div>
  <div class="ss-boss" data-k="boss"><div data-k="bossName"></div><div class="ss-bar"><i data-k="bossHp"></i></div></div>
  <div class="ss-turbo">HUSKY ZOOMIES!<div class="ss-bar"><i data-k="turbo"></i></div></div>
  <div class="ss-banner" data-k="banner"><h1></h1><p></p></div>
  <div class="ss-hint" data-k="hint"></div>
  <div class="ss-legend" data-k="legend"></div>
  <div class="ss-toast" data-k="toast"></div>
  <div class="ss-cross" data-k="cross"><i></i></div>
  <div class="ss-hurt" data-k="hurt"></div>
  <div class="ss-danger" data-k="danger">⚠ INCOMING ⚠</div>
  <div data-k="pops"></div>
</div>`;
        document.documentElement.appendChild(root);
        this.root = root;
        this.ui = {};
        root.querySelectorAll('[data-k]').forEach((el) => { this.ui[el.dataset.k] = el; });
    }

    buildRenderer() {
        const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
        renderer.shadowMap.enabled = QUALITY.shadows;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY.pixelRatio));
        renderer.setSize(window.innerWidth, window.innerHeight);
        this.root.insertBefore(renderer.domElement, this.root.firstChild);
        // If the GPU drops the context (driver reset, memory pressure), bail out cleanly to Pond.
        renderer.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            if (this.exiting) return;
            console.warn('[Santa] WebGL context lost; returning to Pond');
            this.exit();
        });
        this.renderer = renderer;
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x050914);
        this.scene.fog = new THREE.Fog(0x0a1430, 160, 460);
        this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 2500);
        this.hemi = new THREE.HemisphereLight(0xa8bcff, 0x2a2440, 0.32);
        this.scene.add(this.hemi);
        // moonlight casts soft shadows over the part of the ring that's on screen
        this.moonLight = new THREE.DirectionalLight(0xa9c2ff, 1.25);
        this.moonLight.castShadow = QUALITY.shadows;
        this.moonLight.shadow.mapSize.set(2048, 2048);
        const sc = this.moonLight.shadow.camera;
        sc.left = -75; sc.right = 75; sc.top = 75; sc.bottom = -75; sc.near = 1; sc.far = 400;
        this.moonLight.shadow.bias = -0.0015;
        this.moonLight.shadow.normalBias = 0.4;
        this.moonLight.shadow.radius = 3;
        this.scene.add(this.moonLight);
        this.scene.add(this.moonLight.target);
        // A fixed pool of point lights (fixed so shaders never recompile): warm light spilling
        // from the nearest lit homes, a lantern on the sled, the glow inside the snow globe,
        // glowing cookies and explosion flashes.
        const pl = (color, intensity, distance) => {
            const l = new THREE.PointLight(color, 0, distance, 1.6);
            this.scene.add(l);
            l.userData.base = intensity;
            return l;
        };
        this.homeLights = Array.from({ length: QUALITY.homeLights }, () => pl(0xffa94d, 120, 34));
        this.sledLight = pl(0xffd090, 55, 26);
        this.globeLight = pl(0xffe0a8, 420, 70);
        this.cookieLights = Array.from({ length: QUALITY.cookieLights }, () => pl(0xffffff, 110, 24));
        this.flashLights = Array.from({ length: 2 }, () => pl(0xffb060, 0, 60));
        for (const f of this.flashLights) f.userData.t = 0;
        // radial glow texture for halos
        const gc = document.createElement('canvas');
        gc.width = gc.height = 64;
        const g2 = gc.getContext('2d');
        const grad = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.25, 'rgba(255,255,255,.55)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g2.fillStyle = grad;
        g2.fillRect(0, 0, 64, 64);
        this.glowTex = new THREE.CanvasTexture(gc);
        // red ring that flares round the sled when something is about to hit it
        const rc = document.createElement('canvas');
        rc.width = rc.height = 128;
        const r2 = rc.getContext('2d');
        r2.strokeStyle = '#ff2a2a';
        r2.lineWidth = 10;
        r2.shadowColor = '#ff0000';
        r2.shadowBlur = 16;
        r2.beginPath();
        r2.arc(64, 64, 48, 0, Math.PI * 2);
        r2.stroke();
        this.dangerRing = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(rc), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
        this.dangerRing.visible = false;
        this.dangerRing.renderOrder = 10;
        this.scene.add(this.dangerRing);
        this.raycaster = new THREE.Raycaster();
        this.aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
        this.matVox = new THREE.MeshLambertMaterial({ vertexColors: true });
        this.resize();
    }

    resize() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.renderer.setSize(w, h);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
    }

    instanced(geo, mat, count) {
        const mesh = new THREE.InstancedMesh(geo, mat, count);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        return mesh;
    }

    buildStaticWorld() {
        const scene = this.scene;
        this.floorCache = {};
        this.globeCache = {};

        // Stars: little cubes on a huge dome around the whole scene.
        const starCount = 1200;
        const stars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false }), starCount);
        const m = new THREE.Matrix4();
        const col = new THREE.Color();
        const v = new THREE.Vector3();
        for (let i = 0; i < starCount; i++) {
            v.set(rand(-1, 1), rand(-0.15, 1), rand(-1, 1)).normalize().multiplyScalar(rand(900, 1100));
            const s = rand(2, 5);
            m.makeScale(s, s, s).setPosition(v);
            stars.setMatrixAt(i, m);
            const b = rand(0.45, 1);
            col.setRGB(b, b, b * rand(0.95, 1.1));
            stars.setColorAt(i, col);
        }
        scene.add(stars);

        this.moon = new THREE.Mesh(modelGeometry(sphereModel(6, (x, y, z) => ((hash3(x, y, z) < 0.2) ? 0xd8d2b0 : 0xffffff)), { scale: 7, center: 'center', variation: 0.04, detail: 1 }),
            new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
        scene.add(this.moon);

        this.auroraCount = 420;
        this.aurora = this.instanced(new THREE.BoxGeometry(6, 6, 6), new THREE.MeshBasicMaterial({ fog: false, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }), this.auroraCount);
        this.aurora.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.auroraCount * 3), 3);
        this.aurora.visible = false;

        // Weather in front of the play ring (plane coordinates around the camera).
        this.weatherCount = 320;
        this.weatherMat = new THREE.MeshBasicMaterial({ color: 0xe8f0ff, fog: false });
        this.weather = this.instanced(new THREE.BoxGeometry(0.24, 0.24, 0.24), this.weatherMat, this.weatherCount);
        this.flakes = [];
        for (let i = 0; i < this.weatherCount; i++) {
            this.flakes.push({ p: new THREE.Vector3(rand(-80, 80), rand(0, 65), rand(-30, 25)), ph: rand(0, TAU) });
        }

        // The snow globe: a voxel glass dome on a plinth, with snow swirling inside.
        const glass = sphereModel(GLOBE_R, (x, y, z) => (x < -8 && y > 10 && z > 4 && hash3(x, y, z) < 0.5 ? 0xffffff : 0xcfefff));
        for (const vx of glass.voxels()) if (vx.y < -GLOBE_R * 0.75) glass.del(vx.x, vx.y, vx.z);
        this.globeGlass = new THREE.Mesh(modelGeometry(glass, { scale: 1, offset: [-0.5, GLOBE_BASE + GLOBE_R * 0.75 - 0.5, -0.5], variation: 0.02, detail: 1 }),
            new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false }));
        this.globeGlass.renderOrder = 2;
        scene.add(this.globeGlass);
        this.globeCenterY = GLOBE_BASE + GLOBE_R * 0.75;
        this.globeSnowCount = 160;
        this.globeSnow = this.instanced(new THREE.BoxGeometry(0.45, 0.45, 0.45), new THREE.MeshBasicMaterial({ color: 0xffffff }), this.globeSnowCount);
        this.globeFlakes = [];
        for (let i = 0; i < this.globeSnowCount; i++) {
            this.globeFlakes.push({ a: rand(0, TAU), r: Math.sqrt(Math.random()) * (GLOBE_R - 4), y: rand(GLOBE_BASE + 2, this.globeCenterY + GLOBE_R - 4), sp: rand(0.2, 0.6), fall: rand(0.8, 2) });
        }

        const geo = (mdl, o) => modelGeometry(mdl, { detail: 4, ...o });
        this.geo = {
            sled: geo(makeSled(), { scale: SLED_SCALE, offset: [0, 0, 0] }),
            husky: [geo(makeHusky(0), { scale: SLED_SCALE, offset: [0, 0, 0] }), geo(makeHusky(1), { scale: SLED_SCALE, offset: [0, 0, 0] })],
            deer: [geo(makeReindeer(0), { scale: SLED_SCALE, offset: [0, 0, 0] }), geo(makeReindeer(1), { scale: SLED_SCALE, offset: [0, 0, 0] })],
            mastiff: [geo(makeMastiffHead(false), { scale: SLED_SCALE * 0.55, offset: [0, 0, 0] }), geo(makeMastiffHead(true), { scale: SLED_SCALE * 0.55, offset: [0, 0, 0] })],
            mastiffBody: geo(makeMastiffBody(), { scale: SLED_SCALE, offset: [0, 0, 0] }),
            cannon: geo(makeCannon(), { scale: 0.26, offset: [0, 0, 0] }),
            presents: PRESENT_COLORS.map((pc) => geo(makePresent(pc), { scale: 0.5, center: 'center', detail: 3 })),
            parachute: geo(makeParachute(), { scale: 0.4, center: 'bottom' }),
            cookie: geo(makeCookie(), { scale: 0.42, center: 'center' }),
            ufo: {
                snatcher: geo(makeUfo(0x3bff6a), { scale: 0.55, center: 'center' }),
                thief: geo(makeUfo(0xff3b3b), { scale: 0.55, center: 'center' }),
                cookie: geo(makeUfo(0xffd83b), { scale: 0.55, center: 'center' })
            },
            projectiles: Object.fromEntries(Object.entries(projectileModels()).map(([k, mdl]) => [k, geo(mdl, { scale: k === 'icicle' ? 0.42 : 0.46, center: 'center', detail: 2 })])),
            boss: {
                mothership: geo(makeBossMothership(), { scale: 0.6, center: 'center' }),
                gator: geo(makeBossGator(), { scale: 0.6, center: 'center' }),
                dragonHead: geo(makeDragonHead(), { scale: 0.6, center: 'center' }),
                dragonSeg: [geo(makeDragonSegment(0), { scale: 0.6, center: 'center' }), geo(makeDragonSegment(1), { scale: 0.6, center: 'center' })],
                scorpion: geo(makeBossScorpion(), { scale: 0.6, center: 'center' }),
                frost: geo(makeBossFrost(), { scale: 0.6, center: 'center' }),
                orb: geo(makeFrostOrb(), { scale: 0.6, center: 'center' })
            },
            bossShot: {}
        };
        this.presentColors = PRESENT_COLORS.map((pc) => modelColors(makePresent(pc)));
        this.cookieColors = modelColors(makeCookie());
        this.ufoColors = modelColors(makeUfo(0x3bff6a));
        this.themeGeo = {};

        // The team: each piece follows the lead dogs' trail, so turns swing out in an arc
        // and the sled is dragged around behind them.
        const manual = (g) => {
            const mesh = new THREE.Mesh(g, this.matVox);
            mesh.matrixAutoUpdate = false;
            scene.add(mesh);
            return mesh;
        };
        this.sledMesh = manual(this.geo.sled);
        this.mastiff = manual(this.geo.mastiff[0]);
        this.mastiffBody = manual(this.geo.mastiffBody);
        // Sasha the husky leads; two pairs of reindeer pull behind her
        this.dogs = [{ kind: 'husky', dist: TEAM.lead, side: 0, phase: 0 }];
        TEAM.deer.forEach((dist, row) => [-1, 1].forEach((side) => this.dogs.push({ kind: 'deer', dist, side, phase: row * 1.7 + (side > 0 ? 0.9 : 0) })));
        for (const d of this.dogs) d.mesh = manual(this.geo[d.kind][0]);
        this.gangCount = 40;
        this.gangline = this.instanced(new THREE.BoxGeometry(0.32, 0.32, 0.32), new THREE.MeshLambertMaterial({ color: 0x7b4a22 }), this.gangCount);
        this.cannon = new THREE.Mesh(this.geo.cannon, this.matVox);
        scene.add(this.cannon);

        this.dotCap = 90;
        this.dots = this.instanced(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshBasicMaterial({ fog: false }), this.dotCap);
        this.dots.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.dotCap * 3), 3);
        this.dots.count = 0;

        this.particles = new VoxelParticles(scene, 3500);

        this.beamGeo = new THREE.BoxGeometry(2.4, 1, 2.4);
        this.beamMat = new THREE.MeshBasicMaterial({ color: 0x66ff88, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
        this.tractorMat = new THREE.MeshBasicMaterial({ color: 0x80d8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
        this.tractor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1.4), this.tractorMat);
        this.tractor.visible = false;
        scene.add(this.tractor);
    }

    themeGeometries(theme) {
        if (!this.themeGeo[theme.id]) {
            const g = { houses: [], props: [], center: [] };
            for (let v = 0; v < 9; v++) {
                const info = theme.house(v);
                // column heights (model units) for exact hit tests against the roof line
                const heights = new Map();
                for (const vx of info.model.voxels()) {
                    heights.set(vx.x, Math.max(heights.get(vx.x) ?? -Infinity, vx.y + 1));
                }
                g.houses.push({ info, heights, geo: modelGeometry(info.model, { scale: 1, offset: [-0.5, 0, 0], detail: 3 }) });
            }
            g.props = theme.props.map((f) => modelGeometry(f(), { scale: 0.6, center: 'bottom' }));
            g.center = theme.center.map((f) => modelGeometry(f(), { scale: 1.1, center: 'bottom', detail: 3 }));
            g.big = modelGeometry(theme.center[0](), { scale: 2.1, center: 'bottom', detail: 3 });
            // A little themed town for the snow globe: buildings, landmarks and a comic character.
            const fit = (model, size) => {
                const geo = modelGeometry(model, { scale: 1, center: 'bottom', detail: 3 });
                geo.computeBoundingBox();
                const b = geo.boundingBox;
                const span = Math.max(b.max.x - b.min.x, b.max.z - b.min.z, (b.max.y - b.min.y) * 0.7);
                return { geo, scale: size / Math.max(span, 1e-3) };
            };
            const gl = theme.globe;
            if (gl) {
                g.globe = {
                    town: gl.town.map((f) => fit(f(0).model, 8.5)),
                    landmarks: gl.landmarks.map((f, i) => fit(f(), i === 0 ? 17 : 12)),
                    comic: fit(gl.comic(), 10),
                    extra: gl.extra ? fit(gl.extra(), 6) : null
                };
            }
            this.themeGeo[theme.id] = g;
        }
        return this.themeGeo[theme.id];
    }

    applyTheme(theme) {
        this.theme = theme;
        this.scene.background.setHex(theme.sky);
        this.scene.fog.color.setHex(theme.fog);
        this.hemi.color.setHex(theme.hemi[0]);
        this.hemi.groundColor.setHex(theme.hemi[1]);
        this.moon.material.color.setHex(theme.moon);
        if (!this.floorCache[theme.id]) this.floorCache[theme.id] = new THREE.Mesh(floorGeometry(theme), this.matVox);
        if (!this.globeCache[theme.id]) {
            const grp = new THREE.Group();
            grp.add(new THREE.Mesh(globeBaseGeometry(theme), this.matVox));
            grp.add(new THREE.Mesh(globeMoundGeometry(theme), this.matVox));
            this.globeCache[theme.id] = grp;
        }
        for (const old of [this.floor, this.globeBase]) if (old) this.scene.remove(old);
        this.floor = this.floorCache[theme.id];
        this.globeBase = this.globeCache[theme.id];
        this.scene.add(this.floor);
        this.scene.add(this.globeBase);
        const w = theme.weather;
        this.weatherMat.color.setHex({ snow: 0xb8c6e0, blizzard: 0xc8d4ea, petals: 0xd895ad, fireflies: 0xd9ff6b, sand: 0xb8956a }[w] || 0xc0c8d8);
        this.weather.count = { snow: 240, blizzard: 320, petals: 160, fireflies: 90, sand: 260 }[w] || 200;
        this.globeSnow.material.color.setHex(w === 'petals' ? 0xffc8dc : w === 'sand' ? 0xf2d7a8 : w === 'fireflies' ? 0xf6ff9a : 0xffffff);
        this.aurora.visible = !!theme.aurora;
    }

    newRun() {
        this.root.classList.remove('ss-titlemode');
        this.score = 0;
        this.totalDelivered = 0;
        this.totalUfos = 0;
        this.bossesBeaten = 0;
        this.resetSlots();
        this.startStage(1);
    }

    clearStageObjects() {
        const rm = (o) => o && this.scene.remove(o);
        for (const h of this.houses || []) rm(h.group);
        for (const t of this.decor || []) rm(t);
        for (const p of this.presents || []) { rm(p.mesh); rm(p.chute); }
        for (const u of this.ufos || []) { rm(u.mesh); rm(u.beam); }
        for (const s of this.shots || []) rm(s.mesh);
        for (const s of this.bossShots || []) { rm(s.mesh); rm(s.halo); }
        for (const c of this.cookies || []) { rm(c.mesh); rm(c.halo); if (c.label) c.label.remove(); }
        if (this.boss) this.removeBoss();
        if (this.bulbs) { rm(this.bulbs); this.bulbs.geometry.dispose(); }
        if (this.windowsLit) { rm(this.windowsLit); this.windowsLit.geometry.dispose(); }
        this.particles.clear();
        this.tractor.visible = false;
        for (const el of this.ui.pops.querySelectorAll('.ss-pop')) el.remove();
    }

    startStage(n) {
        this.pendingEnd = null;
        this.goneAt = 0;
        this.streetBonusGiven = false;
        this.streetBonus = 0;
        this.stageHits = 0;
        this.clearStageObjects();
        this.stageNum = n;
        const theme = THEMES[(n - 1) % THEMES.length];
        this.applyTheme(theme);
        const tg = this.themeGeometries(theme);
        const houseCount = 10 + n * 2;
        this.gifts = houseCount + 4;
        this.presents = [];
        this.ufos = [];
        this.shots = [];
        this.bossShots = [];
        this.cookies = [];
        this.decor = [];
        this.pops = this.pops || [];
        this.streams = 0;
        this.streak = 0;
        this.stageDelivered = 0;
        this.stageUfos = 0;
        this.stageCaught = 0;
        this.ufoTimer = 6;
        this.cookieUfoTimer = rand(14, 22);
        this.endTimer = -1;
        this.throwCooldown = 0;
        this.fireCooldown = 0;
        this.lastThrown = null;
        this.boss = null;
        this.bossResult = null;

        // Homes along the bottom of the ring, facing out toward the viewer
        this.houses = [];
        const step = CIRC / houseCount;
        const start = rand(0, CIRC);
        const plans = [];
        let bulbTotal = 0;
        let winTotal = 0;
        for (let i = 0; i < houseCount; i++) {
            const def = pick(tg.houses);
            plans.push({ s: start + i * step + rand(-0.2, 0.2) * step, def });
            bulbTotal += def.info.bulbs.length;
            winTotal += def.info.windows.length;
        }
        this.bulbs = this.instanced(new THREE.BoxGeometry(0.9, 0.9, 0.9), new THREE.MeshBasicMaterial({ fog: false }), bulbTotal);
        this.bulbs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(bulbTotal * 3), 3);
        this.windowsLit = this.instanced(new THREE.BoxGeometry(1, 1, 0.15), new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false }), winTotal);
        let bi = 0;
        let wi = 0;
        const tm = new THREE.Matrix4();
        const m = new THREE.Matrix4();
        const zero = new THREE.Matrix4().makeScale(0, 0, 0);
        for (const { s, def } of plans) {
            const group = new THREE.Group();
            placeMesh(group, new THREE.Vector3(s, 0, 0));
            group.scale.setScalar(HOUSE_SCALE);
            group.add(new THREE.Mesh(def.geo, this.matVox));
            this.scene.add(group);
            group.updateMatrixWorld(true);
            const ch = def.info.chimney;
            const house = {
                s, group, def, lit: false, steal: 0, thiefBound: null,
                bulbStart: bi, bulbCount: def.info.bulbs.length, winStart: wi, winCount: def.info.windows.length,
                chimney: new THREE.Vector3(s + (ch.x - 0.5) * HOUSE_SCALE, ch.y * HOUSE_SCALE, 0),
                top: new THREE.Vector3(s, 9, 0),
                winMatrices: []
            };
            for (const b of def.info.bulbs) {
                tm.makeTranslation(b.x - 0.5, b.y, b.z);
                m.multiplyMatrices(group.matrixWorld, tm);
                this.bulbs.setMatrixAt(bi, m);
                this.bulbs.setColorAt(bi, _c.setHex(0x2a2a33));
                bi++;
            }
            for (const w of def.info.windows) {
                tm.makeTranslation(w.x, w.y + 0.5, 5.03);
                house.winMatrices.push(new THREE.Matrix4().multiplyMatrices(group.matrixWorld, tm));
                this.windowsLit.setMatrixAt(wi, zero);
                wi++;
            }
            this.houses.push(house);
        }
        this.bulbs.instanceMatrix.needsUpdate = true;
        this.bulbs.instanceColor.needsUpdate = true;
        this.windowsLit.instanceMatrix.needsUpdate = true;

        const add = (geoList, s, depth, yaw = 0, y = 0) => {
            const mesh = new THREE.Mesh(Array.isArray(geoList) ? pick(geoList) : geoList, this.matVox);
            placeMesh(mesh, new THREE.Vector3(s, y, depth), 0, yaw);
            this.scene.add(mesh);
            this.decor.push(mesh);
            return mesh;
        };
        // Scenery between and behind the homes, plus a ring of decorations around the globe
        for (let i = 0; i < houseCount; i++) {
            const base = start + (i + 0.5) * step;
            add(tg.props, base + rand(-0.15, 0.15) * step, rand(-6, -3.5));
            if (Math.random() < 0.8) add(tg.props, base + rand(-0.3, 0.3) * step, rand(-12, -8));
            if (Math.random() < 0.6) add(tg.props, base + rand(-0.4, 0.4) * step, rand(-24, -16));
        }
        // Inside the snow globe: the stage's centrepiece with smaller decorations around it
        const inner = (g, a, r, scale = 1, jitter = 0.4) => {
            const mesh = new THREE.Mesh(g, this.matVox);
            mesh.position.set(Math.sin(a) * r, GLOBE_BASE + 2, Math.cos(a) * r);
            mesh.rotation.y = a + rand(-jitter, jitter);
            if (scale !== 1) mesh.scale.setScalar(scale);
            this.scene.add(mesh);
            this.decor.push(mesh);
        };
        if (tg.globe) {
            const town = tg.globe;
            const put = (item, a, r, jitter = 0.25) => inner(item.geo, a, r, item.scale, jitter);
            put(town.landmarks[0], 0, 0, 0);
            // Ring of buildings, with the other landmarks set in among them
            const ring = [];
            for (let i = 0; i < 7; i++) ring.push(town.town[i % town.town.length]);
            town.landmarks.slice(1).forEach((lm, i) => ring.splice(2 + i * 3, 0, lm));
            const off = rand(0, TAU);
            ring.forEach((item, i) => put(item, off + (i / ring.length) * TAU, 18.5, 0.1));
            // The comic locals sit on opposite sides so one always faces the camera
            put(town.comic, off + 0.35, 10.5, 0.2);
            put(town.comic, off + 0.35 + Math.PI, 10.5, 0.2);
            if (town.extra) put(town.extra, off + 0.35 + Math.PI / 2, 11, 0.3);
            for (let i = 0; i < 3; i++) inner(pick(tg.center), off + ((i + 0.5) / 3) * TAU + 1.1, 23.5, 0.8);
        } else {
            inner(tg.big, 0, 0, 1.4);
            for (let i = 0; i < 9; i++) inner(pick(tg.center), (i / 9) * TAU + rand(-0.15, 0.15), rand(14, 23), 1.3);
        }

        // The team starts high above and drops in.
        this.sled = {
            s: start + step * 0.5, y: TOP_Y + 40, z: 0, heading: 0, v: 0, vy: 0,
            turning: false, turnLeft: 0, turnOmega: 0, turnTarget: 0,
            turbo: 1, boosting: false, stun: 0, invuln: 0,
            mastiff: { look: 0, lookTarget: 0, lookT: 1, woofT: rand(4, 9), woof: 0, tilt: 0 }
        };
        this.initTrail();
        this.sledVelocity = new THREE.Vector3();
        this.aim = { a: 0.5, power: 22 };
        this.gunDir = new THREE.Vector3(0.6, 0.8, 0);
        this.cam = { s: this.sled.s, d: 260, y: 200 };
        this.phase = 'intro';
        this.phaseTime = 0;
        this.ui.boss.style.display = 'none';
        this.banner(`STAGE ${n}: ${theme.name.toUpperCase()}`, theme.blurb, 3.4);
        this.showHint(n === 1);
        this.sfx.playSong(theme.song);
        this.updateHud(true);
    }

    lightHouse(h, lit) {
        const was = h.lit;
        h.lit = lit;
        if (lit && !was && !this.streetBonusGiven && this.isPlaying() && this.houses.every((x) => x === h || x.lit)) {
            // every building on the street glowing at once: a big on-the-spot bonus
            this.streetBonusGiven = true;
            const bonus = 2000 * this.stageNum;
            this.score += bonus;
            this.streetBonus = bonus;
            setTimeout(() => {
                if (!this.active) return;
                this.banner('FULL STREET LIT!', `Every home is glowing  +${bonus}`, 2.5);
                this.sfx.streetBonus();
                for (const x of this.houses) {
                    const top = this.chimneyNear(x, this.cam.s);
                    this.particles.burst(top, this.theme.bulbs, 26, 16, 0.5, 1.4, 0.3);
                }
            }, 0);
        }
        h.steal = 0;
        const zero = new THREE.Matrix4().makeScale(0, 0, 0);
        for (let i = 0; i < h.winCount; i++) this.windowsLit.setMatrixAt(h.winStart + i, lit ? h.winMatrices[i] : zero);
        this.windowsLit.instanceMatrix.needsUpdate = true;
        if (!lit) {
            for (let i = 0; i < h.bulbCount; i++) this.bulbs.setColorAt(h.bulbStart + i, _c.setHex(0x2a2a33));
            this.bulbs.instanceColor.needsUpdate = true;
        }
    }

    // ----- main loop ---------------------------------------------------------------------------

    loop(now) {
        if (!this.active) return;
        this.raf = requestAnimationFrame(this.loop);
        // In a menu the scene is just a backdrop: redraw it at ~20fps instead of every frame.
        if (this.menu && !this.menu.opts.live && now - (this.lastDraw || 0) < 50) {
            this.input.poll(0);
            if (this.input.mutePressed()) this.sfx.toggle();
            this.updateMenu(0);
            this.input.endFrame();
            this.checkIdle(now);
            return;
        }
        this.lastDraw = now;
        const rawDt = (now - this.last) / 1000;
        if (this.isPlaying() && !this.menu && rawDt < 0.5 && document.visibilityState === 'visible') {
            this.frameAvg = (this.frameAvg || 1 / 60) * 0.98 + rawDt * 0.02;
            this.perfT = (this.perfT || 0) + rawDt;
            if (this.perfT > 6 && this.frameAvg > 1 / 42 && !this.downgraded) this.downgrade();
        }
        const dt = clamp((now - this.last) / 1000, 0, 1 / 30);
        this.last = now;
        this.input.poll(dt);
        this.checkIdle(now);
        if (this.input.mutePressed()) this.sfx.toggle();
        if (this.input.musicPressed()) this.sfx.toggleMusic();
        if (this.menu) {
            this.updateMenu(dt);
            if (this.menu && this.menu.opts.live) this.update(dt);
        } else {
            this.update(dt);
        }
        this.updateCamera(dt, !!this.menu && !this.menu.opts.live);
        this.updateDecor(dt);
        this.updateHud(false);
        this.updatePops(dt);
        this.renderer.render(this.scene, this.camera);
        this.input.endFrame();
    }

    // Anyone who walks away mid-game gets paused after a few idle minutes, and if the game
    // then sits untouched it closes itself and hands the page back, freeing all its memory.
    // Running slowly: turn off shadows and render at 1x pixels, once, and say so.
    downgrade() {
        this.downgraded = true;
        this.renderer.shadowMap.enabled = false;
        this.moonLight.castShadow = false;
        this.renderer.setPixelRatio(1);
        this.resize();
        this.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
        if (this.ui.toast) {
            this.ui.toast.textContent = 'Lowered graphics for smoother play';
            this.ui.toast.style.opacity = '1';
            setTimeout(() => { if (this.ui) this.ui.toast.style.opacity = '0'; }, 2600);
        }
    }

    checkIdle(now) {
        const inp = this.input;
        const busy = inp.pressed.size || inp.mouse.moved || inp.mouse.left || inp.mouse.right
            || inp.padButtons.some(Boolean) || inp.padAxes.some((a) => Math.abs(a) > 0.3);
        if (busy || !this.idleSince) this.idleSince = now;
        const idle = now - this.idleSince;
        if (!this.menu && this.isPlaying() && idle > IDLE_PAUSE_MS) this.pause();
        if (this.menu && idle > IDLE_EXIT_MS) this.exit();
    }

    update(dt) {
        this.time += dt;
        this.phaseTime += dt;
        if (this.input.legendPressed()) {
            localStorage.setItem(LEGEND_KEY, localStorage.getItem(LEGEND_KEY) === '0' ? '1' : '0');
            this.renderLegend(true);
        }
        if (this.input.pausePressed() && this.isPlaying()) {
            this.pause();
            return;
        }
        const s = this.sled;
        if (this.phase === 'title') {
            // the team swoops round the town on its own behind the title
            s.v = 24;
            s.heading = Math.sin(this.time * 0.5) * 0.12;
            s.s += s.v * Math.cos(s.heading) * dt;
            s.z = Math.sin(this.time * 0.5) * 3;
            s.y = 36 + Math.sin(this.time * 0.37) * 9;
            this.pushTrail();
        } else if (this.phase === 'intro') {
            const p = clamp(this.phaseTime / 3.4, 0, 1);
            const e = 1 - Math.pow(1 - p, 3);
            s.y = TOP_Y + 40 + (SLED_MIN_Y + 14 - TOP_Y - 40) * e;
            s.v = 16 * e;
            s.s += s.v * dt;
            this.pushTrail();
            if (p >= 1) {
                this.phase = 'play';
                this.phaseTime = 0;
            }
        } else if (this.phase === 'play' || this.phase === 'boss' || this.phase === 'bossIntro') {
            this.updateSled(dt);
            this.updateAim();
            this.handleActions(dt);
            if (this.phase === 'play') {
                this.spawnUfos(dt);
                this.checkPresentsDone(dt);
            } else {
                this.updateBoss(dt);
            }
        } else if (this.phase === 'outro') {
            // the camera holds still while the team hits the rockets and streaks away
            const t = this.phaseTime;
            s.boosting = t > 0.5;
            this.sfx.setRocket(s.boosting ? 1 : 0);
            if (s.v < 8) s.v = 8;
            s.v = Math.min(95, s.v + (t > 0.5 ? 70 : 10) * dt);
            s.s += s.v * Math.cos(s.heading) * dt;
            s.y += (6 + t * 14) * dt;
            this.pushTrail();
            if (this.pendingEnd && t > 1.2) {
                const sc = toWorld(this.sledPos(), new THREE.Vector3()).project(this.camera);
                const gone = Math.abs(sc.x) > 1.2 || sc.y > 1.2;
                if (gone && !this.goneAt) this.goneAt = t;
                if ((this.goneAt && t - this.goneAt > 0.5) || t > 7) {
                    const fn = this.pendingEnd;
                    this.pendingEnd = null;
                    this.goneAt = 0;
                    s.boosting = false;
                    this.sfx.setRocket(0);
                    fn();
                }
            }
        }
        this.updatePresents(dt);
        this.updateUfos(dt);
        this.updateShots(dt);
        this.updateBossShots(dt);
        this.updateCookies(dt);
        this.particles.update(dt);
        this.placeTeam(dt);
        this.updateMastiff(dt);
        this.updateAimLine();
        if (this.bannerTimer > 0) {
            this.bannerTimer -= dt;
            if (this.bannerTimer <= 0) this.ui.banner.classList.remove('ss-on');
        }
    }

    // ----- the sled team (trail in plane coordinates) ------------------------------------------

    initTrail() {
        const s = this.sled;
        this.trail = [];
        for (let i = 60; i >= 1; i--) this.trail.push(new THREE.Vector3(s.s - i * 0.4, s.y, 0));
    }

    pushTrail() {
        const s = this.sled;
        const head = new THREE.Vector3(s.s, s.y, s.z);
        if (this.trail[this.trail.length - 1].distanceTo(head) > 0.25) {
            this.trail.push(head);
            if (this.trail.length > 140) this.trail.shift();
        }
    }

    sampleTrail(dist, out = new THREE.Vector3()) {
        const s = this.sled;
        const prev = new THREE.Vector3(s.s, s.y, s.z);
        let left = dist;
        for (let i = this.trail.length - 1; i >= 0; i--) {
            const cur = this.trail[i];
            const seg = prev.distanceTo(cur);
            if (seg >= left && seg > 1e-6) return out.copy(prev).lerp(cur, left / seg);
            left -= seg;
            prev.copy(cur);
        }
        return out.copy(prev);
    }

    // Plane position and forward direction, plus the world-space basis for drawing.
    frameAt(dist) {
        const pos = this.sampleTrail(dist);
        const fwd = this.sampleTrail(Math.max(0, dist - 0.8)).sub(this.sampleTrail(dist + 0.8));
        if (fwd.lengthSq() < 1e-6) fwd.set(1, 0, 0);
        fwd.normalize();
        const fw = dirToWorld(pos.x, fwd).normalize();
        const side = new THREE.Vector3().crossVectors(fw, new THREE.Vector3(0, 1, 0)).normalize();
        const up = new THREE.Vector3().crossVectors(side, fw).normalize();
        const basis = new THREE.Matrix4().makeBasis(fw, up, side).setPosition(toWorld(pos));
        return { pos, fwd, basis };
    }

    updateSled(dt) {
        const s = this.sled;
        const inp = this.input;
        let mx = inp.moveX();
        let my = inp.moveY();
        if (s.stun > 0) {
            s.stun -= dt;
            mx = 0;
            my = 0;
        }
        s.invuln = Math.max(0, s.invuln - dt);
        const want = mx > 0.25 ? 1 : mx < -0.25 ? -1 : 0;
        const dir = Math.cos(s.heading) >= 0 ? 1 : -1;
        if (!s.turning && want && want !== dir) {
            // The lead dogs swing round in an arc (out toward you, or back if already out there).
            s.turning = true;
            s.turnLeft = Math.PI;
            s.turnTarget = dir > 0 ? Math.PI : 0;
            // touch option 1 swings round in a much tighter arc
            const tight = inp.lastDevice === 'touch' && inp.touchScheme === 1 ? 1.9 : 1;
            s.turnOmega = (dir > 0 ? 1 : -1) * (s.z > 0.5 ? -1 : 1) * 2.9 * tight;
        }
        // Turbo runs on stamina: hold it for about four seconds from full. Run it dry and the
        // rockets sputter out until the bar has refilled to a third.
        if (s.turbo <= 0) s.exhausted = true;
        if (s.exhausted && s.turbo >= 0.33) s.exhausted = false;
        const wantBoost = inp.turbo() && !s.exhausted && s.turbo > 0 && this.phase !== 'intro';
        if (wantBoost && !s.boosting) this.sfx.turbo();
        if (!wantBoost && s.boosting && s.turbo <= 0) this.sfx.sputter();
        s.boosting = wantBoost;
        const cap = SLED_MAX_SPEED * (s.boosting ? TURBO_MULT : 1);
        if (s.boosting) {
            s.turbo = Math.max(0, s.turbo - dt * 0.25);
            s.rest = 0;
        } else {
            s.rest = (s.rest || 0) + dt;
            if (s.rest > 0.6) s.turbo = Math.min(1, s.turbo + dt * 0.2);
        }
        this.sfx.setRocket(s.boosting ? 1 : 0);
        if (s.turning) {
            const d = s.turnOmega * dt;
            s.heading += d;
            s.turnLeft -= Math.abs(d);
            s.v = Math.max(s.v, 12);
            if (s.turnLeft <= 0) {
                s.turning = false;
                s.heading = s.turnTarget;
            }
        } else if (want === dir || (s.boosting && !want)) {
            // with no stick input, turbo pushes the way the team is already facing
            s.v += (60 + (s.boosting ? 120 : 0)) * (want ? Math.abs(mx) : 1) * dt;
        } else {
            s.v *= Math.exp(-1.4 * dt);
        }
        if (s.v > cap) s.v += (cap - s.v) * Math.min(1, dt * 3);
        if (s.v < 0.05) s.v = 0;
        s.s += s.v * Math.cos(s.heading) * dt;
        s.z += s.v * Math.sin(s.heading) * dt;
        if (!s.turning) s.z += -s.z * Math.min(1, dt * 1.6);
        s.vy += (my * 22 - s.vy) * Math.min(1, dt * 6);
        s.y = clamp(s.y + s.vy * dt, SLED_MIN_Y, SLED_MAX_Y);
        if ((s.y <= SLED_MIN_Y && s.vy < 0) || (s.y >= SLED_MAX_Y && s.vy > 0)) s.vy = 0;
        this.pushTrail();
    }

    placeTeam(dt) {
        const S = SLED_SCALE;
        const t = this.time;
        const s = this.sled;
        const moving = s.v > 2 || this.phase === 'intro' || this.phase === 'outro';
        const hidden = s.invuln > 0 && Math.floor(t * 16) % 2 === 0;
        const local = new THREE.Matrix4();
        for (const d of this.dogs) {
            const f = this.frameAt(d.dist);
            const deer = d.kind === 'deer';
            const gait = deer ? 7 : 9;
            d.mesh.geometry = this.geo[d.kind][moving ? Math.abs(Math.floor(t * gait + d.phase)) % 2 : 0];
            local.makeTranslation((deer ? -7 : -5) * S, (deer ? -6 : -4) * S + (moving ? Math.abs(Math.sin(t * gait + d.phase)) * (deer ? 0.35 : 0.25) : 0), d.side * 2.2 * S);
            d.mesh.matrix.multiplyMatrices(f.basis, local);
            d.mesh.matrixWorldNeedsUpdate = true;
            d.mesh.visible = !hidden;
        }
        const sf = this.frameAt(TEAM.sled);
        this.sledFrame = sf;
        const spin = s.stun > 0 ? new THREE.Matrix4().makeRotationY(s.stun * 14) : new THREE.Matrix4();
        local.makeTranslation(-7.5 * S, -5 * S + Math.sin(t * 3) * 0.3, 0);
        this.sledMesh.matrix.multiplyMatrices(sf.basis, spin).multiply(local);
        this.sledMesh.matrixWorldNeedsUpdate = true;
        this.sledMesh.visible = !hidden;
        const m = new THREE.Matrix4();
        const w = new THREE.Vector3();
        const from = 1.2;
        const to = TEAM.sled - 3.2;
        for (let i = 0; i < this.gangCount; i++) {
            const p = this.sampleTrail(from + ((to - from) * i) / (this.gangCount - 1));
            p.y -= 0.35;
            m.makeTranslation(toWorld(p, w));
            this.gangline.setMatrixAt(i, m);
        }
        this.gangline.instanceMatrix.needsUpdate = true;
        this.gangline.visible = !hidden;
        const pos = sf.pos.clone();
        if (this.prevSledPos && dt > 0) {
            const v = pos.clone().sub(this.prevSledPos).divideScalar(dt);
            v.z = 0;
            if (v.length() < 200) this.sledVelocity.lerp(v, Math.min(1, dt * 10));
        }
        this.prevSledPos = pos;
        const aw = this.gunDir;
        placeMesh(this.cannon, sf.pos.clone().addScaledVector(sf.fwd, 1.6).add(new THREE.Vector3(0, 1.3, 1.9)), Math.atan2(aw.y, aw.x));
        this.cannon.visible = this.isPlaying() && !hidden;
        if (s.boosting) {
            for (let i = 0; i < 3; i++) {
                this.particles.spawn({
                    pos: sf.pos.clone().addScaledVector(sf.fwd, -3.5).add(new THREE.Vector3(0, rand(0, 1.5), 0)),
                    vel: sf.fwd.clone().multiplyScalar(-rand(8, 16)).add(new THREE.Vector3(rand(-2, 2), rand(-2, 2), rand(-2, 2))),
                    color: pick([0x80d8ff, 0xffffff, 0xb3e5fc]), size: 0.45, life: 0.45, grav: 0, drag: 2
                });
            }
        }
    }

    updateMastiff(dt) {
        // The mastiff lies draped over the back of the sled, paws flopped over the edge, turning
        // its big head to look around and now and then letting out a woof.
        const mf = this.sled.mastiff;
        const S = SLED_SCALE;
        mf.lookT -= dt;
        if (mf.lookT <= 0) {
            mf.lookT = rand(0.8, 2.4);
            // glance back, out at you, or forward past Santa
            mf.lookTarget = pick([-1.2, -0.6, 0, 0.5, 1.1, 1.6, 2.4]);
            mf.tiltTarget = Math.random() < 0.3 ? rand(-0.35, 0.35) : 0;
        }
        mf.look += (mf.lookTarget - mf.look) * Math.min(1, dt * 4);
        mf.tilt += ((mf.tiltTarget || 0) - mf.tilt) * Math.min(1, dt * 3);
        mf.woofT -= dt;
        if (mf.woofT <= 0 && this.isPlaying()) {
            mf.woofT = rand(5, 12);
            mf.woof = 0.5;
            if (this.sledFrame) {
                this.sfx.bark();
                this.popup(this.sledFrame.pos.clone().add(new THREE.Vector3(0, 6, 0)), 'WOOF!', '#ffe0b2', 0.8);
            }
        }
        if (mf.woof > 0) mf.woof -= dt;
        const woofing = mf.woof > 0 && Math.floor(mf.woof * 8) % 2 === 0;
        this.mastiff.geometry = this.geo.mastiff[woofing ? 1 : 0];
        if (!this.sledFrame) return;
        const breathe = Math.sin(this.time * 2.5) * 0.15 * S;
        this.mastiffBody.matrix.multiplyMatrices(this.sledMesh.matrix, new THREE.Matrix4().makeTranslation(0, breathe, 0));
        const head = new THREE.Matrix4().makeTranslation(1 * S, 11.4 * S + breathe, 0)
            .multiply(new THREE.Matrix4().makeRotationY(mf.look))
            .multiply(new THREE.Matrix4().makeRotationX(mf.tilt))
            .multiply(new THREE.Matrix4().makeRotationZ(mf.woof > 0 ? -0.35 * Math.sin(mf.woof * Math.PI * 4) : 0));
        this.mastiff.matrix.multiplyMatrices(this.sledMesh.matrix, head);
        for (const m of [this.mastiff, this.mastiffBody]) {
            m.matrixWorldNeedsUpdate = true;
            m.visible = this.sledMesh.visible;
        }
    }

    sledPos(out = new THREE.Vector3()) {
        return out.copy(this.sledFrame ? this.sledFrame.pos : new THREE.Vector3(this.sled.s, this.sled.y, 0));
    }

    sledVel(out = new THREE.Vector3()) {
        return out.copy(this.sledVelocity);
    }

    throwOrigin() {
        const f = this.sledFrame;
        if (!f) return new THREE.Vector3(this.sled.s, this.sled.y + 2, 0);
        return f.pos.clone().add(new THREE.Vector3(0, 2.4, 0)).addScaledVector(f.fwd, -1.2).setZ(0);
    }

    // ----- aiming: a 170 degree fan centred on straight up from Santa ---------------------------

    updateAim() {
        const inp = this.input;
        const [sx, sy] = [inp.padAxes[2], inp.padAxes[3]];
        const mag = Math.hypot(sx, sy);
        const touch = inp.lastDevice === 'touch';
        if (touch && inp.touchScheme === 1) {
            // touch option 1: the cannon points the way the sled is flying
            const v = this.sledVelocity;
            if (Math.hypot(v.x, v.y) > 3) this.gunDir.set(v.x, v.y, 0).normalize();
            else this.gunDir.set(Math.cos(this.sled.heading) >= 0 ? 1 : -1, 0, 0);
        }
        if (inp.lastDevice === 'pad' || touch) {
            if (mag > 0.3) {
                // the snowball cannon swivels freely; presents are tossed within the 170 degree fan
                if (!touch || inp.touchAim !== 'gift') this.gunDir.set(sx, -sy, 0).normalize();
                this.aim.a = clamp(Math.atan2(sx, -sy), -AIM_HALF_FAN, AIM_HALF_FAN);
                this.aim.power = POWER_MIN + clamp((mag - 0.3) / 0.65, 0, 1) * (POWER_MAX - POWER_MIN);
            }
            return;
        }
        // Cannon: point from the sled (on screen) straight at the cursor, any direction.
        const sw = toWorld(this.sledPos().add(new THREE.Vector3(0, 1.3, 0)), new THREE.Vector3()).project(this.camera);
        const gx = inp.mouse.x - (sw.x + 1) * 0.5 * window.innerWidth;
        const gy = (1 - sw.y) * 0.5 * window.innerHeight - inp.mouse.y;
        if (Math.hypot(gx, gy) > 4) this.gunDir.set(gx, gy, 0).normalize();
        // Presents: find where the cursor meets the play ring, in plane coordinates.
        const ndc = new THREE.Vector2((inp.mouse.x / window.innerWidth) * 2 - 1, -(inp.mouse.y / window.innerHeight) * 2 + 1);
        this.raycaster.setFromCamera(ndc, this.camera);
        const { origin: o, direction: d } = this.raycaster.ray;
        const a = d.x * d.x + d.z * d.z;
        const b = 2 * (o.x * d.x + o.z * d.z);
        const c = o.x * o.x + o.z * o.z - RP * RP;
        const disc = b * b - 4 * a * c;
        if (a < 1e-9 || disc < 0) return;
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        if (t <= 0) return;
        const hx = o.x + d.x * t;
        const hz = o.z + d.z * t;
        const sledS = this.sledPos().x;
        const hs = sledS + angDiff(Math.atan2(hx, hz), sledS / RP) * RP;
        const origin = this.throwOrigin();
        const lx = hs - origin.x;
        const ly = o.y + d.y * t - origin.y;
        this.aim.a = clamp(Math.atan2(lx, ly), -AIM_HALF_FAN, AIM_HALF_FAN);
        this.aim.power = clamp(Math.hypot(lx, ly) * 0.75, POWER_MIN, POWER_MAX);
    }

    simulate(pos, vel, chute = false, steps = 300, stride = 3) {
        const p = pos.clone();
        const v = vel.clone();
        const pts = [];
        const dt = 1 / 60;
        for (let i = 0; i < steps; i++) {
            this.stepPresent(p, v, chute, dt);
            if (i % stride === 0) pts.push(p.clone());
            const house = this.houseAt(p.x, p.y);
            if (house) return { pts, hit: 'house', house, at: p };
            if (p.y < 0.3) return { pts, hit: 'ground', at: p };
        }
        return { pts, hit: null, at: p };
    }

    stepPresent(p, v, chute, dt) {
        v.y -= GRAVITY * (chute ? 0.35 : 1) * dt;
        if (chute) {
            const k = Math.exp(-1.6 * dt);
            v.x *= k; v.y *= k;
        }
        p.x += v.x * dt;
        p.y += v.y * dt;
    }

    houseAt(s, y) {
        if (y > 10) return null;
        for (const h of this.houses) {
            const ds = wrapDs(s, h.s);
            if (Math.abs(ds) > 4.5) continue;
            const top = h.def.heights.get(Math.round(ds / HOUSE_SCALE));
            if (top !== undefined && y / HOUSE_SCALE < top) return h;
        }
        return null;
    }

    // the chimney's plane position, near a given around-the-ring position (handles the wrap)
    updateAimLine() {
        if (!(this.phase === 'play' || this.phase === 'boss') || this.gifts <= 0) {
            this.dots.count = 0;
            return;
        }
        const origin = this.throwOrigin();
        const sim = this.simulate(origin, this.sledVel().addScaledVector(this.aimDir(), this.aim.power));
        let color = 0xdfe7ff;
        if (sim.hit === 'house') color = sim.house.lit ? 0xffd54f : 0x4dff88;
        else if (sim.hit === 'ground') color = 0xff7a7a;
        const m = new THREE.Matrix4();
        const w = new THREE.Vector3();
        const n = Math.min(this.dotCap - 4, sim.pts.length);
        for (let i = 0; i < n; i++) {
            const sc = 0.6 + 0.4 * (((i / 3 - this.time * 4) % 1 + 1) % 1);
            m.makeScale(sc, sc, sc).setPosition(toWorld(sim.pts[i], w));
            this.dots.setMatrixAt(i, m);
            this.dots.setColorAt(i, _c.setHex(color));
        }
        let k = n;
        if (sim.hit) {
            const at = sim.hit === 'house' ? this.chimneyNear(sim.house, sim.at.x) : sim.at;
            const big = 1.3 + ((this.time * 8) % 1) * 0.5;
            for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
                m.makeScale(big * 0.5, big * 0.5, big * 0.5).setPosition(toWorld(new THREE.Vector3(at.x + dx * big * 0.6, at.y + dy * big * 0.6, 0.5), w));
                this.dots.setMatrixAt(k, m);
                this.dots.setColorAt(k, _c.setHex(color));
                k++;
            }
        }
        this.dots.count = k;
        this.dots.instanceMatrix.needsUpdate = true;
        this.dots.instanceColor.needsUpdate = true;
    }

    handleActions(dt) {
        const inp = this.input;
        const pickSlot = inp.slotPick();
        if (pickSlot >= 0) this.selectSlot(pickSlot);
        const step = inp.slotStep();
        if (step) this.selectSlot(this.slot + step);
        this.throwCooldown -= dt;
        this.fireCooldown -= dt;
        if (this.sled.stun > 0) return;
        if (inp.throwPressed()) this.throwPresent();
        if (inp.chutePressed()) this.deployChute();
        if (inp.firing() && this.fireCooldown <= 0) this.fire();
    }

    makePresent(pos, vel) {
        const ci = Math.floor(Math.random() * PRESENT_COLORS.length);
        const mesh = new THREE.Mesh(this.geo.presents[ci], this.matVox);
        placeMesh(mesh, pos);
        this.scene.add(mesh);
        const p = { mesh, pos: pos.clone(), vel: vel.clone(), ci, chute: null, carriedBy: null, rescued: false, age: 0, rot: new THREE.Vector3(), spin: new THREE.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6)) };
        this.presents.push(p);
        return p;
    }

    throwPresent() {
        if (this.gifts <= 0 || this.throwCooldown > 0) return;
        this.throwCooldown = 0.3;
        this.gifts--;
        this.lastThrown = this.makePresent(this.throwOrigin(), this.sledVel().addScaledVector(this.aimDir(), this.aim.power));
        this.sfx.throw();
    }

    deployChute() {
        const p = this.lastThrown;
        if (!p || p.chute || p.carriedBy || !this.presents.includes(p)) return;
        p.chute = new THREE.Mesh(this.geo.parachute, this.matVox);
        p.chute.scale.setScalar(0.2);
        this.scene.add(p.chute);
        this.sfx.chute();
        this.popup(p.pos, 'PARACHUTE!', '#ff8a80', 0.8);
    }

    updatePresents(dt) {
        const sp = this.sledPos();
        let beamTo = null;
        for (let i = this.presents.length - 1; i >= 0; i--) {
            const p = this.presents[i];
            p.age += dt;
            if (p.carriedBy) {
                p.pos.copy(p.carriedBy.pos).add(new THREE.Vector3(0, -2.4, 0));
                p.rot.y += dt * 2;
                placeMesh(p.mesh, p.pos, 0, p.rot.y);
                if (p.chute) p.chute.visible = false;
                continue;
            }
            // Presents knocked loose from a UFO can be caught again: fly close and the sled's
            // tractor beam pulls them in.
            let pulling = false;
            if (p.noCatch > 0) p.noCatch -= dt;
            if (p.rescued && this.isPlaying() && !(p.noCatch > 0)) {
                const dx = wrapDs(sp.x, p.pos.x);
                const dy = sp.y - p.pos.y;
                const d = Math.hypot(dx, dy);
                // Fly close, or straight over it (even when it's lying in the snow), and the
                // sled's tractor beam hauls it up.
                if (d < 22 || (Math.abs(dx) < 12 && dy > 0)) {
                    pulling = true;
                    if (p.landed) {
                        p.landed = false;
                        if (p.chute) { this.scene.remove(p.chute); p.chute = null; }
                    }
                    p.vel.lerp(new THREE.Vector3(dx, dy, 0).normalize().multiplyScalar(42), Math.min(1, dt * 6));
                    beamTo = p.pos;
                    this.sfx.beamHum && this.sfx.beamHum();
                }
                if (d < 3) {
                    this.gifts++;
                    this.stageCaught++;
                    this.popup(sp, '+1 PRESENT CAUGHT', '#80d8ff', 1.1);
                    this.particles.burst(p.pos, this.presentColors[p.ci], 14, 6, 0.4, 0.6, 0);
                    this.sfx.catch();
                    this.removePresent(i);
                    continue;
                }
            }
            if (p.landed) {
                // resting in the snow, waiting to be picked up
                p.groundTime += dt;
                p.rot.y += dt * 1.5;
                placeMesh(p.mesh, p.pos.clone().add(new THREE.Vector3(0, 0.25 * Math.abs(Math.sin(this.time * 4)), 0)), 0, p.rot.y);
                if (Math.random() < dt * 8) this.particles.spawn({ pos: p.pos.clone().add(new THREE.Vector3(rand(-0.6, 0.6), 0.8, 0)), vel: new THREE.Vector3(0, rand(3, 6), 0), color: 0x80d8ff, size: 0.3, life: 0.6, grav: 0 });
                if (p.groundTime > 25) {
                    this.particles.burst(p.pos, this.presentColors[p.ci], 18, 8, 0.4, 1.2);
                    this.popup(p.pos, 'LOST', '#ff8a80', 0.9);
                    this.removePresent(i);
                }
                continue;
            }
            if (pulling) {
                p.pos.addScaledVector(p.vel, dt);
                p.pos.z += -p.pos.z * Math.min(1, dt * 4);
            } else this.stepPresent(p.pos, p.vel, !!p.chute, dt);
            if (p.chute) {
                const sway = Math.sin(this.time * 3) * 0.15;
                placeMesh(p.mesh, p.pos, sway);
                p.chute.visible = true;
                p.chute.scale.setScalar(Math.min(1, p.chute.scale.x + dt * 4));
                placeMesh(p.chute, p.pos.clone().add(new THREE.Vector3(0, 0.7, 0)), sway);
            } else {
                p.rot.addScaledVector(p.spin, dt);
                placeMesh(p.mesh, p.pos, p.rot.z, p.rot.y, p.rot.x);
            }
            const house = this.houseAt(p.pos.x, p.pos.y);
            if (house) {
                this.deliver(p, house);
                this.removePresent(i);
                continue;
            }
            if (p.pos.y < 0.3 && p.rescued) {
                // a rescued present survives the fall: it sits glowing in the snow for a while
                p.pos.y = 0.6;
                p.vel.set(0, 0, 0);
                p.landed = true;
                p.groundTime = 0;
                if (p.chute) { this.scene.remove(p.chute); p.chute = null; }
                this.popup(p.pos, 'FLY OVER IT TO BEAM IT UP', '#80d8ff', 1.2);
                continue;
            }
            if (p.pos.y < 0.3) {
                this.particles.burst(p.pos, this.presentColors[p.ci], 22, 12, 0.5, 1.6);
                this.particles.burst(p.pos, [0xffffff, 0xe3eefc], 10, 8, 0.4, 1);
                this.popup(p.pos, 'MISSED', '#ff8a80', 0.9);
                this.streak = 0;
                this.sfx.miss();
                this.removePresent(i);
                continue;
            }
            if (p.pos.y > TOP_Y + 120) this.removePresent(i);
        }
        if (beamTo) this.showBeamMesh(this.tractor, sp, beamTo, 1);
        else this.tractor.visible = false;
        this.sfx.setBeam(beamTo ? 0.14 : 0);
    }

    // Stretch a beam box between two plane points.
    removePresent(i) {
        const p = this.presents[i];
        this.scene.remove(p.mesh);
        if (p.chute) this.scene.remove(p.chute);
        this.presents.splice(i, 1);
        if (this.lastThrown === p) this.lastThrown = null;
    }

    deliver(p, house) {
        const wasLit = house.lit;
        const chim = this.chimneyNear(house, p.pos.x);
        const bullseye = Math.abs(p.pos.x - chim.x) < 1.0;
        let pts;
        let label;
        if (wasLit) {
            pts = 25;
            label = '+25 EXTRA CHEER';
            house.steal = 0;
        } else {
            this.streak++;
            const mult = 1 + Math.min(4, this.streak - 1) * 0.25;
            pts = Math.round(100 * mult);
            label = '+' + pts;
            if (bullseye) { pts += 50; label += ' CHIMNEY!'; }
            if (p.chute) { pts += 50; label += ' SOFT LANDING'; }
            this.stageDelivered++;
            this.totalDelivered++;
        }
        this.score += pts;
        // The present comes apart into its voxels, which pour into the chimney.
        const colors = this.presentColors[p.ci];
        const to = chim.clone().add(new THREE.Vector3(0, 0.3, 0));
        const ctrl = p.pos.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 5, 0));
        let left = colors.length;
        this.streams++;
        colors.forEach((c, i) => {
            const from = p.pos.clone().add(new THREE.Vector3(rand(-0.8, 0.8), rand(-0.8, 0.8), rand(-0.8, 0.8)));
            this.particles.spawn({
                mode: 'stream', pos: from, from, ctrl: ctrl.clone().add(new THREE.Vector3(rand(-1.2, 1.2), rand(-1.2, 1.2), rand(-1, 1))), to,
                color: c, size: 0.45, life: 0.7, delay: i * 0.02,
                onArrive: () => {
                    left--;
                    if (left === 0) {
                        this.streams--;
                        if (!wasLit) {
                            this.lightHouse(house, true);
                            this.particles.burst(to, this.theme.bulbs, 24, 8, 0.4, 1.4, 0.3);
                        }
                        this.sfx.deliver();
                    }
                }
            });
        });
        this.popup(house.top.clone().setX(chim.x), label, wasLit ? '#ffd54f' : '#7dffa8', 1.4);
        this.sfx.select();
    }

    fire() {
        const w = WEAPONS[this.weapon];
        this.fireCooldown = 1 / w.rate;
        const dir = this.gunDir.clone();
        const sfw = this.sledFrame ? this.sledFrame.fwd : new THREE.Vector3(1, 0, 0);
        const origin = this.sledPos().addScaledVector(sfw, 1.6).add(new THREE.Vector3(0, 1.3, 0)).addScaledVector(dir, 1.5);
        origin.z = 0; // every shot flies on the same plane as the UFOs
        const base = this.sledVel().multiplyScalar(0.5);
        base.z = 0;
        const shoot = (angle) => {
            const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), angle);
            const mesh = new THREE.Mesh(this.geo.projectiles[this.weapon], this.matVox);
            this.scene.add(mesh);
            this.shots.push({ mesh, pos: origin.clone(), vel: d.multiplyScalar(w.speed).add(base), type: this.weapon, w, age: 0, hit: new Set(), spin: 0 });
        };
        if (w.spread) w.spread.forEach(shoot);
        else shoot(0);
        if (w.ammo) {
            this.weaponLeft--;
            if (this.weaponLeft <= 0) this.setWeapon('snowball');
        }
        this.sfx.shoot();
    }

    // Three weapon slots. The selected slot is what fires; picking up a cookie loads its weapon
    // into the selected slot; a slot that runs dry falls back to the trusty snowball cannon.
    // Timed weapons only burn time while selected, so they can be saved for later.
    resetSlots() {
        this.slots = Array.from({ length: SLOT_COUNT }, () => ({ id: 'snowball', left: 0, max: 0 }));
        this.slot = 0;
        this.loadSlot();
    }

    loadSlot() {
        const sl = this.slots[this.slot];
        this.weapon = sl.id;
        this.weaponLeft = sl.left;
        this.weaponMax = sl.max;
        this.slotsKey = null;
    }

    saveSlot() {
        const sl = this.slots[this.slot];
        sl.id = this.weapon;
        sl.left = this.weaponLeft;
        sl.max = this.weaponMax;
    }

    selectSlot(i) {
        i = ((i % SLOT_COUNT) + SLOT_COUNT) % SLOT_COUNT;
        if (i === this.slot) return;
        this.saveSlot();
        this.slot = i;
        this.loadSlot();
        this.sfx.select();
        this.slotFlash = 0.35;
    }

    // A cookie's weapon goes into an empty slot (the selected one if it's empty), and only
    // replaces the selected weapon when every slot is already full.
    pickupWeapon(id) {
        this.saveSlot();
        let target = this.slots[this.slot].id === 'snowball' ? this.slot : this.slots.findIndex((sl) => sl.id === 'snowball');
        const replaced = target < 0 ? this.weapon : null;
        if (target < 0) target = this.slot;
        const w = WEAPONS[id];
        const sl = this.slots[target];
        sl.id = id;
        sl.left = w.ammo || w.duration || 0;
        sl.max = sl.left;
        if (target === this.slot) this.loadSlot();
        this.slotsKey = null;
        return { slot: target, replaced };
    }

    setWeapon(id) {
        this.weapon = id;
        const w = WEAPONS[id];
        this.weaponLeft = w.ammo || w.duration || 0;
        this.weaponMax = this.weaponLeft;
        if (this.slots) this.saveSlot();
        this.slotsKey = null;
    }

    // Everything a player shot can hit: UFOs, boss parts and frost orbs.
    targets() {
        const list = [];
        for (const u of this.ufos) if (!u.dead) list.push({ pos: u.pos, r: 3, hit: (d) => this.damageUfo(u, d), ref: u });
        const b = this.boss;
        if (b && !b.dying) {
            for (const part of b.parts) list.push({ pos: part.pos, r: part.r, hit: (d) => this.damageBoss(d * (part.mult || 1), part.pos), ref: part });
            for (const o of b.orbs || []) if (o.hp > 0) list.push({ pos: o.pos, r: 2, hit: (d) => this.damageOrb(o, d), ref: o });
        }
        return list;
    }

    updateShots(dt) {
        if (WEAPONS[this.weapon].duration && this.isPlaying()) {
            this.weaponLeft -= dt;
            if (this.weaponLeft <= 0) this.setWeapon('snowball');
        }
        const targets = this.targets();
        for (let i = this.shots.length - 1; i >= 0; i--) {
            const s = this.shots[i];
            s.age += dt;
            if (s.w.grav) s.vel.y -= s.w.grav * dt;
            if (s.w.homing && targets.length) {
                let best = null;
                let bd = 70;
                for (const t of targets) {
                    const d = planeDist(t.pos, s.pos);
                    if (d < bd) { bd = d; best = t; }
                }
                if (best) s.vel.lerp(best.pos.clone().sub(s.pos).normalize().multiplyScalar(s.w.speed), Math.min(1, dt * 4));
            }
            s.pos.addScaledVector(s.vel, dt);
            s.spin += dt * 10;
            if (s.type === 'jingle') placeMesh(s.mesh, s.pos, 0, s.spin);
            else placeMesh(s.mesh, s.pos, Math.atan2(s.vel.y, s.vel.x));
            if (Math.random() < 0.4) {
                this.particles.spawn({ pos: s.pos, vel: new THREE.Vector3(rand(-1, 1), rand(-1, 1), 0), color: s.type === 'icicle' ? 0x9be7ff : 0xffffff, size: 0.22, life: 0.3, grav: 0 });
            }
            let dead = s.age > s.w.life;
            for (const t of targets) {
                if (s.hit.has(t.ref)) continue;
                if (planeDist(t.pos, s.pos) < t.r + (s.w.pierce ? 0.5 : 1)) {
                    if (s.w.blast || s.w.ring) { dead = true; break; }
                    s.hit.add(t.ref);
                    t.hit(s.w.dmg);
                    if (!s.w.pierce) { dead = true; break; }
                }
            }
            if (!dead && (s.pos.y < 0.5 || this.houseAt(s.pos.x, s.pos.y))) dead = true;
            if (dead) {
                if (s.w.blast) this.blast(s.pos, s.w.blast, s.w.dmg, [0xd62839, 0xf2c230, 0xffffff]);
                else if (s.w.ring) this.ring(s.pos, s.w.ring, s.w.dmg);
                else this.particles.burst(s.pos, s.type === 'candycane' ? [0xe53935, 0xffffff] : [0xffffff, 0xdbe9ff], 6, 7, 0.3, 0.6, 0.4);
                this.scene.remove(s.mesh);
                this.shots.splice(i, 1);
            }
        }
    }

    areaHit(pos, radius, dmg) {
        for (const t of this.targets()) {
            if (planeDist(t.pos, pos) < radius + t.r * 0.5) t.hit(dmg);
        }
    }

    blast(pos, radius, dmg, colors) {
        this.particles.burst(pos, colors, 60, 22, 0.7, 1.2, 0.3);
        this.flash(pos, 0xffa040, 5, 0.45);
        this.sfx.boom();
        this.areaHit(pos, radius, dmg);
    }

    ring(pos, radius, dmg) {
        for (let i = 0; i < 36; i++) {
            const a = (i / 36) * TAU;
            this.particles.spawn({ pos, vel: new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(radius * 2.4), color: i % 2 ? 0xf2c230 : 0xffffff, size: 0.5, life: 0.45, grav: 0, drag: 2 });
        }
        this.sfx.tone(1568, 0.3, 'triangle', 0.3);
        this.sfx.tone(2093, 0.3, 'triangle', 0.2, null, 0.05);
        this.areaHit(pos, radius, dmg);
    }

    // ----- UFOs --------------------------------------------------------------------------------

    spawnUfos(dt) {
        const n = this.stageNum;
        this.ufoTimer -= dt;
        this.cookieUfoTimer -= dt;
        if (this.cookieUfoTimer <= 0 && !this.ufos.some((u) => u.type === 'cookie')) {
            this.cookieUfoTimer = rand(16, 26);
            this.spawnUfo('cookie');
        }
        if (this.ufoTimer > 0 || this.ufos.length >= 2 + n) return;
        this.ufoTimer = Math.max(2.2, 7.5 - n * 0.8) * rand(0.7, 1.3);
        const anyLit = this.houses.some((h) => h.lit && !h.thiefBound);
        this.spawnUfo(anyLit && Math.random() < 0.45 ? 'thief' : 'snatcher');
    }

    spawnUfo(type, at = null) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const pos = at ? at.clone() : new THREE.Vector3(this.sledPos().x + side * rand(30, 55), TOP_Y + 14, 0);
        const mesh = new THREE.Mesh(this.geo.ufo[type], this.matVox);
        placeMesh(mesh, pos);
        this.scene.add(mesh);
        const extra = Math.floor((this.stageNum - 1) / 2);
        const u = {
            type, mesh, pos, vel: new THREE.Vector3(), hp: (type === 'snatcher' ? 1 : 2) + extra,
            speed: (type === 'cookie' ? 10 : 13) + this.stageNum * 1.2, state: 'hunt', carry: null, target: null,
            age: 0, wobble: rand(0, TAU), dir: -side, beam: null, flash: 0, stealFx: 0
        };
        if (type === 'cookie') u.cruiseY = rand(SLED_MIN_Y + 4, SLED_MAX_Y + 4);
        this.ufos.push(u);
        if (this.isPlaying()) this.sfx.ufoArrive();
        return u;
    }

    damageUfo(u, dmg) {
        if (u.dead) return;
        u.hp -= dmg;
        u.flash = 0.12;
        if (u.hp <= 0) this.killUfo(u);
        else {
            this.particles.burst(u.pos, [0xb8c4d0, 0xffffff], 6, 6, 0.35, 0.5, 0.3);
            this.sfx.hit();
        }
    }

    killUfo(u) {
        if (u.dead) return;
        u.dead = true;
        const pts = u.type === 'thief' ? 150 : u.type === 'cookie' ? 120 : 75;
        this.score += pts;
        this.stageUfos++;
        this.totalUfos++;
        this.popup(u.pos, '+' + pts, '#80d8ff', 1);
        this.particles.burst(u.pos, this.ufoColors, 60, 18, 0.6, 1.8, 0.8);
        this.particles.burst(u.pos, [0xffd54f, 0xff7043, 0xff3d00, 0xffffff], 36, 24, 0.5, 0.8, 0.2);
        this.flash(u.pos, 0xff9a40, 4, 0.4);
        this.sfx.boom();
        if (u.carry) {
            // The present drops free: catch it with the sled to throw it again.
            const p = u.carry;
            p.carriedBy = null;
            p.rescued = true;
            p.vel.copy(u.vel).multiplyScalar(0.2);
            p.vel.y = Math.max(p.vel.y, 4);
            u.carry = null;
            // a little parachute pops so it drifts down slowly enough to catch
            p.chute = new THREE.Mesh(this.geo.parachute, this.matVox);
            p.chute.scale.setScalar(0.2);
            this.scene.add(p.chute);
            this.popup(p.pos, 'PRESENT DROPPED! CATCH IT!', '#80d8ff', 1.4);
        }
        if (u.stolenFrom && !u.stolenFrom.lit) {
            // shooting a thief that got away with the lights sends them back home
            const h = u.stolenFrom;
            const from = u.pos.clone();
            const to = this.chimneyNear(h, u.pos.x);
            for (let k = 0; k < 24; k++) {
                this.particles.spawn({ mode: 'stream', pos: from, from, ctrl: from.clone().lerp(to, 0.5).add(new THREE.Vector3(rand(-4, 4), rand(2, 6), 0)), toFn: () => to, color: pick(this.theme.bulbs), size: 0.4, life: 0.7 + k * 0.02 });
            }
            setTimeout(() => { if (this.active && !h.lit && this.houses.includes(h)) this.lightHouse(h, true); }, 800);
            this.popup(from, 'LIGHTS RETURNED!', '#ffe082', 1.3);
        }
        if (u.type === 'cookie' || Math.random() < 0.12) this.dropCookie(u.pos);
        this.removeUfo(u);
    }

    removeUfo(u) {
        this.scene.remove(u.mesh);
        if (u.beam) this.scene.remove(u.beam);
        if (u.target && u.target.thiefBound === u) u.target.thiefBound = null;
        const i = this.ufos.indexOf(u);
        if (i >= 0) this.ufos.splice(i, 1);
    }

    updateUfoSound() {
        // one shared warble that swells as saucers get near the middle of the screen
        let near = Infinity;
        let count = 0;
        let stealing = false;
        for (const u of this.ufos) {
            if (u.dead) continue;
            count++;
            near = Math.min(near, planeDist(u.pos, new THREE.Vector3(this.cam.s, u.pos.y, 0)));
            if (u.beam && u.beam.visible) stealing = true;
        }
        const b = this.boss && !this.boss.dying ? this.boss : null;
        if (b) { near = Math.min(near, Math.abs(wrapDs(b.s, this.cam.s)) * 0.6); count += 2; }
        const lvl = !this.isPlaying() || !count ? 0 : clamp(1 - near / 95, 0, 1) * 0.1 * Math.sqrt(Math.min(count, 4));
        this.sfx.setUfo(lvl, b ? 0.55 : 1);
        this.sfx.setSteal(stealing && this.isPlaying() ? 0.07 : 0);
    }

    updateUfos(dt) {
        this.updateUfoSound();
        const sledPos = this.sledPos();
        for (const u of [...this.ufos]) {
            u.age += dt;
            u.flash -= dt;
            let goal = null;
            let speed = u.speed;
            if (!this.isPlaying() && u.state !== 'flee') u.state = 'flee';
            if (u.state === 'flee') {
                if (u.target && u.target.thiefBound === u) u.target.thiefBound = null;
                // climb away slowly enough that a quick shot can still bring it down
                goal = u.pos.clone().add(new THREE.Vector3(u.dir * 30, 40, 0));
                speed = u.speed * (u.carry || u.stolenFrom ? 0.6 : 1.1);
                if (u.pos.y > TOP_Y + 40) {
                    if (u.carry) {
                        this.scene.remove(u.carry.mesh);
                        if (u.carry.chute) this.scene.remove(u.carry.chute);
                        const idx = this.presents.indexOf(u.carry);
                        if (idx >= 0) this.presents.splice(idx, 1);
                        this.streak = 0;
                    }
                    this.removeUfo(u);
                    continue;
                }
            } else if (u.type === 'snatcher') {
                let best = null;
                let bd = 60;
                for (const p of this.presents) {
                    if (p.carriedBy) continue;
                    const d = p.pos.distanceTo(u.pos);
                    if (d < bd) { bd = d; best = p; }
                }
                if (best) {
                    goal = best.pos.clone().add(new THREE.Vector3(0, 2.2, 0));
                    if (bd < 3) {
                        best.carriedBy = u;
                        best.rescued = false;
                        u.carry = best;
                        u.state = 'flee';
                        this.popup(best.pos, 'GRABBED!', '#ff8a80', 1);
                        this.sfx.steal();
                    }
                } else if (this.gifts > 0) {
                    goal = sledPos.clone().add(new THREE.Vector3(0, 3, 0));
                    if (planeDist(u.pos, sledPos) < 5) {
                        // Raid the sack: the UFO flies off with a real present you can shoot loose.
                        this.gifts--;
                        this.streak = 0;
                        const p = this.makePresent(u.pos, new THREE.Vector3());
                        p.carriedBy = u;
                        u.carry = p;
                        u.state = 'flee';
                        this.popup(sledPos, '-1 PRESENT! SHOOT IT DOWN!', '#ff5252', 1.3);
                        this.sfx.steal();
                    }
                } else {
                    u.state = 'flee';
                }
            } else if (u.type === 'thief') {
                if (!u.target || !u.target.lit) {
                    if (u.target && u.target.thiefBound === u) u.target.thiefBound = null;
                    u.target = null;
                    let best = null;
                    let bd = Infinity;
                    for (const h of this.houses) {
                        if (!h.lit || (h.thiefBound && h.thiefBound !== u)) continue;
                        const d = Math.abs(wrapDs(h.s, u.pos.x));
                        if (d < bd) { bd = d; best = h; }
                    }
                    if (best) { u.target = best; best.thiefBound = u; }
                }
                if (u.target) {
                    const hover = this.chimneyNear(u.target, u.pos.x).add(new THREE.Vector3(0, 9, 0));
                    goal = hover;
                    if (u.pos.distanceTo(hover) < 2.5) {
                        speed = 3;
                        if (this.stealTick(u, u.target, dt, 4)) u.state = 'flee';
                    } else {
                        this.hideBeam(u);
                    }
                } else {
                    goal = new THREE.Vector3(u.pos.x + 4 * u.dir, SLED_MAX_Y + 8, 0);
                    if (u.age > 18) u.state = 'flee';
                }
            } else if (u.type === 'cookie') {
                goal = new THREE.Vector3(u.pos.x + 9 * u.dir, u.cruiseY + Math.sin(u.age * 1.5) * 4, 0);
                if (u.age > 16) u.state = 'flee';
            }
            if (u.state === 'flee') this.hideBeam(u);
            if (goal) {
                const want = goal.sub(u.pos);
                const d = want.length();
                if (d > 0.001) want.multiplyScalar(Math.min(speed, d * 3) / d);
                u.vel.lerp(want, Math.min(1, dt * 3));
            }
            u.pos.addScaledVector(u.vel, dt);
            if (u.pos.y < 12) u.pos.y = 12;
            // Hostile saucers charge up (glowing red) and fire at the sled; flying into one hurts.
            if (this.isPlaying() && u.type !== 'cookie' && u.state !== 'flee') {
                const dsx = Math.abs(wrapDs(u.pos.x, sledPos.x));
                if (u.fireT === undefined) u.fireT = rand(2.5, 5);
                if (dsx < 60) u.fireT -= dt;
                if (u.fireT < 0.7 && !u.charging) { u.charging = true; this.sfx.charge(); }
                if (u.charging) {
                    this.particles.spawn({ pos: u.pos.clone().add(new THREE.Vector3(rand(-1.5, 1.5), -1.5, 0)), vel: new THREE.Vector3(0, -2, 0), color: 0xff3030, size: 0.35, life: 0.25, grav: 0 });
                }
                if (u.fireT <= 0) {
                    u.charging = false;
                    u.fireT = rand(3.2, 5.5) - Math.min(1.5, this.stageNum * 0.25);
                    const aim = new THREE.Vector3(wrapDs(sledPos.x, u.pos.x), sledPos.y - u.pos.y, 0);
                    this.enemyFire(u.pos.clone().add(new THREE.Vector3(0, -1.5, 0)), aim, 18 + this.stageNum * 2, 0xff4040);
                }
                if (planeDist(u.pos, sledPos) < 4) { this.sledHit(u.pos); this.damageUfo(u, 2); }
            }
            const draw = u.pos.clone().add(new THREE.Vector3(0, Math.sin(u.age * 4 + u.wobble) * 0.3, 0));
            placeMesh(u.mesh, draw, clamp(-u.vel.x * 0.02, -0.4, 0.4), u.age * 2.5, 0.25);
            u.mesh.visible = !(u.flash > 0 && Math.floor(u.flash * 40) % 2 === 0);
        }
    }

    stealTick(thief, house, dt, seconds) {
        house.steal += dt;
        this.showBeam(thief, house);
        thief.stealFx = (thief.stealFx || 0) - dt;
        if (thief.stealFx <= 0) {
            thief.stealFx = 0.07;
            const from = this.chimneyNear(house, thief.pos.x);
            const tgt = thief.pos;
            this.particles.spawn({ mode: 'stream', pos: from, from, ctrl: from.clone().lerp(tgt, 0.5).add(new THREE.Vector3(rand(-2, 2), 0, rand(-1, 1))), toFn: () => tgt, color: pick(this.theme.bulbs), size: 0.4, life: 0.6 });
        }
        if (house.steal > seconds) {
            this.lightHouse(house, false);
            thief.stolenFrom = house;
            this.popup(house.top.clone().setX(this.chimneyNear(house, thief.pos.x).x), 'LIGHTS STOLEN!', '#ff5252', 1.3);
            this.sfx.steal();
            if (house.thiefBound === thief) house.thiefBound = null;
            this.hideBeam(thief);
            return true;
        }
        return false;
    }

    showBeam(u, house) {
        if (!u.beam) {
            u.beam = new THREE.Mesh(this.beamGeo, this.beamMat);
            this.scene.add(u.beam);
        }
        this.showBeamMesh(u.beam, u.pos, this.chimneyNear(house, u.pos.x), u.beamWidth || 1);
    }

    hideBeam(u) {
        if (u.beam) u.beam.visible = false;
    }

    // ----- bosses ------------------------------------------------------------------------------

    checkPresentsDone(dt) {
        if (this.gifts > 0 || this.presents.some((p) => !p.carriedBy) || this.streams > 0) {
            this.endTimer = -1;
            return;
        }
        if (this.endTimer < 0) this.endTimer = 1.2;
        this.endTimer -= dt;
        if (this.endTimer <= 0) this.startBoss();
    }

    startBoss() {
        this.phase = 'bossIntro';
        this.phaseTime = 0;
        for (const u of this.ufos) u.state = 'flee';
        const theme = this.theme;
        this.banner(theme.bossName, 'Shoot it down before it steals the lights!', 3);
        this.sfx.alarm();
        this.sfx.playSong(theme.song, true);
        const hp = 50 + 20 * (this.stageNum - 1);
        const b = {
            type: theme.boss, hp, maxHp: hp, t: 0, s: this.sledPos().x + 40, y: TOP_Y + 30, pos: new THREE.Vector3(),
            shotT: 3, beamT: 7, spawnT: 6, swoopT: 8, swoop: 0, beamHouse: null, beamDamage: 0,
            meshes: [], parts: [], orbs: [], dying: 0, flash: 0, history: [], beamWidth: 2.2
        };
        const add = (g) => {
            const mesh = new THREE.Mesh(g, this.matVox);
            this.scene.add(mesh);
            b.meshes.push(mesh);
            return mesh;
        };
        const g = this.geo.boss;
        if (b.type === 'dragon') {
            b.head = add(g.dragonHead);
            b.parts.push({ pos: new THREE.Vector3(), r: 3.2, mult: 1.5, mesh: b.head });
            b.segments = [];
            for (let i = 0; i < 11; i++) {
                const part = { pos: new THREE.Vector3(), r: 2.2, mult: 0.7, mesh: add(g.dragonSeg[i % 2]) };
                b.segments.push(part);
                b.parts.push(part);
            }
        } else {
            b.body = add(g[b.type]);
            b.parts.push({ pos: new THREE.Vector3(), r: { mothership: 7, gator: 6, scorpion: 5.5, frost: 5.5 }[b.type], mult: 1, mesh: b.body });
        }
        if (b.type === 'frost') {
            for (let i = 0; i < 4; i++) b.orbs.push({ mesh: add(g.orb), pos: new THREE.Vector3(), hp: 3, respawn: 0, ang: (i / 4) * TAU });
        }
        const shotColor = { mothership: 0x5dff5d, gator: 0xff9f1c, dragon: 0xff5722, scorpion: 0x76ff03, frost: 0x9fe3ff }[b.type];
        if (!this.geo.bossShot[shotColor]) this.geo.bossShot[shotColor] = modelGeometry(makeBossShot(shotColor), { scale: 0.5, center: 'center' });
        b.shotGeo = this.geo.bossShot[shotColor];
        b.shotColor = shotColor;
        this.boss = b;
        this.ui.boss.style.display = 'block';
        this.ui.bossName.textContent = theme.bossName;
    }

    removeBoss() {
        const b = this.boss;
        if (!b) return;
        for (const m of b.meshes) this.scene.remove(m);
        if (b.beam) this.scene.remove(b.beam);
        if (b.beamHouse && b.beamHouse.thiefBound === b) b.beamHouse.thiefBound = null;
        this.boss = null;
        this.ui.boss.style.display = 'none';
    }

    damageBoss(dmg, at) {
        const b = this.boss;
        if (!b || b.dying || this.phase !== 'boss') return;
        b.hp -= dmg;
        b.flash = 0.1;
        if (b.beamHouse) b.beamDamage += dmg;
        this.particles.burst(at, [0xffffff, b.shotColor], 5, 6, 0.35, 0.5, 0.2);
        const before = (b.hp + dmg) / b.maxHp;
        const after = b.hp / b.maxHp;
        for (const mark of [0.75, 0.5, 0.25]) {
            if (before > mark && after <= mark) this.dropCookie(at);
        }
        if (b.hp <= 0) {
            b.dying = 1.8;
            this.hideBeam(b);
            if (b.beamHouse && b.beamHouse.thiefBound === b) b.beamHouse.thiefBound = null;
            b.beamHouse = null;
            this.sfx.boom();
        }
    }

    damageOrb(o, dmg) {
        o.hp -= dmg;
        if (o.hp <= 0) {
            o.respawn = 8;
            o.mesh.visible = false;
            this.particles.burst(o.pos, [0x9fe3ff, 0xffffff], 24, 12, 0.45, 0.8, 0.3);
            this.sfx.boom();
        }
    }

    bossFire(from, dir, speed = 22) {
        const b = this.boss;
        this.enemyFire(from, dir, speed, b.shotColor);
    }

    // Any hostile shot: a glowing plasma ball wrapped in a pulsing red danger halo.
    enemyFire(from, dir, speed, color) {
        if (!this.geo.bossShot[color]) this.geo.bossShot[color] = modelGeometry(makeBossShot(color), { scale: 0.5, center: 'center' });
        const mesh = new THREE.Mesh(this.geo.bossShot[color], this.matVox);
        mesh.userData.noShadow = true;
        this.scene.add(mesh);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff2a2a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        halo.scale.setScalar(5);
        this.scene.add(halo);
        mesh.userData.halo = halo;
        this.bossShots.push({ mesh, halo, pos: from.clone().setZ(0), vel: dir.clone().setZ(0).normalize().multiplyScalar(speed), life: 4.5, color, spin: 0 });
        this.sfx.enemyShot();
    }

    updateBoss(dt) {
        const b = this.boss;
        if (!b) return;
        b.t += dt;
        b.flash -= dt;
        const sp = this.sledPos();
        if (this.phase === 'bossIntro' && this.phaseTime > 2.2) {
            this.phase = 'boss';
            this.phaseTime = 0;
        }
        let targetS = sp.x + Math.sin(b.t * 0.6) * 18;
        let targetY = 40 + Math.sin(b.t * 1.3) * 3;
        if (b.type === 'gator') {
            b.swoopT -= dt;
            if (b.swoopT <= 0 && b.swoop <= 0) { b.swoop = 2.6; b.swoopT = rand(7, 10); this.sfx.alarm(); }
            if (b.swoop > 0) {
                b.swoop -= dt;
                const k = Math.sin((1 - b.swoop / 2.6) * Math.PI);
                targetS = sp.x;
                targetY = 40 - k * (40 - this.sled.y);
            }
        }
        if (b.type === 'dragon') {
            targetS = sp.x + Math.sin(b.t * 0.9) * 26;
            targetY = 30 + Math.sin(b.t * 1.7) * 13;
        }
        const speed = b.type === 'dragon' ? 90 : b.swoop > 0 ? 150 : 50;
        b.s += clamp(targetS - b.s, -speed * dt, speed * dt);
        b.y += (targetY - b.y) * Math.min(1, dt * (b.type === 'dragon' ? 2.5 : 1.5));
        b.pos.set(b.s, b.y, 0);
        const facing = sp.x >= b.s ? 0 : Math.PI;
        if (b.type === 'dragon') {
            b.history.unshift(b.pos.clone());
            if (b.history.length > 400) b.history.pop();
            b.parts[0].pos.copy(b.pos);
            const ahead = b.history[Math.min(4, b.history.length - 1)];
            const dir = b.pos.clone().sub(ahead);
            placeMesh(b.head, b.pos, dir.lengthSq() > 1e-4 ? Math.atan2(-dir.y, -dir.x) + Math.PI : 0);
            let hi = 0;
            let acc = 0;
            b.segments.forEach((seg, i) => {
                const want = (i + 1) * 3.2;
                while (hi < b.history.length - 1 && acc < want) {
                    acc += b.history[hi].distanceTo(b.history[hi + 1]);
                    hi++;
                }
                seg.pos.copy(b.history[hi]);
                placeMesh(seg.mesh, seg.pos.clone().setZ(Math.sin(b.t * 3 + i * 0.6) * 0.8), 0, b.t + i);
            });
        } else {
            b.parts[0].pos.copy(b.pos);
            const spin = b.type === 'mothership' || b.type === 'frost' ? b.t * 0.8 : facing;
            const roll = b.type === 'gator' || b.type === 'scorpion' ? Math.sin(b.t) * 0.1 : 0;
            placeMesh(b.body, b.pos, roll, spin, b.type === 'mothership' ? 0.3 : 0);
        }
        for (const o of b.orbs) {
            if (o.hp <= 0) {
                o.respawn -= dt;
                if (o.respawn <= 0) o.hp = 3;
            }
            o.ang += dt * 1.6;
            o.pos.copy(b.pos).add(new THREE.Vector3(Math.cos(o.ang) * 10, Math.sin(o.ang) * 10, 0));
            placeMesh(o.mesh, o.pos, 0, b.t * 3);
        }
        const blink = b.flash > 0 && Math.floor(b.flash * 50) % 2 === 0;
        for (const mesh of b.meshes) mesh.visible = !blink;
        for (const o of b.orbs) o.mesh.visible = o.hp > 0 && !blink;

        for (const part of b.parts) {
            if (planeDist(part.pos, sp) < part.r + 2) this.sledHit(part.pos);
        }

        if (b.dying > 0) {
            b.dying -= dt;
            if (Math.random() < 0.5) {
                const part = pick(b.parts);
                this.particles.burst(part.pos.clone().add(new THREE.Vector3(rand(-4, 4), rand(-4, 4), rand(-2, 2))), [0xffd54f, 0xff7043, 0xffffff, b.shotColor], 18, 16, 0.6, 0.9, 0.2);
                if (Math.random() < 0.3) this.sfx.boom();
            }
            if (b.dying <= 0) this.bossDefeated();
            return;
        }
        if (this.phase !== 'boss') return;

        const origin = b.parts[0].pos;
        b.shotT -= dt;
        if (b.shotT <= 0) {
            const toSled = sp.clone().sub(origin);
            if (b.type === 'mothership') {
                b.shotT = 1.6;
                this.bossFire(origin, toSled);
            } else if (b.type === 'gator') {
                b.shotT = 1.4;
                for (const a of [-0.25, 0, 0.25]) this.bossFire(origin, toSled.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), a), 20);
            } else if (b.type === 'dragon') {
                b.shotT = 1.1;
                this.bossFire(origin, toSled, 26);
            } else if (b.type === 'scorpion') {
                b.shotT = 2.2;
                for (let k = 0; k < 3; k++) setTimeout(() => { if (this.boss === b && !b.dying) this.bossFire(b.parts[0].pos, this.sledPos().sub(b.parts[0].pos), 32); }, k * 160);
            } else if (b.type === 'frost') {
                b.shotT = 3;
                for (let k = 0; k < 10; k++) {
                    const a = (k / 10) * TAU + b.t;
                    this.bossFire(origin, new THREE.Vector3(Math.cos(a), Math.sin(a), 0), 18);
                }
            }
        }
        if (b.type === 'mothership') {
            b.spawnT -= dt;
            if (b.spawnT <= 0 && this.ufos.length < 3) {
                b.spawnT = 8;
                this.spawnUfo('thief', origin);
            }
        }
        if (b.beamHouse) {
            if (b.beamDamage >= 8) {
                this.popup(b.beamHouse.top.clone().setX(this.chimneyNear(b.beamHouse, b.s).x), 'BEAM BROKEN!', '#7dffa8', 1);
                b.beamHouse.steal = 0;
                b.beamHouse.thiefBound = null;
                b.beamHouse = null;
                this.hideBeam(b);
            } else if (!b.beamHouse.lit || this.stealTick(b, b.beamHouse, dt, 3.2)) {
                b.beamHouse = null;
                this.hideBeam(b);
            }
        } else {
            b.beamT -= dt;
            if (b.beamT <= 0) {
                b.beamT = rand(8, 11);
                let best = null;
                let bd = 45;
                for (const h of this.houses) {
                    if (!h.lit || h.thiefBound) continue;
                    const d = Math.abs(wrapDs(h.s, b.s));
                    if (d < bd) { bd = d; best = h; }
                }
                if (best) {
                    b.beamHouse = best;
                    best.thiefBound = b;
                    b.beamDamage = 0;
                }
            }
        }
        if (b.t > BOSS_TIME) {
            this.popup(origin, 'IT GOT AWAY!', '#ff5252', 1.5);
            this.bossResult = 'escaped';
            this.removeBoss();
            this.endStage();
        }
    }

    bossDefeated() {
        const b = this.boss;
        const bonus = 1000 * this.stageNum;
        this.score += bonus;
        this.bossesBeaten++;
        for (const part of b.parts) {
            this.particles.burst(part.pos, [0xffd54f, 0xff7043, 0xffffff, b.shotColor], 40, 28, 0.8, 1.6, 0.4);
        }
        this.popup(b.pos, `BOSS DOWN! +${bonus}`, '#ffd54f', 2);
        this.sfx.boom();
        this.sfx.deliver();
        this.bossResult = 'defeated';
        this.bossBonus = bonus;
        this.removeBoss();
        this.endStage();
    }

    updateBossShots(dt) {
        const sp = this.sledPos();
        for (let i = this.bossShots.length - 1; i >= 0; i--) {
            const s = this.bossShots[i];
            s.life -= dt;
            s.pos.addScaledVector(s.vel, dt);
            s.spin += dt * 6;
            placeMesh(s.mesh, s.pos, 0, s.spin);
            if (s.halo) {
                toWorld(s.pos, s.halo.position);
                s.halo.scale.setScalar(4.5 + Math.sin(this.time * 20) * 1.2);
            }
            // incoming fire close by and heading our way sets off the danger warning
            const dx = wrapDs(sp.x, s.pos.x);
            const dy = sp.y - s.pos.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 22 && (dx * s.vel.x + dy * s.vel.y) > 0) this.danger = Math.max(this.danger || 0, 1 - dist / 22);
            let dead = s.life <= 0 || s.pos.y < 0.5;
            if (!dead && dist < 2.8) {
                this.sledHit(s.pos);
                dead = true;
            }
            if (dead) {
                this.particles.burst(s.pos, [s.color, 0xffffff], 8, 6, 0.35, 0.5, 0.3);
                this.scene.remove(s.mesh);
                if (s.halo) { this.scene.remove(s.halo); s.halo.material.dispose(); }
                this.bossShots.splice(i, 1);
            }
        }
    }

    sledHit(at) {
        const s = this.sled;
        if (s.invuln > 0 || !this.isPlaying()) return;
        s.invuln = 2;
        s.stun = 0.8;
        // A hit hurts: points, a present knocked out of the sack (catch it again!), a jolt.
        const penalty = 200 + 100 * this.stageNum;
        const loss = Math.min(this.score, penalty);
        this.score -= loss;
        this.streak = 0;
        this.hits = (this.hits || 0) + 1;
        this.stageHits = (this.stageHits || 0) + 1;
        const sp = this.sledPos();
        let lost = '';
        if (this.gifts > 0) {
            this.gifts--;
            const p = this.makePresent(sp.clone().add(new THREE.Vector3(0, 1, 0)), new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * rand(12, 18), 12, 0));
            p.rescued = true;
            p.noCatch = 1.6; // it has to tumble away before the beam can grab it back
            lost = ' & A PRESENT';
        }
        s.vy = -14;
        s.v *= 0.3;
        this.shake = 0.45;
        this.ui.hurt.classList.remove('ss-on');
        void this.ui.hurt.offsetWidth;
        this.ui.hurt.classList.add('ss-on');
        this.popup(sp, `HIT! -${loss}${lost}`, '#ff5252', 1.4);
        this.particles.burst(sp, [0xffffff, 0xff5252, 0xffd54f, 0x444444], 36, 14, 0.5, 0.8, 0.2);
        this.flash(sp, 0xff3030, 4, 0.35);
        this.sfx.hurt();
    }

    // ----- cookies (power-ups) ----------------------------------------------------------------

    dropCookie(pos) {
        const w = pick(POWERUPS);
        const look = WEAPON_LOOK[w];
        const mesh = new THREE.Mesh(this.geo.cookie, this.matVox);
        placeMesh(mesh, pos);
        this.scene.add(mesh);
        // a soft halo in the weapon's colour, plus a floating label naming what's inside
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: look.color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        halo.scale.setScalar(7);
        halo.userData.noShadow = true;
        this.scene.add(halo);
        const label = document.createElement('div');
        label.className = 'ss-cookie-tag';
        label.innerHTML = `<span>${look.icon}</span>${look.short}`;
        label.style.borderColor = hexCss(look.color);
        this.ui.pops.appendChild(label);
        this.cookies.push({ mesh, halo, label, w, pos: pos.clone().setZ(0), vel: new THREE.Vector3(0, 4, 0), age: 0, landed: 0 });
        this.popup(pos, 'COOKIE DROP!', hexCss(look.color), 1.2);
    }

    removeCookie(i) {
        const c = this.cookies[i];
        this.scene.remove(c.mesh);
        this.scene.remove(c.halo);
        c.halo.material.dispose();
        c.label.remove();
        this.cookies.splice(i, 1);
    }

    updateCookies(dt) {
        const sp = this.sledPos();
        for (let i = this.cookies.length - 1; i >= 0; i--) {
            const c = this.cookies[i];
            c.age += dt;
            const d = planeDist(c.pos, sp);
            if (d < 16 && this.isPlaying()) {
                c.vel.lerp(sp.clone().sub(c.pos).normalize().multiplyScalar(30), Math.min(1, dt * 5));
            } else if (c.pos.y > 1.5) {
                c.vel.y -= 6 * dt;
                c.vel.multiplyScalar(Math.exp(-0.8 * dt));
            } else {
                c.vel.set(0, 0, 0);
                c.landed += dt;
            }
            c.pos.addScaledVector(c.vel, dt);
            const bob = Math.sin(c.age * 3) * 0.3;
            const draw = c.pos.clone().add(new THREE.Vector3(0, bob, 0));
            placeMesh(c.mesh, draw, 0, c.age * 3);
            c.mesh.scale.setScalar(1.25 + Math.sin(c.age * 6) * 0.1);
            const color = WEAPON_LOOK[c.w].color;
            toWorld(draw, c.halo.position);
            const fade = c.landed > 4 ? 0.5 + 0.5 * Math.sin(c.age * 18) : 1;
            c.halo.material.opacity = (0.75 + 0.25 * Math.sin(c.age * 5)) * fade;
            c.halo.scale.setScalar(6.5 + Math.sin(c.age * 5) * 1.2);
            if (Math.random() < dt * 14) {
                this.particles.spawn({ pos: c.pos.clone().add(new THREE.Vector3(rand(-1.2, 1.2), rand(-1.2, 1.2), 0)), vel: new THREE.Vector3(rand(-1, 1), rand(1, 3), 0), color: Math.random() < 0.5 ? color : 0xffffff, size: 0.28, life: 0.5, grav: 0 });
            }
            const sc = toWorld(draw.clone().add(new THREE.Vector3(0, 3.2, 0)), new THREE.Vector3()).project(this.camera);
            c.label.style.left = ((sc.x + 1) / 2 * window.innerWidth) + 'px';
            c.label.style.top = ((1 - sc.y) / 2 * window.innerHeight) + 'px';
            c.label.style.display = sc.z < 1 && Math.abs(sc.x) < 1.1 ? '' : 'none';
            if (d < 4.5 && this.isPlaying()) {
                const w = c.w;
                const got = this.pickupWeapon(w);
                const replaced = got.replaced;
                this.slotFlash = 0.6;
                this.particles.burst(c.pos, [color, 0xffffff, ...this.cookieColors], 40, 12, 0.45, 1, 0.2);
                this.popup(c.pos, WEAPON_LOOK[w].icon + ' ' + WEAPONS[w].name.toUpperCase() + (replaced && replaced !== w ? ' (replaced ' + WEAPON_LOOK[replaced].short + ')' : ' → SLOT ' + (got.slot + 1)), hexCss(color), 1.8);
                this.flash(c.pos, color, 3, 0.35);
                this.sfx.cookie();
                this.removeCookie(i);
                continue;
            }
            if (c.landed > 8 || c.age > 30) {
                this.particles.burst(c.pos, this.cookieColors, 14, 5, 0.35, 0.8);
                this.removeCookie(i);
            }
        }
    }

    // The camera stays outside the ring looking in toward the snow globe, and turns around
    // the cylinder with the sled.
    updateCamera(dt, frozen) {
        const cam = this.cam;
        const sp = this.sledPos();
        const lead = clamp(this.sledVelocity.x * 0.35, -12, 12);
        const aspect = this.camera.aspect;
        // tablets (4:3) need to pull back to fit the street; extra-wide phones (20:9, 21:9) lose
        // height to the touch controls, so they back off a touch too
        const baseD = aspect < 1.3 ? 92 : aspect < 1.6 ? 78 : aspect > 2 ? 74 : 68;
        const bossy = this.phase === 'boss' || this.phase === 'bossIntro';
        let targetD = baseD + (bossy ? 10 : 0);
        let targetY = 22 + (bossy ? 3 : 0);
        if (this.phase === 'title') {
            // a slow, wide establishing shot that lets the team cross in front of the globe
            cam.s = sp.x - 16 + Math.sin(this.time * 0.11) * 8;
            cam.d = baseD + 24;
            cam.y = 40 + Math.sin(this.time * 0.17) * 5;
            frozen = true;
            targetD = cam.d;
            targetY = cam.y;
        } else if (this.phase === 'intro') {
            const p = clamp(this.phaseTime / 3.4, 0, 1);
            const e = p * p * (3 - 2 * p);
            targetD = 260 + (targetD - 260) * e;
            targetY = 200 + (targetY - 200) * e;
            cam.d = targetD;
            cam.y = targetY;
        }
        const k = frozen ? 0 : Math.min(1, dt * 3);
        cam.s += (sp.x + lead - cam.s) * (this.phase === 'outro' ? 0 : k);
        cam.d += (targetD - cam.d) * k;
        cam.y += (targetY - cam.y) * k;
        const th = cam.s / RP;
        const R = RP + cam.d;
        const pos = new THREE.Vector3(Math.sin(th) * R, cam.y, Math.cos(th) * R);
        if (this.shake > 0) {
            this.shake -= dt;
            const a = this.shake * 2.2;
            pos.add(new THREE.Vector3(rand(-a, a), rand(-a, a), rand(-a, a)));
        }
        this.camera.position.copy(pos);
        this.camera.up.set(0, 1, 0);
        const lookY = this.phase === 'intro' ? cam.y * 0.15 + 20 : this.phase === 'title' ? 30 : cam.y - 8;
        this.camera.lookAt(0, lookY, 0);
        this.scene.fog.near = cam.d + 40;
        this.scene.fog.far = cam.d + 340;
        // moon and aurora hang in the sky beyond the globe
        const fwd = new THREE.Vector3(-Math.sin(th), 0, -Math.cos(th));
        const right = new THREE.Vector3(Math.cos(th), 0, -Math.sin(th));
        this.moon.position.copy(pos).addScaledVector(fwd, 760).addScaledVector(right, -230).add(new THREE.Vector3(0, 300, 0));
        this.skyFrame = { pos, fwd, right };

    }

    updateDecor(dt) {
        const t = this.time;
        if (this.bulbs) {
            const pal = this.theme.bulbs;
            let any = false;
            for (const h of this.houses) {
                if (!h.lit) continue;
                any = true;
                const flicker = h.thiefBound && h.steal > 0 ? (Math.sin(t * 30) > 0 ? 1 : 0.2) : 1;
                for (let i = 0; i < h.bulbCount; i++) {
                    const tw = (0.75 + 0.25 * Math.sin(t * 6 + i * 1.7)) * flicker;
                    _c.setHex(pal[(i + Math.floor(t * 2.5)) % pal.length]).multiplyScalar(tw);
                    this.bulbs.setColorAt(h.bulbStart + i, _c);
                }
            }
            if (any) this.bulbs.instanceColor.needsUpdate = true;
        }
        const m = new THREE.Matrix4();
        // snow swirling inside the globe
        for (let i = 0; i < this.globeSnowCount; i++) {
            const f = this.globeFlakes[i];
            f.a += f.sp * dt;
            f.y -= f.fall * dt;
            if (f.y < GLOBE_BASE + 2) f.y = this.globeCenterY + GLOBE_R - 5;
            const maxR = Math.sqrt(Math.max(0, (GLOBE_R - 3) ** 2 - (f.y - this.globeCenterY) ** 2));
            const r = Math.min(f.r, maxR);
            m.makeTranslation(Math.sin(f.a) * r, f.y, Math.cos(f.a) * r);
            this.globeSnow.setMatrixAt(i, m);
        }
        this.globeSnow.instanceMatrix.needsUpdate = true;
        // weather in front of the ring
        const kind = this.theme.weather;
        const w = new THREE.Vector3();
        for (let i = 0; i < this.weather.count; i++) {
            const f = this.flakes[i];
            const p = f.p;
            let fall = 5;
            let wind = Math.sin(t + i) * 0.6;
            if (kind === 'blizzard') { fall = 9; wind = 7; }
            if (kind === 'petals') { fall = 2.5; wind = Math.sin(t * 1.5 + f.ph) * 3; }
            if (kind === 'sand') { fall = 1.5; wind = 12; }
            if (kind === 'fireflies') { fall = Math.sin(t * 0.8 + f.ph) * 1.5; wind = Math.cos(t * 0.6 + f.ph * 2) * 2; }
            p.y -= fall * dt;
            p.x += wind * dt;
            if (p.y < 0 || p.y > 70 || Math.abs(p.x - this.cam.s) > 85) {
                p.set(this.cam.s + rand(-85, 85), p.y < 0 ? rand(55, 68) : rand(2, 66), rand(-30, 25));
            }
            const sc = kind === 'fireflies' ? 0.6 + 0.4 * Math.sin(t * 5 + f.ph) : 1;
            m.makeScale(sc, sc, sc).setPosition(toWorld(p, w));
            this.weather.setMatrixAt(i, m);
        }
        this.weather.instanceMatrix.needsUpdate = true;
        if (this.aurora.visible && this.skyFrame) {
            const { pos, fwd, right } = this.skyFrame;
            for (let i = 0; i < this.auroraCount; i++) {
                const band = i % 3;
                const k = Math.floor(i / 3) / (this.auroraCount / 3);
                const p = pos.clone().addScaledVector(fwd, 620 + band * 30).addScaledVector(right, (k - 0.5) * 1100);
                p.y = 260 + band * 40 + Math.sin(k * 9 + t * 0.4 + band) * 30;
                m.makeScale(1, 3 + Math.sin(k * 20 + t) * 1.5, 1).setPosition(p);
                this.aurora.setMatrixAt(i, m);
                _c.setHSL(0.33 + band * 0.12 + Math.sin(k * 6 + t * 0.3) * 0.05, 0.9, 0.5);
                this.aurora.setColorAt(i, _c);
            }
            this.aurora.instanceMatrix.needsUpdate = true;
            this.aurora.instanceColor.needsUpdate = true;
        }
    }

    endStage() {
        this.sfx.stopLoops();
        this.sled.boosting = false;
        this.phase = 'outro';
        this.phaseTime = 0;
        this.sled.vy = 0;
        this.dots.count = 0;
        this.ui.boss.style.display = 'none';
        for (const s of this.bossShots) { this.scene.remove(s.mesh); if (s.halo) this.scene.remove(s.halo); }
        this.bossShots = [];
        const n = this.stageNum;
        const lit = this.houses.filter((h) => h.lit).length;
        const total = this.houses.length;
        const per = 250 + 50 * (n - 1);
        const litBonus = lit * per;
        const perfect = 0; // the full-street bonus is paid the moment the last home lights up
        const streetLine = this.streetBonus ? `<div><span>Full street lit bonus</span><span>+${this.streetBonus}</span></div>` : '';
        const hitsLine = this.stageHits ? `<div style="color:#ff8a80"><span>Hits taken</span><span>${this.stageHits}</span></div>` : '';
        this.score += litBonus + perfect;
        const need = Math.ceil(total * 0.5);
        const passed = lit >= need;
        const last = n >= THEMES.length;
        const bossLine = this.bossResult === 'defeated'
            ? `<div><span>${esc(this.theme.bossName)} defeated</span><span>+${this.bossBonus}</span></div>`
            : '<div><span>The boss got away</span><span>+0</span></div>';
        const body = `<div class="ss-tally">
<div><span>Houses lit</span><span>${lit} / ${total}</span></div>
<div><span>Lights bonus (${per} each)</span><span>+${litBonus}</span></div>
${perfect ? `<div><span>Whole town lit!</span><span>+${perfect}</span></div>` : ''}
${streetLine}
${bossLine}
${hitsLine}
<div><span>Presents delivered</span><span>${this.stageDelivered}</span></div>
<div><span>Presents caught back</span><span>${this.stageCaught}</span></div>
<div><span>UFOs downed</span><span>${this.stageUfos}</span></div>
<div style="margin-top:8px;font-size:20px;color:#ffd54f"><span>Score</span><span>${this.score}</span></div>
</div>
<p>${passed ? (last ? 'Every town is glowing. Christmas is saved!' : `Next stop: ${esc(THEMES[n].name)}.`) : `You needed ${need} houses lit to keep going.`}</p>`;
        // The results wait until the sled has blasted off screen.
        this.pendingEnd = () => {
            if (!this.active) return;
            if (passed && last) {
                this.showMenu('CHRISTMAS SAVED!', body, [{ label: 'Continue', action: () => this.gameOver() }]);
            } else if (passed) {
                this.showMenu(`STAGE ${n} CLEAR`, body, [
                    { label: `Stage ${n + 1}: ${THEMES[n].name}`, action: () => { this.closeMenu(); this.startStage(n + 1); } },
                    { label: 'End run', action: () => this.gameOver() }
                ]);
            } else {
                this.showMenu('GAME OVER', body, [{ label: 'Continue', action: () => this.gameOver() }]);
            }
        };
    }

    // ----- title screen -------------------------------------------------------------------------

    showTitle() {
        this.closeMenu();
        this.sfx.stopLoops();
        this.score = 0;
        this.resetSlots();
        this.startStage(1);
        this.phase = 'title';
        this.phaseTime = 0;
        this.bannerTimer = 0;
        this.ui.banner.classList.remove('ss-on');
        this.sled.y = 36;
        this.sled.v = 24;
        this.initTrail();
        this.root.classList.add('ss-titlemode');
        this.sfx.playSong('title');
        this.showTitleMenu();
    }

    showTitleMenu() {
        const pad = this.input.lastDevice === 'pad';
        const touch = this.input.lastDevice === 'touch';
        const body = `<div class="ss-logo"><div class="ss-logo-a">TOMMY &amp; SASHA'S</div><div class="ss-logo-b">CHRISTMAS<br>ADVENTURE</div>
<div class="ss-logo-c">★ Sasha leads the team &nbsp;·&nbsp; Tommy rides shotgun &nbsp;·&nbsp; Santa does the rest ★</div></div>`;
        this.showMenu('', body, [
            { label: 'Start Adventure', action: () => this.startAdventure() },
            { label: 'High Scores', action: () => this.showScores(null, true) },
            ...(touch && this.touch ? [{ label: `Controls: Option ${this.touch.scheme} ⇄`, action: () => { this.touch.setScheme(this.touch.scheme === 1 ? 2 : 1); this.showTitleMenu(); } }] : []),
            { label: this.exitLabel, action: () => this.exit() }
        ], { live: true, cls: 'ss-title' });
        const press = document.createElement('div');
        press.className = 'ss-press';
        press.textContent = touch ? 'TAP START ADVENTURE' : pad ? 'PRESS Ⓐ TO START' : 'PRESS ENTER TO START';
        this.menu.el.querySelector('.ss-items').after(press);
    }

    startAdventure() {
        this.closeMenu();
        this.root.classList.remove('ss-titlemode');
        this.newRun();
    }

    gameOver() {
        this.sfx.stopLoops();
        this.sled.boosting = false;
        this.closeMenu();
        this.phase = 'over';
        this.sfx.stopSong();
        if (qualifies(this.score)) {
            this.enterInitials();
        } else {
            if (this.score > 0) this.queueGlobal(this.runEntry((localStorage.getItem(INITIALS_KEY) || '').toUpperCase().slice(0, 3)));
            this.showScores(null);
        }
    }

    enterInitials() {
        const last = (localStorage.getItem(INITIALS_KEY) || 'AAA').toUpperCase().padEnd(3, 'A').slice(0, 3);
        this.initials = { letters: last.split(''), slot: 0 };
        this.showMenu('NEW HIGH SCORE!', '', [{ label: 'Save', action: () => this.saveInitials() }], { initials: true });
        this.renderInitials();
    }

    renderInitials() {
        const body = this.menu.el.querySelector('.ss-body');
        body.innerHTML = `<div>${this.score} points</div><div class="ss-initials">${this.initials.letters.map((l, i) => `<span class="${i === this.initials.slot ? 'ss-sel' : ''}">${esc(l)}</span>`).join('')}</div>
<div class="ss-small">Type your initials, or use up/down and left/right</div>`;
    }

    runEntry(name) {
        const d = new Date();
        const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return { name, score: this.score, stage: this.stageNum, delivered: this.totalDelivered, ufos: this.totalUfos, bosses: this.bossesBeaten, date };
    }

    saveInitials() {
        const name = this.initials.letters.join('');
        localStorage.setItem(INITIALS_KEY, name);
        const entry = this.runEntry(name);
        saveScore(entry);
        this.queueGlobal(entry);
        this.highScore = Math.max(this.highScore, this.score);
        this.closeMenu();
        this.showScores(entry);
    }

    showScores(mine, fromTitle = false, view = 'local') {
        const global = this.globalScores && view === 'global';
        const swap = { label: global ? 'Local scores' : 'Global scores', action: () => this.showScores(mine, fromTitle, global ? 'local' : 'global') };
        const swaps = this.globalScores ? [swap] : [];
        const items = fromTitle
            ? [{ label: 'Back', action: () => this.showTitleMenu() }, ...swaps]
            : [
                { label: 'Play again', action: () => { this.closeMenu(); this.newRun(); } },
                ...swaps,
                { label: 'Title screen', action: () => this.showTitle() },
                { label: this.exitLabel, action: () => this.exit() }
            ];
        const head = (fromTitle ? '' : `<div>Your score: ${this.score}</div>`)
            + (!this.globalScores ? '' : `<div class="ss-tabs"><span class="${global ? '' : 'ss-on'}">THIS DEVICE</span><span class="${global ? 'ss-on' : ''}">ALL OF POND</span></div>`);
        if (!global) {
            const scores = loadScores();
            const rows = scores.length
                ? scores.map((s, i) => `<tr class="${mine && s.date === mine.date && s.score === mine.score && s.name === mine.name ? 'ss-me' : ''}"><td>${i + 1}.</td><td>${esc(s.name)}</td><td class="ss-n">${s.score}</td><td class="ss-n">Stage ${s.stage}</td></tr>`).join('')
                : '<tr><td>No scores yet.</td></tr>';
            this.showMenu('HIGH SCORES', `${head}<table class="ss-table">${rows}</table>`, items, { live: fromTitle });
            this.wireTabs(mine, fromTitle);
            return;
        }
        this.showMenu('HIGH SCORES', `${head}<div class="ss-global">Loading the Pond scoreboard…</div>`, items, { live: fromTitle });
        this.wireTabs(mine, fromTitle);
        const menu = this.menu;
        this.syncGlobal().then(() => this.fetchGlobal()).then((data) => {
            if (this.menu !== menu) return;
            const box = menu.el.querySelector('.ss-global');
            if (!data) {
                const pending = loadPending();
                box.innerHTML = `Couldn't reach Pond right now.${pending ? `<br>Your best run (${pending.score}) is saved and will upload next time you're online.` : ''}`;
                return;
            }
            const rows = data.scores.length
                ? data.scores.map((r) => `<tr class="${r.me ? 'ss-me' : ''}"><td>${r.rank}.</td><td>${esc(r.name)}</td><td class="ss-n">${r.score}</td><td class="ss-n">Stage ${r.stage}</td></tr>`).join('')
                : '<tr><td>Nobody has a score yet. Be the first!</td></tr>';
            const me = data.mine && !data.scores.some((r) => r.me)
                ? `<tr class="ss-me"><td>${data.mine.rank}.</td><td>${esc(data.mine.name)}</td><td class="ss-n">${data.mine.score}</td><td class="ss-n">Stage ${data.mine.stage}</td></tr>`
                : '';
            const pending = loadPending();
            box.innerHTML = `<table class="ss-table">${rows}${me}</table>${pending ? `<div class="ss-small">Your run of ${pending.score} is waiting to upload.</div>` : ''}`;
        });
    }

    // the THIS DEVICE / ALL OF POND tabs can be clicked or tapped too
    wireTabs(mine, fromTitle) {
        const tabs = this.menu.el.querySelectorAll('.ss-tabs span');
        tabs.forEach((t, i) => t.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!t.classList.contains('ss-on')) { this.sfx.select(); this.showScores(mine, fromTitle, i ? 'global' : 'local'); }
        }));
    }

    // ----- global scoreboard (Pond's server) ----------------------------------------------------

    // Every finished run goes to Pond, which keeps each person's best. When Pond can't be
    // reached the best unsent run waits in this browser and goes up the next time it can.
    queueGlobal(entry) {
        if (!this.globalScores || !entry || entry.score <= 0) return;
        const pending = loadPending();
        if (!pending || entry.score > pending.score) {
            try { localStorage.setItem(PENDING_KEY, JSON.stringify(entry)); } catch (e) { /* storage full or blocked */ }
        }
        this.syncGlobal();
    }

    syncGlobal() {
        const pending = this.globalScores ? loadPending() : null;
        if (!pending || this.syncing || !window.fetch) return Promise.resolve(false);
        this.syncing = true;
        const body = new URLSearchParams({
            score: String(pending.score), stage: String(pending.stage || 1), delivered: String(pending.delivered || 0),
            ufos: String(pending.ufos || 0), bosses: String(pending.bosses || 0), initials: pending.name || '', date: pending.date || ''
        });
        return timedFetch(GLOBAL_URL, { method: 'POST', body, credentials: 'same-origin' })
            .then((res) => {
                // sent, or refused for good (a bad score): either way stop retrying it
                if (res.ok || res.status === 400) {
                    const now = loadPending();
                    if (now && now.score === pending.score && now.date === pending.date) localStorage.removeItem(PENDING_KEY);
                    return true;
                }
                return false;
            })
            .catch(() => false)
            .finally(() => { this.syncing = false; });
    }

    fetchGlobal() {
        if (!window.fetch) return Promise.resolve(null);
        return timedFetch(GLOBAL_URL, { credentials: 'same-origin', cache: 'no-store' })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => (data && Array.isArray(data.scores) ? data : null))
            .catch(() => null);
    }

    // ----- menus -------------------------------------------------------------------------------

    pause() {
        if (this.menu) return;
        this.sfx.stopLoops();
        this.sfx.sleep();
        this.sled.boosting = false;
        const touch = this.input.lastDevice === 'touch';
        const scheme = this.touch ? this.touch.scheme : 1;
        const help = touch
            ? (scheme === 1
                ? `<div class="ss-small" style="line-height:1.7"><b>Controls: Option 1</b><br>Left thumb: fly &nbsp;·&nbsp; FIRE: snowballs the way you're flying<br>Right stick: aim a present, let go to throw (slide back to the middle to cancel)<br>ZOOM: Husky Zoomies! &nbsp;·&nbsp; CHUTE: parachute &nbsp;·&nbsp; Tap a weapon at the top to switch</div>`
                : `<div class="ss-small" style="line-height:1.7"><b>Controls: Option 2</b><br>Left thumb: fly &nbsp;·&nbsp; Right stick: aim (push hard to fire)<br>⇄: switch the right stick to presents (let go to throw) and back<br>GIFT: throw a present &nbsp;·&nbsp; ZOOM: Husky Zoomies! &nbsp;·&nbsp; CHUTE: parachute<br>Tap a weapon at the top to switch</div>`)
            : `<div class="ss-small" style="line-height:1.8">
Fly: WASD / arrows / left stick &nbsp; Husky Zoomies: Shift / LT or X<br>Aim: mouse / right stick<br>Throw present: left click / A or RB<br>
Parachute on last present: E / B or LB<br>Snowball cannon: right click or Space / RT<br>Sound: M &nbsp; Music: N</div>`;
        const swapControls = { label: `Controls: Option ${scheme} ⇄`, action: () => { this.touch.setScheme(scheme === 1 ? 2 : 1); this.closeMenu(); this.pause(); } };
        this.showMenu('PAUSED', help, [
            { label: 'Resume', action: () => this.resume() },
            ...(touch && this.touch ? [swapControls] : []),
            { label: 'Restart', action: () => { this.closeMenu(); this.newRun(); } },
            { label: 'End run', action: () => this.gameOver() },
            { label: 'Title screen', action: () => { this.sfx.wake(); this.showTitle(); } },
            { label: this.exitLabel, action: () => this.exit() }
        ]);
    }

    resume() {
        this.closeMenu();
        this.sfx.wake();
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
        }
    }

    showMenu(title, body, items, opts = {}) {
        this.closeMenu();
        this.input.unlock();
        const el = document.createElement('div');
        el.className = 'ss-menu' + (opts.cls ? ' ' + opts.cls : '');
        el.innerHTML = `<div class="ss-panel"><h2>${esc(title)}</h2><div class="ss-body">${body}</div><div class="ss-items"></div></div>`;
        const list = el.querySelector('.ss-items');
        const buttons = items.map((it, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = it.label;
            b.addEventListener('click', (e) => { e.stopPropagation(); this.sfx.select(); it.action(); });
            b.addEventListener('mouseenter', () => { this.menu.index = i; this.renderMenuSel(); });
            list.appendChild(b);
            return b;
        });
        this.root.appendChild(el);
        this.menu = { el, items, buttons, index: 0, opts, title, opened: performance.now() };
        this.dots.count = 0;
        this.renderMenuSel();
    }

    renderMenuSel() {
        if (!this.menu) return;
        this.menu.buttons.forEach((b, i) => b.classList.toggle('ss-sel', i === this.menu.index));
    }

    closeMenu() {
        if (this.menu) {
            this.menu.el.remove();
            this.menu = null;
        }
        if (this.active && !this.exiting && this.input) this.input.lock();
    }

    updateMenu(dt) {
        const inp = this.input;
        const m = this.menu;
        if (!m.opts.live) this.particles.update(dt);
        if (performance.now() - m.opened < 250) return;
        if (m.opts.initials) {
            const ini = this.initials;
            let changed = false;
            for (const ch of inp.typed) {
                if (ch === 'BACK') ini.slot = Math.max(0, ini.slot - 1);
                else if (/^[A-Z0-9]$/.test(ch)) { ini.letters[ini.slot] = ch; ini.slot = Math.min(2, ini.slot + 1); }
                changed = true;
            }
            const dir = inp.navDir;
            const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
            if (dir === 'up' || dir === 'down') {
                const i = abc.indexOf(ini.letters[ini.slot]);
                ini.letters[ini.slot] = abc[(i + (dir === 'up' ? 1 : abc.length - 1)) % abc.length];
                changed = true;
            }
            if (dir === 'left') { ini.slot = Math.max(0, ini.slot - 1); changed = true; }
            if (dir === 'right') { ini.slot = Math.min(2, ini.slot + 1); changed = true; }
            if (changed) { this.renderInitials(); this.sfx.select(); }
            if (inp.keyPressed('Enter') || inp.padPressed(0) || inp.padPressed(9)) this.saveInitials();
            return;
        }
        if (inp.navDir === 'up') { m.index = (m.index + m.items.length - 1) % m.items.length; this.renderMenuSel(); this.sfx.select(); }
        if (inp.navDir === 'down') { m.index = (m.index + 1) % m.items.length; this.renderMenuSel(); this.sfx.select(); }
        if (inp.confirmPressed()) {
            this.sfx.select();
            m.items[m.index].action();
            return;
        }
        if ((inp.backPressed() || inp.padPressed(9) || inp.keyPressed('p')) && m.title === 'PAUSED') this.resume();
    }

    // ----- HUD and popups ----------------------------------------------------------------------

    banner(title, text, sec) {
        this.ui.banner.querySelector('h1').textContent = title;
        this.ui.banner.querySelector('p').textContent = text;
        this.ui.banner.classList.add('ss-on');
        this.bannerTimer = sec;
    }

    showHint() {
        this.renderLegend(true);
    }

    padToast(id, on) {
        if (!this.ui || !this.ui.toast) return;
        const name = String(id || 'Controller').replace(/\(.*?\)/g, '').trim().slice(0, 40) || 'Controller';
        this.ui.toast.textContent = (on ? '🎮 Connected: ' : '🎮 Disconnected: ') + name;
        this.ui.toast.style.opacity = '1';
        clearTimeout(this.toastT);
        this.toastT = setTimeout(() => { if (this.ui) this.ui.toast.style.opacity = '0'; }, 2600);
    }

    renderLegend(force) {
        const pad = this.input.lastDevice === 'pad';
        const show = localStorage.getItem(LEGEND_KEY) !== '0';
        const key = pad + '|' + show;
        if (!force && key === this.legendKey) return;
        this.legendKey = key;
        const el = this.ui.legend;
        el.classList.toggle('ss-min', !show);
        if (!show) {
            el.innerHTML = pad ? '<b style="min-width:0">View</b> controls' : '<b style="min-width:0">H</b> controls';
            return;
        }
        const rows = pad ? [
            ['Left stick', 'fly'], ['LT / X', 'husky zoomies'], ['Right stick', 'aim'], ['A / RB', 'throw present'],
            ['B / LB', 'parachute'], ['RT', 'fire weapon'], ['D-pad ◀ ▶', 'switch weapon'], ['Start', 'pause'], ['View', 'hide this']
        ] : [
            ['WASD', 'fly'], ['Shift', 'husky zoomies'], ['Mouse', 'aim'], ['Left click', 'throw present'],
            ['E', 'parachute'], ['R-click / Space', 'fire weapon'], ['1 2 3 / wheel', 'switch weapon'], ['M / N', 'sound / music'], ['Esc / P', 'pause'], ['H', 'hide this']
        ];
        el.innerHTML = '<h4>CONTROLS</h4>' + rows.map(([k, v]) => `<b>${k}</b>${v}`).join('<br>');
    }

    updateHud(force) {
        const ui = this.ui;
        const lit = this.houses ? this.houses.filter((h) => h.lit).length : 0;
        ui.turbo.style.width = (this.sled.turbo * 100).toFixed(0) + '%';
        ui.turbo.parentNode.parentNode.classList.toggle('ss-tired', !!this.sled.exhausted);
        ui.turbo.parentNode.parentNode.classList.toggle('ss-burn', !!this.sled.boosting);
        if (this.boss) ui.bossHp.style.width = (100 * clamp(this.boss.hp / this.boss.maxHp, 0, 1)).toFixed(1) + '%';
        const key = [this.score, this.gifts, lit, this.sfx.muted, this.sfx.musicOn, this.streak, this.stageNum].join('|');
        this.renderLegend(false);
        this.renderSlots();
        this.ui.cross.style.transform = `translate(${this.input.mouse.x}px,${this.input.mouse.y}px)`;
        if (!force && key === this.hudKey) return;
        this.hudKey = key;
        ui.score.textContent = this.score;
        ui.hi.textContent = 'HI ' + Math.max(this.highScore, this.score);
        ui.stage.textContent = `STAGE ${this.stageNum}/${THEMES.length}: ${this.theme.name.toUpperCase()}`;
        ui.lit.textContent = `${lit} / ${this.houses.length} LIT`;
        if (ui.gifts.childElementCount !== this.gifts) {
            ui.gifts.innerHTML = Array.from({ length: this.gifts }, (_, i) => `<i class="ss-gift${i % 2 ? ' ss-alt' : ''}"></i>`).join('');
        }

        ui.mute.textContent = this.sfx.muted ? 'SOUND OFF (M)' : this.sfx.musicOn === false ? 'MUSIC OFF (N)' : '';
        ui.combo.textContent = this.streak > 1 ? `STREAK x${this.streak}` : '';
    }

    popup(pos, text, color, sec = 1) {
        const el = document.createElement('div');
        el.className = 'ss-pop';
        el.textContent = text;
        el.style.color = color;
        this.ui.pops.appendChild(el);
        this.pops.push({ el, pos: pos.clone(), age: 0, life: sec });
    }

    renderSlots() {
        if (!this.slots) return;
        this.saveSlot();
        const pad = this.input.lastDevice === 'pad';
        const key = this.slots.map((s) => s.id).join(',') + '|' + this.slot + '|' + this.input.lastDevice;
        const ui = this.ui;
        if (key !== this.slotsKey) {
            this.slotsKey = key;
            ui.slotHint.textContent = pad ? '◀ D-PAD ▶' : this.input.lastDevice === 'touch' ? 'TAP TO SWITCH' : '1 2 3 / WHEEL';
            ui.slots.innerHTML = this.slots.map((s, i) => {
                const look = WEAPON_LOOK[s.id];
                return `<div class="ss-slot${i === this.slot ? ' ss-on' : ''}" style="--wc:${hexCss(look.color)}">
<b>${pad ? '' : i + 1}</b><span class="ss-ic">${look.icon}</span><span class="ss-nm">${look.short}</span><i class="ss-am"><i></i></i><em></em></div>`;
            }).join('');
        }
        const els = ui.slots.children;
        for (let i = 0; i < this.slots.length; i++) {
            const s = this.slots[i];
            const w = WEAPONS[s.id];
            const bar = els[i].querySelector('.ss-am');
            const count = els[i].querySelector('em');
            if (s.id === 'snowball') { bar.style.visibility = 'hidden'; count.textContent = '∞'; continue; }
            bar.style.visibility = 'visible';
            bar.firstChild.style.width = (100 * clamp(s.left / (s.max || 1), 0, 1)).toFixed(0) + '%';
            count.textContent = w.ammo ? String(Math.max(0, Math.ceil(s.left))) : Math.max(0, Math.ceil(s.left)) + 's';
        }
        ui.slots.classList.toggle('ss-flash', (this.slotFlash || 0) > 0);
    }

    // A quick burst of light at an explosion or pickup.
    flash(pos, color = 0xffb060, intensity = 4, life = 0.4) {
        const l = this.flashLights.reduce((a, b) => (a.userData.t <= b.userData.t ? a : b));
        toWorld(pos, l.position);
        l.color.setHex(color);
        l.userData.t = life;
        l.userData.life = life;
        l.userData.peak = 260 * intensity / 4;
    }

    updateDanger(dt) {
        const d = this.isPlaying() ? (this.danger || 0) : 0;
        this.danger = 0;
        const ring = this.dangerRing;
        ring.visible = d > 0.05;
        if (ring.visible && this.sledFrame) {
            toWorld(this.sledPos().add(new THREE.Vector3(0, 2, 0)), ring.position);
            const pulse = 0.5 + 0.5 * Math.sin(this.time * 24);
            ring.material.opacity = (0.35 + 0.5 * pulse) * Math.min(1, d * 1.6);
            ring.scale.setScalar(9 + 3 * (1 - d));
            this.ui.danger.style.opacity = String(Math.min(1, d * 1.5));
            this.warnT = (this.warnT || 0) - dt;
            if (this.warnT <= 0 && d > 0.35) { this.warnT = 0.45; this.sfx.warn(); }
        } else this.ui.danger.style.opacity = '0';
    }

    updateLights(dt) {
        this.updateDanger(dt);
        const v = new THREE.Vector3();
        // the nearest lit homes cast a warm glow onto the snow
        const lit = (this.houses || []).filter((h) => h.lit)
            .map((h) => ({ h, d: Math.abs(wrapDs(h.s, this.cam.s)) }))
            .sort((a, b) => a.d - b.d);
        this.homeLights.forEach((l, i) => {
            const e = lit[i];
            if (!e || e.d > 110) { l.intensity = 0; return; }
            toWorld(v.set(e.h.s, 5, 6), l.position);
            l.intensity = l.userData.base * (0.85 + 0.15 * Math.sin(this.time * 7 + i * 2));
        });
        // lantern swinging on the sled
        if (this.sledFrame && this.isPlaying()) {
            toWorld(this.sledPos(v).add(new THREE.Vector3(0, 8, 5)), this.sledLight.position);
            this.sledLight.intensity = this.sledLight.userData.base;
        } else this.sledLight.intensity = 0;
        // the snow globe glows from inside
        this.globeLight.position.set(0, (this.globeCenterY || 30) + 4, 0);
        this.globeLight.intensity = this.globeLight.userData.base * (0.9 + 0.1 * Math.sin(this.time * 1.3));
        // cookies
        const cs = (this.cookies || []).slice().sort((a, b) => Math.abs(wrapDs(a.pos.x, this.cam.s)) - Math.abs(wrapDs(b.pos.x, this.cam.s)));
        this.cookieLights.forEach((l, i) => {
            const c = cs[i];
            if (!c) { l.intensity = 0; return; }
            toWorld(c.pos, l.position);
            l.color.setHex(WEAPON_LOOK[c.w].color);
            l.intensity = l.userData.base * (0.75 + 0.25 * Math.sin(c.age * 5));
        });
        for (const l of this.flashLights) {
            if (l.userData.t > 0) {
                l.userData.t -= dt;
                const k = Math.max(0, l.userData.t / l.userData.life);
                l.intensity = l.userData.peak * k * k;
            } else l.intensity = 0;
        }
        // keep shadow flags right on anything new, and aim the shadow box at what's on screen
        this.shadowScan = (this.shadowScan || 0) - dt;
        if (this.shadowScan <= 0) {
            this.shadowScan = 0.5;
            this.scene.traverse((o) => {
                if (!o.isMesh || o.userData.shadowSet) return;
                o.userData.shadowSet = true;
                const skip = o.userData.noShadow || o.isInstancedMesh || o.isSprite || (o.material && o.material.transparent);
                o.castShadow = !skip;
                o.receiveShadow = !o.isInstancedMesh && !o.isSprite;
            });
        }
        const focus = toWorld(v.set(this.cam.s, 10, 0), new THREE.Vector3());
        this.moonLight.target.position.copy(focus);
        const out = focus.clone().setY(0).normalize();
        const side = new THREE.Vector3(out.z, 0, -out.x);
        this.moonLight.position.copy(focus).addScaledVector(out, 90).addScaledVector(side, -70).add(new THREE.Vector3(0, 140, 0));
        this.moonLight.target.updateMatrixWorld();
    }

    updatePops(dt) {
        if (this.slotFlash > 0) this.slotFlash -= dt;
        this.updateLights(dt);
        const v = new THREE.Vector3();
        for (let i = this.pops.length - 1; i >= 0; i--) {
            const p = this.pops[i];
            p.age += dt;
            if (p.age >= p.life) {
                p.el.remove();
                this.pops.splice(i, 1);
                continue;
            }
            toWorld(p.pos, v).project(this.camera);
            p.el.style.left = ((v.x + 1) / 2 * window.innerWidth) + 'px';
            p.el.style.top = ((1 - v.y) / 2 * window.innerHeight - p.age * 40) + 'px';
            p.el.style.opacity = String(1 - Math.max(0, p.age / p.life - 0.6) / 0.4);
        }
    }


    exit() {
        if (!this.active) return;
        this.exiting = true;
        this.input.unlock();
        this.closeMenu();
        this.sfx.stopSong();
        this.root.classList.remove('ss-show');
        this.input.dispose();
        if (this.touch) this.touch.dispose();
        document.removeEventListener('fullscreenchange', this.onFullscreen);
        document.removeEventListener('visibilitychange', this.onVisibility);
        window.removeEventListener('resize', this.onResize);
        window.removeEventListener('online', this.onOnline);
        // take our history entry back off, quietly, so Pond doesn't reload the page under us
        if (!this.historyPopped && history.state && history.state.santaGame) {
            this.leavingHistory = true;
            try { history.back(); } catch (err) { window.removeEventListener('popstate', this.onPopState, true); }
            setTimeout(() => window.removeEventListener('popstate', this.onPopState, true), 1500);
        } else {
            window.removeEventListener('popstate', this.onPopState, true);
        }
        setTimeout(() => {
            this.active = false;
            cancelAnimationFrame(this.raf);
            try {
                // Free every GPU resource the game made: geometry (including cached stages that
                // aren't on screen), materials, textures and the shadow map, then drop the context.
                const geos = new Set();
                const mats = new Set();
                const grab = (o) => {
                    if (o.geometry) geos.add(o.geometry);
                    if (o.material) for (const m of [].concat(o.material)) mats.add(m);
                };
                this.scene.traverse(grab);
                for (const c of [this.floorCache, this.globeCache]) for (const m of Object.values(c)) m.traverse(grab);
                const walk = (v) => {
                    if (!v || typeof v !== 'object') return;
                    if (v.isBufferGeometry) { geos.add(v); return; }
                    for (const k of Object.keys(v)) walk(v[k]);
                };
                walk(this.geo);
                walk(this.themeGeo);
                for (const g of geos) g.dispose();
                for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
                if (this.glowTex) this.glowTex.dispose();
                if (this.moonLight.shadow.map) this.moonLight.shadow.map.dispose();
                this.renderer.renderLists.dispose();
                this.renderer.dispose();
                this.renderer.forceContextLoss();
                this.renderer.domElement.width = this.renderer.domElement.height = 0;
                this.scene.clear();
                this.geo = this.themeGeo = this.floorCache = this.globeCache = null;
                this.particles = null;
            } catch (err) {
                console.warn('[Santa] cleanup', err);
            }
            // Always hand the page back, even if cleanup hit a snag.
            this.root.remove();
            this.style.remove();
            if (this.viewportMeta) this.viewportMeta.setAttribute('content', this.viewportWas);
            if (document.pointerLockElement) document.exitPointerLock();
            if (this.sfx.ctx) this.sfx.ctx.close().catch(() => {});
            if (this.opts.onExit) this.opts.onExit();
        }, 800);
    }

    aimDir(out = new THREE.Vector3()) {
        return out.set(Math.sin(this.aim.a), Math.cos(this.aim.a), 0);
    }

    chimneyNear(h, s) {
        return h.chimney.clone().setX(s + wrapDs(h.chimney.x, s));
    }

    showBeamMesh(mesh, a, b, width) {
        const d = b.clone().sub(a);
        placeMesh(mesh, a.clone().lerp(b, 0.5), Math.atan2(d.y, d.x) - Math.PI / 2);
        mesh.scale.set(width * (1 + Math.sin(this.time * 25) * 0.12), d.length(), 1);
        mesh.visible = true;
    }
}

export function startGame(opts = {}) {
    return new SantaGame(opts);
}
