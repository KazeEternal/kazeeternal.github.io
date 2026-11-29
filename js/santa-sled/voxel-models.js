// Voxel models for the Santa sled easter egg. Shared by the home page flyby
// (drawn flat on a 2D canvas) and the game (turned into three.js meshes).
// Model space: x points forward (direction of travel), y points up, z points toward the viewer.

export class VoxelModel {
    constructor() {
        this.map = new Map();
    }

    static key(x, y, z) {
        return x + ',' + y + ',' + z;
    }

    set(x, y, z, c) {
        this.map.set(VoxelModel.key(x, y, z), { x, y, z, c });
        return this;
    }

    del(x, y, z) {
        this.map.delete(VoxelModel.key(x, y, z));
        return this;
    }

    has(x, y, z) {
        return this.map.has(VoxelModel.key(x, y, z));
    }

    get(x, y, z) {
        return this.map.get(VoxelModel.key(x, y, z));
    }

    box(x0, y0, z0, x1, y1, z1, c) {
        for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
            for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
                for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
                    this.set(x, y, z, c);
                }
            }
        }
        return this;
    }

    merge(other, ox = 0, oy = 0, oz = 0) {
        for (const v of other.map.values()) {
            this.set(v.x + ox, v.y + oy, v.z + oz, v.c);
        }
        return this;
    }

    voxels() {
        return Array.from(this.map.values());
    }

    bounds() {
        const b = { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity };
        for (const v of this.map.values()) {
            b.minX = Math.min(b.minX, v.x); b.maxX = Math.max(b.maxX, v.x);
            b.minY = Math.min(b.minY, v.y); b.maxY = Math.max(b.maxY, v.y);
            b.minZ = Math.min(b.minZ, v.z); b.maxZ = Math.max(b.maxZ, v.z);
        }
        return b;
    }
}

export const C = {
    red: 0xc8102e, darkRed: 0x8e0b20, gold: 0xf2c230, darkGold: 0xb8891a,
    white: 0xf4f6f8, skin: 0xf1c6a5, black: 0x1a1a1a, brown: 0x6b3f1d,
    green: 0x1f7a3a, darkGreen: 0x145a2a, blue: 0x2a6fdb, purple: 0x8e44ad,
    huskyGray: 0x8a96a3, huskyDark: 0x56616d, huskyWhite: 0xeef2f5, huskyEye: 0x4fc3f7,
    rein: 0x7b4a22, snow: 0xf2f7fb
};

export const PRESENT_COLORS = [
    [0xd62839, 0xf2c230], [0x1f9d55, 0xd62839], [0x2a6fdb, 0xf4f6f8],
    [0x8e44ad, 0xf2c230], [0xf2c230, 0xd62839], [0xf4f6f8, 0x1f9d55]
];

export const BULB_COLORS = [0xff3b3b, 0x3bff6a, 0x3b8cff, 0xffd83b, 0xff3bd8, 0x3bf2ff];

// The sled, Santa and his sack. Runners start at x = 0; the front curl reaches x = 15.
export function makeSled() {
    const m = new VoxelModel();
    for (const z of [-3, 3]) {
        m.box(0, 0, z, 13, 0, z, C.gold);
        m.set(14, 1, z, C.gold).set(15, 2, z, C.gold).set(15, 3, z, C.gold).set(14, 4, z, C.gold);
        m.set(3, 1, z, C.darkGold).set(10, 1, z, C.darkGold);
    }
    m.box(1, 2, -3, 13, 2, 3, C.darkRed);           // floor
    m.box(1, 3, -3, 13, 5, -3, C.red);              // sides
    m.box(1, 3, 3, 13, 5, 3, C.red);
    m.box(2, 6, -3, 12, 6, -3, C.gold);             // trim
    m.box(2, 6, 3, 12, 6, 3, C.gold);
    m.box(13, 3, -3, 13, 6, 3, C.red);              // front wall and curl
    m.box(14, 6, -3, 14, 7, 3, C.red);
    m.box(15, 7, -3, 15, 7, 3, C.gold);
    m.box(1, 3, -3, 1, 8, 3, C.red);                // tall seat back
    m.box(0, 9, -3, 1, 9, 3, C.gold);
    m.box(2, 3, -2, 12, 3, 2, C.darkRed);           // seat

    // Santa
    m.box(6, 4, -2, 9, 8, 2, C.red);
    m.box(6, 5, -2, 9, 5, 2, C.black);
    m.set(9, 5, 0, C.gold);
    m.box(9, 6, -3, 11, 7, -3, C.red);
    m.box(9, 6, 3, 11, 7, 3, C.red);
    m.set(12, 6, -3, C.darkGreen).set(12, 6, 3, C.darkGreen);
    m.box(7, 9, -1, 9, 11, 1, C.skin);
    m.box(9, 7, -2, 10, 10, 2, C.white);
    m.set(9, 11, -1, C.black).set(9, 11, 1, C.black).set(10, 11, 0, 0xe39a8a);
    m.box(6, 12, -2, 9, 12, 2, C.white);
    m.box(6, 13, -1, 8, 14, 1, C.red);
    m.set(5, 14, 0, C.red).set(4, 14, 0, C.white);

    // Sack with presents poking out
    m.box(2, 4, -2, 5, 8, 2, C.brown);
    m.del(2, 8, -2).del(2, 8, 2).del(5, 8, -2).del(5, 8, 2);
    m.set(3, 9, -1, C.green).set(4, 9, 1, C.blue).set(3, 9, 1, C.gold).set(4, 10, 0, C.red).set(4, 9, -1, C.purple);
    return m;
}

// A husky facing +x. frame 0 and 1 swap the legs for a running cycle.
export function makeHusky(frame = 0) {
    const m = new VoxelModel();
    m.box(1, 3, -1, 6, 5, 1, C.huskyGray);
    m.box(1, 3, -1, 6, 3, 1, C.huskyWhite);
    m.box(6, 3, -1, 7, 4, 1, C.huskyWhite);
    m.box(7, 5, -1, 9, 7, 1, C.huskyGray);
    m.box(9, 5, -1, 9, 6, 1, C.huskyWhite);
    m.set(10, 5, 0, C.huskyWhite).set(10, 6, 0, C.huskyWhite).set(11, 6, 0, C.black);
    m.set(9, 7, -1, C.huskyEye).set(9, 7, 1, C.huskyEye).set(9, 7, 0, C.huskyWhite);
    m.set(7, 8, -1, C.huskyDark).set(7, 8, 1, C.huskyDark).set(8, 8, -1, C.huskyGray).set(8, 8, 1, C.huskyGray);
    m.set(0, 5, 0, C.huskyGray).set(0, 6, 0, C.huskyGray).set(0, 7, 0, C.huskyWhite).set(1, 7, 0, C.huskyWhite);
    m.box(4, 3, -1, 4, 5, 1, 0xd32f2f);
    m.set(4, 6, 0, 0xd32f2f);
    const legs = frame === 0
        ? [[6, -1], [6, 1], [1, -1], [1, 1]]
        : [[7, -1], [5, 1], [2, -1], [0, 1]];
    for (const [x, z] of legs) {
        m.set(x, 2, z, C.huskyGray).set(x, 1, z, C.huskyGray).set(x, 0, z, C.huskyWhite);
    }
    return m;
}

// A reindeer facing +x, taller and longer than the husky. frame 0/1 swap the legs.
const DEER = { coat: 0x8b5a2b, dark: 0x5e3b1c, cream: 0xe0c9a0, antler: 0xcdb88e, harness: 0xb3202a };
export function makeReindeer(frame = 0) {
    const m = new VoxelModel();
    // body and belly
    m.box(1, 5, -1, 9, 8, 1, DEER.coat);
    m.box(2, 5, -1, 8, 5, 1, DEER.cream);
    m.box(0, 7, 0, 0, 8, 0, DEER.cream);           // tail tuft
    // chest, neck and head
    m.box(9, 6, -1, 10, 10, 1, DEER.coat);
    m.box(10, 6, 0, 10, 8, 0, DEER.cream);          // chest ruff
    m.box(10, 10, -1, 13, 12, 1, DEER.coat);
    m.box(13, 10, -1, 14, 11, 1, DEER.dark);        // muzzle
    m.set(15, 11, 0, C.black);                      // nose
    m.set(12, 12, -1, C.black).set(12, 12, 1, C.black);
    m.set(11, 13, -1, DEER.dark).set(11, 13, 1, DEER.dark); // ears
    m.set(10, 12, -2, DEER.dark).set(10, 12, 2, DEER.dark);
    // antlers: a main beam with tines on each side
    for (const z of [-1, 1]) {
        m.box(12, 13, z, 12, 16, z, DEER.antler);
        m.set(12, 17, z * 2, DEER.antler).set(11, 17, z * 2, DEER.antler);
        m.set(13, 15, z * 2, DEER.antler).set(14, 16, z * 2, DEER.antler);
        m.set(11, 15, z * 2, DEER.antler).set(10, 16, z * 2, DEER.antler);
        m.set(13, 17, z, DEER.antler);
    }
    // red harness with a gold bell
    m.box(8, 5, -1, 8, 8, 1, DEER.harness);
    m.box(9, 9, -1, 9, 10, 1, DEER.harness);
    m.set(10, 8, 0, C.gold);
    const legs = frame === 0
        ? [[8, -1], [8, 1], [2, -1], [2, 1]]
        : [[9, -1], [7, 1], [3, -1], [1, 1]];
    for (const [x, z] of legs) {
        m.box(x, 1, z, x, 4, z, DEER.coat);
        m.set(x, 0, z, DEER.dark);
    }
    return m;
}

// Sasha the husky leads up front on her own; two pairs of reindeer pull behind her.
export const TEAM_LAYOUT = {
    ganglineY: 4,
    ganglineFrom: 15,
    ganglineTo: 58,
    deer: [[18, -2], [18, 2], [33, -2], [33, 2]],
    lead: [48, 0]
};

export function makeGangline() {
    const m = new VoxelModel();
    const L = TEAM_LAYOUT;
    m.box(L.ganglineFrom, L.ganglineY, 0, L.ganglineTo, L.ganglineY, 0, C.rein);
    for (const [x] of L.deer) {
        m.set(x + 5, L.ganglineY, -1, C.rein).set(x + 5, L.ganglineY, 1, C.rein);
    }
    return m;
}

// The whole team in one model, for the flat flyby picture.
export function makeTeam(frame = 0) {
    const m = new VoxelModel();
    m.merge(makeGangline());
    TEAM_LAYOUT.deer.forEach(([x, z], i) => {
        m.merge(makeReindeer((frame + i) % 2), x, 0, z);
    });
    m.merge(makeHusky(frame), TEAM_LAYOUT.lead[0], 0, TEAM_LAYOUT.lead[1]);
    m.merge(makeSled());
    return m;
}

const WALL_COLORS = [0xb5523b, 0x6d8fa8, 0xd9c48c, 0x7a9a5a, 0xa86d9a, 0xc98a4b];
const ROOF_COLORS = [0x5a2e2e, 0x34404f, 0x4b3a2a, 0x2f4a3a];

// A gable-roofed house standing on y = 0, centred on x = 0, front facing +z.
// Returns the model plus the places the game needs: chimney top, light bulbs and windows.
export function makeHouse(variant = 0) {
    const m = new VoxelModel();
    const wall = WALL_COLORS[variant % WALL_COLORS.length];
    const roof = ROOF_COLORS[variant % ROOF_COLORS.length];
    m.box(-5, -2, -4, 5, 6, 4, wall);
    m.box(-1, 0, 4, 0, 2, 4, C.brown);
    m.set(0, 1, 5, C.gold);
    m.set(-1, 3, 5, C.green).set(0, 3, 5, C.green);
    const windows = [];
    for (const wx of [-4, -3, 2, 3]) {
        for (const wy of [3, 4]) {
            m.set(wx, wy, 4, 0x1d2b3a);
            windows.push({ x: wx, y: wy, z: 4 });
        }
    }
    for (let i = 0; i <= 6; i++) {
        const y = 7 + i;
        const half = 6 - i;
        for (let x = -half; x <= half; x++) {
            const top = Math.abs(x) === half;
            m.box(x, y, -5, x, y, 5, top ? C.snow : roof);
        }
    }
    const chimneyX = variant % 2 === 0 ? 3 : -4;
    m.box(chimneyX, 9, -1, chimneyX + 1, 14, 0, 0x7a3b2a);
    m.box(chimneyX, 15, -1, chimneyX + 1, 15, 0, C.snow);
    // Light bulbs along the front edge of the roof and under the eaves, in model coordinates.
    const bulbs = [];
    for (let i = 0; i <= 6; i++) {
        bulbs.push({ x: -(6 - i), y: 6.7 + i, z: 6.2 });
        bulbs.push({ x: 7 - i, y: 6.7 + i, z: 6.2 });
    }
    for (let x = -5; x <= 5; x += 2) {
        bulbs.push({ x: x + 0.5, y: 6.8, z: 5.3 });
    }
    return {
        model: m,
        chimney: { x: chimneyX + 1, y: 16, z: 0 },
        bulbs,
        windows,
        halfWidth: 6,
        height: 13
    };
}

export function makePresent(colors = PRESENT_COLORS[0]) {
    const [box, ribbon] = colors;
    const m = new VoxelModel();
    m.box(0, 0, 0, 2, 2, 2, box);
    m.box(1, 0, 0, 1, 2, 2, ribbon);
    m.box(0, 0, 1, 2, 2, 1, ribbon);
    m.set(1, 3, 1, ribbon).set(0, 3, 1, ribbon).set(2, 3, 1, ribbon);
    return m;
}

export function makeUfo(lightColor = 0x3bff6a) {
    const m = new VoxelModel();
    for (let x = -5; x <= 5; x++) {
        for (let z = -5; z <= 5; z++) {
            const d = x * x + z * z;
            if (d <= 9) m.set(x, 0, z, 0x4a5563);
            if (d <= 28) {
                const rim = d > 18 && (x + z) % 2 === 0;
                m.set(x, 1, z, rim ? lightColor : 0xb8c4d0);
            }
            if (d <= 16) m.set(x, 2, z, 0x8796a5);
            if (d <= 4) m.set(x, 3, z, 0x7fe7ff);
            if (d <= 1) m.set(x, 4, z, 0x7fe7ff);
        }
    }
    m.set(0, 3, 2, 0x5dff5d).set(-1, 4, 1, 0x111111).set(1, 4, 1, 0x111111);
    return m;
}

export function makeCookie() {
    const m = new VoxelModel();
    for (let x = -3; x <= 3; x++) {
        for (let y = -3; y <= 3; y++) {
            if (x * x + y * y <= 10) {
                m.set(x, y, 0, 0xd9a066);
            }
        }
    }
    for (const [x, y] of [[-1, 1], [1, -2], [2, 1], [-2, -1], [0, 0], [0, 2]]) {
        m.set(x, y, 1, 0x4a2c17);
    }
    return m;
}

export function makeTree(height = 8) {
    const m = new VoxelModel();
    m.box(0, 0, 0, 0, 1, 0, C.brown);
    const layers = Math.max(3, Math.floor(height / 2));
    for (let i = 0; i < layers; i++) {
        const r = layers - i;
        const y = 2 + i * 2;
        for (let x = -r; x <= r; x++) {
            for (let z = -r; z <= r; z++) {
                if (Math.abs(x) + Math.abs(z) <= r) {
                    const edge = Math.abs(x) + Math.abs(z) === r;
                    m.set(x, y, z, C.darkGreen);
                    m.set(x, y + 1, z, edge && (x + z) % 2 === 0 ? C.snow : C.green);
                }
            }
        }
    }
    m.set(0, 2 + layers * 2, 0, C.snow);
    return m;
}

export function makeParachute() {
    const m = new VoxelModel();
    for (let x = -4; x <= 4; x++) {
        for (let z = -2; z <= 2; z++) {
            const stripe = Math.floor((x + 4) / 2) % 2 === 0 ? 0xe53935 : 0xf4f6f8;
            if (Math.abs(x) <= 4) m.set(x, 7, z, stripe);
            if (Math.abs(x) <= 2) m.set(x, 8, z, stripe);
        }
    }
    for (let t = 1; t <= 6; t++) {
        const off = Math.round(4 * t / 7);
        m.set(-off, t, 0, 0x9e9e9e).set(off, t, 0, 0x9e9e9e);
    }
    return m;
}

export function makeCannon() {
    // a compact round snowball cannon: a barrel with a dark bore, banded with gold
    const m = new VoxelModel();
    for (let x = -1; x <= 6; x++) {
        for (let y = -2; y <= 2; y++) {
            for (let z = -2; z <= 2; z++) {
                const r2 = y * y + z * z;
                const ring = x === 6 || x === 2;
                if (r2 <= (ring ? 5 : 3.2)) {
                    let c = x === -1 ? 0x37474f : ring ? 0xf2c230 : 0x78909c;
                    if (x === 6 && r2 <= 1) c = 0x101418;
                    m.set(x, y, z, c);
                }
            }
        }
    }
    m.box(0, -4, -1, 2, -3, 1, 0x455a64);            // swivel mount
    return m;
}

// Santa's mastiff, draped over the back of the sled: chest resting on the seat back and
// both front legs flopped over the edge. Drawn in sled coordinates so it sits exactly in place.
export function makeMastiffBody() {
    const m = new VoxelModel();
    const fawn = 0xc8a165;
    const light = 0xd9b47a;
    m.box(0, 9, -1, 2, 10, 1, fawn);                 // chest and shoulders over the seat back
    m.box(1, 10, 0, 2, 10, 0, light);                // pale chest
    m.box(-1, 7, -1, -1, 10, -1, fawn);              // front legs hanging down the back
    m.box(-1, 7, 1, -1, 10, 1, fawn);
    m.set(-2, 6, -1, light).set(-1, 6, -1, light);   // floppy paws
    m.set(-2, 6, 1, light).set(-1, 6, 1, light);
    m.box(1, 11, -1, 1, 11, 1, 0xc8102e);            // red collar
    return m;
}

// The mastiff's head, built around its neck pivot with the muzzle pointing back (-x).
// open = true drops the jaw for a woof.
export function makeMastiffHead(open = false) {
    const m = new VoxelModel();
    const fawn = 0xc8a165;
    const dark = 0x2b2420;
    m.box(-2, 1, -2, 2, 5, 2, fawn);                 // big square head
    m.box(-1, 0, -2, 1, 0, 2, fawn);                 // neck
    m.box(-4, open ? 2 : 1, -2, -3, 3, 2, dark);     // black muzzle
    if (open) {
        m.box(-4, 0, -1, -3, 0, 1, dark);            // dropped jaw
        m.set(-4, 1, 0, 0xd96b7b).set(-3, 1, 0, 0xd96b7b); // tongue
    } else {
        m.box(-3, 0, -2, -3, 0, -1, dark).box(-3, 0, 1, -3, 0, 2, dark); // jowls
    }
    m.set(-5, 3, 0, 0x111111);                       // nose
    m.set(-3, 4, -1, 0x3a2a1a).set(-3, 4, 1, 0x3a2a1a); // eyes
    m.set(-2, 4, -2, dark).set(-2, 4, 2, dark);      // dark mask
    m.box(-2, 5, -2, -2, 5, 2, dark);                // brow wrinkle
    m.box(0, 5, -3, 1, 5, -3, dark).box(1, 2, -3, 1, 4, -3, dark); // floppy ears
    m.box(0, 5, 3, 1, 5, 3, dark).box(1, 2, 3, 1, 4, 3, dark);
    return m;
}
