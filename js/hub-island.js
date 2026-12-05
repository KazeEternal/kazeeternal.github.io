// Kept for later: the floating-island hub, a starting point for a platformer-style hub world.
// Not loaded by the site right now. Same API as hub3d.js.
// The 3D view: a little floating island with a pond, voxel trees, drifting clouds and one glossy
// signpost per section. The camera swings round to whichever sign is selected; opening a sign
// flies in and the display area slides up over the world. Day or night follows your clock.

import * as THREE from './santa-sled/vendor/three.module.min.js';

export function createHub(canvas, sections, { onFocus, onOpen }) {
    const hq = new URLSearchParams(location.search).get('hour');
    const hour = hq != null ? Number(hq) : new Date().getHours();
    const night = hour < 6 || hour >= 19;
    const dusk = !night && (hour >= 17 || hour < 8);
    const PAL = night
        ? { top: 0x0b1030, bottom: 0x2a3f7a, fog: 0x1c2a5a, hemiSky: 0x9fb0ff, hemiGround: 0x3a5a30, sun: 0xc8d6ff, sunI: 1.8, water: 0x1b4d8a }
        : dusk
            ? { top: 0x4a64c0, bottom: 0xffcfa8, fog: 0xf5cdb0, hemiSky: 0xffd8b0, hemiGround: 0x3d5a2a, sun: 0xffc48a, sunI: 2.3, water: 0x4a8fd0 }
            : { top: 0x3f8fe6, bottom: 0xcdeeff, fog: 0xbfe6ff, hemiSky: 0xdff3ff, hemiGround: 0x4b7a32, sun: 0xfff4dc, sunI: 2.8, water: 0x3aa8e0 };

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = night ? 1.15 : 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(PAL.fog, 45, 140);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);

    /* ---------- sky ---------- */
    const sky = new THREE.Mesh(
        new THREE.SphereGeometry(260, 32, 16),
        new THREE.ShaderMaterial({
            side: THREE.BackSide, depthWrite: false, fog: false,
            uniforms: { top: { value: new THREE.Color(PAL.top) }, bottom: { value: new THREE.Color(PAL.bottom) } },
            vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
            fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y*1.4+0.25,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, pow(h,0.8)),1.0); }'
        })
    );
    scene.add(sky);

    if (night) {
        const n = 1400, pos = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
            const v = new THREE.Vector3().randomDirection();
            v.y = Math.abs(v.y) * 0.9 + 0.05;
            v.normalize().multiplyScalar(230);
            pos.set([v.x, v.y, v.z], i * 3);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })));
        const moon = new THREE.Mesh(new THREE.SphereGeometry(7, 32, 16), new THREE.MeshBasicMaterial({ color: 0xf3f6ff, fog: false }));
        moon.position.set(-70, 85, -150);
        scene.add(moon);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#9fc3ff'), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
        halo.scale.setScalar(60);
        halo.position.copy(moon.position);
        scene.add(halo);
    } else {
        const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(dusk ? '#ffb070' : '#fff6d8'), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
        sun.scale.setScalar(70);
        sun.position.set(80, dusk ? 25 : 90, -160);
        scene.add(sun);
    }

    /* ---------- light ---------- */
    scene.add(new THREE.HemisphereLight(PAL.hemiSky, PAL.hemiGround, night ? 1.7 : 1.3));
    const sunLight = new THREE.DirectionalLight(PAL.sun, PAL.sunI);
    sunLight.position.set(night ? -20 : 25, 40, night ? -10 : 18);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    Object.assign(sunLight.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 100 });
    sunLight.shadow.bias = -0.0008;
    scene.add(sunLight);

    /* ---------- island ---------- */
    const world = new THREE.Group();
    scene.add(world);
    const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, ...extra });
    const R = 12;

    const grassGeo = new THREE.CylinderGeometry(R, R - 0.6, 1.2, 36, 1);
    jitter(grassGeo, 0.12, (v) => v.y > 0);
    const grass = new THREE.Mesh(grassGeo, flat(night ? 0x4f9a48 : 0x5cbf4a));
    grass.receiveShadow = true;
    world.add(grass);

    const dirtGeo = new THREE.CylinderGeometry(R - 0.6, R - 2.4, 2.6, 36, 2);
    jitter(dirtGeo, 0.35, (v) => v.y < 1.2);
    const dirt = new THREE.Mesh(dirtGeo, flat(0x8a5a35));
    dirt.position.y = -1.9;
    world.add(dirt);

    const rockGeo = new THREE.ConeGeometry(R - 2.4, 11, 18, 4);
    jitter(rockGeo, 0.9, (v) => v.y < 5);
    const rock = new THREE.Mesh(rockGeo, flat(0x6b5a4c));
    rock.rotation.x = Math.PI;
    rock.position.y = -8.7;
    world.add(rock);

    // The pond, with a soft shimmer and lily pads.
    const pond = new THREE.Mesh(
        new THREE.CircleGeometry(4.2, 48),
        new THREE.MeshStandardMaterial({ color: PAL.water, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.92, emissive: night ? 0x0a2850 : 0x000000 })
    );
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(0, 0.62, 0);
    pond.scale.set(1.25, 1, 1);
    world.add(pond);
    if (night) { const glow = new THREE.PointLight(0x7fd8ff, 30, 16, 1.6); glow.position.set(0, 2.5, 0); world.add(glow); }
    const shore = new THREE.Mesh(new THREE.RingGeometry(4.15, 4.8, 48), flat(0xd8c08a));
    shore.rotation.x = -Math.PI / 2;
    shore.position.y = 0.61;
    shore.scale.set(1.25, 1, 1);
    world.add(shore);
    const ripples = [];
    for (let i = 0; i < 3; i++) {
        const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0 }));
        r.rotation.x = -Math.PI / 2;
        r.position.set(-1.2, 0.64, 0.8);
        r.userData.phase = i / 3;
        world.add(r);
        ripples.push(r);
    }
    for (let i = 0; i < 5; i++) {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 12, 1, false, 0.4, Math.PI * 1.8), flat(0x3f9d3a));
        const a = i * 1.3 + 0.4, d = 1.6 + (i % 3) * 0.8;
        pad.position.set(Math.cos(a) * d * 1.2, 0.66, Math.sin(a) * d);
        pad.rotation.y = a;
        world.add(pad);
        if (i % 2 === 0) {
            const flower = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), flat(0xf7a8c8));
            flower.position.copy(pad.position).add(new THREE.Vector3(0.1, 0.1, 0));
            world.add(flower);
        }
    }

    // Voxel trees round the edge.
    const leafColors = night ? [0x3f8a44, 0x4c9a48, 0x357a3a] : [0x3e9f3a, 0x55b844, 0x2f8a37, 0x7ccf4a];
    const rng = mulberry(7);
    for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + rng() * 0.25 + 0.2;
        const d = 9.2 + rng() * 2.1;
        if (sections.some((_, k) => angleDiff(a, signAngle(k)) < 0.24)) continue;
        world.add(tree(Math.cos(a) * d, Math.sin(a) * d, 0.8 + rng() * 0.7, leafColors[i % leafColors.length]));
    }
    for (let i = 0; i < 26; i++) { // flowers and pebbles
        const a = rng() * Math.PI * 2, d = 5.5 + rng() * 6;
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), flat([0xffd43b, 0xff8787, 0xffffff, 0xb197fc, 0x9a9a9a][i % 5]));
        m.position.set(Math.cos(a) * d, 0.7, Math.sin(a) * d);
        world.add(m);
    }

    function tree(x, z, s, color) {
        const g = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.8, 0.45), flat(0x7a4b2a));
        trunk.position.y = 0.9;
        g.add(trunk);
        const sizes = [[1.9, 1.2], [1.4, 2.1], [0.85, 2.8]];
        sizes.forEach(([w, y]) => {
            const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, w), flat(color));
            leaf.position.y = y + 0.4;
            leaf.rotation.y = rng() * 0.5;
            leaf.castShadow = true;
            g.add(leaf);
        });
        trunk.castShadow = true;
        g.position.set(x, 0.6, z);
        g.scale.setScalar(s);
        g.userData.sway = rng() * Math.PI * 2;
        return g;
    }

    /* ---------- clouds ---------- */
    const clouds = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({ color: night ? 0x8090c0 : 0xffffff, flatShading: true, roughness: 1, transparent: true, opacity: night ? 0.55 : 0.95 });
    for (let i = 0; i < 9; i++) {
        const c = new THREE.Group();
        const n = 3 + Math.floor(rng() * 3);
        for (let k = 0; k < n; k++) {
            const b = new THREE.Mesh(new THREE.BoxGeometry(2 + rng() * 2.5, 1 + rng() * 1.2, 1.6 + rng() * 1.6), cloudMat);
            b.position.set(k * 1.6 - n * 0.8, rng() * 0.6, rng() * 1.2);
            c.add(b);
        }
        const a = (i / 9) * Math.PI * 2, d = 50 + rng() * 25;
        c.position.set(Math.cos(a) * d, 2 + rng() * 14, Math.sin(a) * d);
        c.scale.setScalar(1.6 + rng());
        c.userData = { a, d, speed: 0.008 + rng() * 0.01 };
        clouds.add(c);
    }
    scene.add(clouds);

    /* ---------- fireflies (night) / butterflies (day) ---------- */
    const flyCount = night ? 60 : 18;
    const flyPos = new Float32Array(flyCount * 3);
    const flySeed = Array.from({ length: flyCount }, () => [rng() * Math.PI * 2, 3 + rng() * 8, 1 + rng() * 3, rng() * 10]);
    const flyGeo = new THREE.BufferGeometry();
    flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
    const flies = new THREE.Points(flyGeo, new THREE.PointsMaterial({
        map: glowTexture(night ? '#d8ff7a' : '#ffffff'), color: night ? 0xeaff9a : 0xffffff, size: night ? 0.55 : 0.3,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    world.add(flies);

    /* ---------- signposts ---------- */
    function signAngle(i) { return (i / sections.length) * Math.PI * 2 + Math.PI / 2; }
    const signs = sections.map((s, i) => {
        const a = signAngle(i), d = 9.4;
        const g = new THREE.Group();
        g.position.set(Math.cos(a) * d, 0.6, Math.sin(a) * d);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3, 0.28), flat(0x8b5a2b));
        post.position.y = 1.5;
        post.castShadow = true;
        g.add(post);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.08, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(s.color), transparent: true, opacity: 0 }));
        base.position.y = 0.05;
        g.add(base);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 9, 32, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(s.color), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, map: beamTexture() }));
        beam.position.y = 4.5;
        g.add(beam);
        const idle = pillTexture(s, false), active = pillTexture(s, true);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: idle, transparent: true, depthWrite: false, depthTest: false, fog: false }));
        sprite.center.set(0.5, 0);
        sprite.position.y = 3.1;
        sprite.userData.index = i;
        sprite.renderOrder = 10 + i;
        g.add(sprite);
        world.add(g);
        return { g, sprite, idle, active, base, beam, scale: 1, angle: a };
    });

    // Redraw labels once the web font arrives.
    document.fonts?.ready.then(() => signs.forEach((s, i) => {
        s.idle.dispose(); s.active.dispose();
        s.idle = pillTexture(sections[i], false); s.active = pillTexture(sections[i], true);
        s.sprite.material.map = i === sel ? s.active : s.idle;
    }));

    /* ---------- camera ---------- */
    let sel = 0, hover = -1, isOpen = false;
    let az = signAngle(0), azTarget = az, dist = 34, distTarget = 34;
    const lookAt = new THREE.Vector3(0, 1.5, 0), lookTarget = lookAt.clone();
    const look = { x: 0, y: 0, mx: 0, my: 0 };

    function select(i, silent = false) {
        if (i < 0) return;
        sel = (i + sections.length) % sections.length;
        // turn the shortest way round
        let target = signAngle(sel);
        while (target - azTarget > Math.PI) target -= Math.PI * 2;
        while (target - azTarget < -Math.PI) target += Math.PI * 2;
        azTarget = target;
        signs.forEach((s, k) => { s.sprite.material.map = k === sel ? s.active : s.idle; });
        onFocus?.(sel);
        if (!silent) blip();
    }
    function setOpen(open) {
        isOpen = open;
        distTarget = open ? 18 : 34;
        const s = signs[sel].g.position;
        lookTarget.set(open ? s.x * 0.5 : 0, open ? 3.5 : 1.5, open ? s.z * 0.5 : 0);
    }

    /* ---------- pointer ---------- */
    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2(9, 9);
    function pick(e) {
        const r = canvas.getBoundingClientRect();
        ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ptr, camera);
        const hit = ray.intersectObjects(signs.map((s) => s.sprite))[0];
        return hit ? hit.object.userData.index : -1;
    }
    const onMove = (e) => {
        look.mx = (e.clientX / window.innerWidth) * 2 - 1;
        look.my = (e.clientY / window.innerHeight) * 2 - 1;
        if (isOpen) return;
        hover = pick(e);
        canvas.style.cursor = hover >= 0 ? 'pointer' : '';
    };
    const onClick = (e) => {
        if (isOpen) return;
        const i = pick(e);
        if (i < 0) return;
        if (i !== sel) select(i);
        setTimeout(() => onOpen?.(sel), i !== sel ? 450 : 0);
    };
    let wheelLock = 0;
    const onWheel = (e) => {
        if (isOpen) return;
        const now = performance.now();
        if (now < wheelLock || Math.abs(e.deltaY) < 8) return;
        wheelLock = now + 280;
        select(sel + Math.sign(e.deltaY));
    };
    let touchX = null;
    const onTouchStart = (e) => { touchX = e.touches[0].clientX; };
    const onTouchEnd = (e) => {
        if (touchX == null || isOpen) return;
        const dx = e.changedTouches[0].clientX - touchX;
        if (Math.abs(dx) > 40) select(sel + (dx < 0 ? 1 : -1));
        touchX = null;
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('wheel', onWheel, { passive: true });
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchend', onTouchEnd);

    /* ---------- loop ---------- */
    function resize() {
        const w = window.innerWidth, h = window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.fov = w / h < 1.2 ? 55 : 42;
        camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);
    resize();

    const clock = new THREE.Clock();
    let raf = 0, alive = true;
    function frame() {
        if (!alive) return;
        raf = requestAnimationFrame(frame);
        if (document.hidden) return;
        const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
        const k = 1 - Math.pow(0.0015, dt);

        az += (azTarget - az) * k * 0.9;
        dist += (distTarget - dist) * k * 0.8;
        lookAt.lerp(lookTarget, k * 0.8);
        look.x += ((look.mx * 0.08 + look.rx) - look.x) * k * 0.5;
        look.y += ((look.my * 0.05 + look.ry) - look.y) * k * 0.5;
        const elev = 0.34 + look.y * 0.25 + (isOpen ? -0.06 : 0);
        const a = az + look.x * 0.5;
        camera.position.set(Math.cos(a) * dist * Math.cos(elev), 2 + Math.sin(elev) * dist + Math.sin(t * 0.4) * 0.25, Math.sin(a) * dist * Math.cos(elev));
        camera.lookAt(lookAt);

        world.position.y = Math.sin(t * 0.6) * 0.25;
        world.rotation.z = Math.sin(t * 0.3) * 0.01;

        signs.forEach((s, i) => {
            const on = i === sel;
            const want = on ? 1.25 : i === hover ? 1.15 : 1;
            s.scale += (want - s.scale) * k;
            s.sprite.scale.set(4.6 * s.scale, 1.45 * s.scale, 1);
            s.sprite.position.y = 3.1 + Math.sin(t * 1.6 + i) * 0.12 + (on ? 0.25 : 0);
            s.base.material.opacity += ((on ? 0.55 : 0) - s.base.material.opacity) * k;
            s.base.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
            s.beam.material.opacity += ((on ? 0.35 : 0) - s.beam.material.opacity) * k;
        });

        ripples.forEach((r) => {
            const p = (t * 0.35 + r.userData.phase) % 1;
            r.scale.setScalar(0.4 + p * 2.6);
            r.material.opacity = (1 - p) * 0.45;
        });

        clouds.children.forEach((c) => {
            c.userData.a += c.userData.speed * dt;
            c.position.x = Math.cos(c.userData.a) * c.userData.d;
            c.position.z = Math.sin(c.userData.a) * c.userData.d;
        });

        flySeed.forEach(([a0, d, h, ph], i) => {
            const a1 = a0 + t * 0.08 + Math.sin(t * 0.7 + ph) * 0.2;
            flyPos[i * 3] = Math.cos(a1) * d;
            flyPos[i * 3 + 1] = 0.8 + h + Math.sin(t * 1.3 + ph) * 0.6;
            flyPos[i * 3 + 2] = Math.sin(a1) * d;
        });
        flyGeo.attributes.position.needsUpdate = true;
        flies.material.opacity = night ? 0.6 + Math.sin(t * 4) * 0.3 : 0.8;

        renderer.render(scene, camera);
    }
    look.rx = 0; look.ry = 0;
    select(0, true);
    frame();

    /* ---------- sound: a tiny blip on selection (only after the visitor has interacted) ---------- */
    let ac = null;
    function blip() {
        try {
            ac ||= new (window.AudioContext || window.webkitAudioContext)();
            if (ac.state !== 'running') return;
            const o = ac.createOscillator(), g = ac.createGain();
            o.type = 'triangle';
            o.frequency.setValueAtTime(660 + sel * 40, ac.currentTime);
            o.frequency.exponentialRampToValueAtTime(990 + sel * 40, ac.currentTime + 0.06);
            g.gain.setValueAtTime(0.04, ac.currentTime);
            g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.12);
            o.connect(g).connect(ac.destination);
            o.start(); o.stop(ac.currentTime + 0.13);
        } catch { /* audio is optional */ }
    }
    const unlock = () => ac?.resume?.();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    return {
        select: (i, silent) => { if (i !== sel) select(i, silent); },
        next: () => select(sel + 1),
        prev: () => select(sel - 1),
        open: () => onOpen?.(sel),
        setOpen,
        look: (x, y) => { look.rx = x * 0.9; look.ry = y * 0.6; },
        dispose() {
            alive = false;
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', resize);
            window.removeEventListener('pointerdown', unlock);
            window.removeEventListener('keydown', unlock);
            canvas.removeEventListener('pointermove', onMove);
            canvas.removeEventListener('click', onClick);
            canvas.removeEventListener('wheel', onWheel);
            canvas.removeEventListener('touchstart', onTouchStart);
            canvas.removeEventListener('touchend', onTouchEnd);
            scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => { m.map?.dispose(); m.dispose(); }); });
            renderer.dispose();
            ac?.close?.();
        }
    };
}

/* ---------- helpers ---------- */
function angleDiff(a, b) { const d = Math.abs(((a - b) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI); return d; }

function mulberry(seed) {
    return () => {
        seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function jitter(geo, amount, filter) {
    const p = geo.attributes.position, v = new THREE.Vector3(), r = mulberry(geo.uuid.length * 31 + p.count);
    const seen = new Map();
    for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        if (!filter(v)) continue;
        const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
        if (!seen.has(key)) seen.set(key, [(r() - 0.5) * amount, (r() - 0.5) * amount, (r() - 0.5) * amount]);
        const [dx, dy, dz] = seen.get(key);
        p.setXYZ(i, v.x + dx, v.y + dy * 0.5, v.z + dz);
    }
    geo.computeVertexNormals();
}

function glowTexture(color) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, color);
    grd.addColorStop(0.25, color + 'aa');
    grd.addColorStop(1, color + '00');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

function beamTexture() {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 128);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 4, 128);
    return new THREE.CanvasTexture(c);
}

// Draw a Pond-style glossy pill button onto a canvas, to use as a sign.
function pillTexture(section, active) {
    const W = 640, H = 200, r = H / 2 - 14;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const x = 12, y = 12, w = W - 24, h = H - 30;
    const path = () => { g.beginPath(); g.roundRect(x, y, w, h, r); };

    g.save();
    g.shadowColor = 'rgba(0,40,20,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
    path();
    const body = g.createLinearGradient(0, y, 0, y + h);
    if (active) { body.addColorStop(0, '#8ae895'); body.addColorStop(0.48, '#39b54f'); body.addColorStop(0.52, '#23913a'); body.addColorStop(1, '#1c7d30'); }
    else { body.addColorStop(0, '#ffffff'); body.addColorStop(0.55, '#f2f8f3'); body.addColorStop(1, '#dbeadf'); }
    g.fillStyle = body;
    g.fill();
    g.restore();

    path();
    g.lineWidth = 5;
    g.strokeStyle = active ? '#176b28' : '#c9dccd';
    g.stroke();

    // gloss
    g.save();
    g.beginPath();
    g.roundRect(x + 26, y + 8, w - 52, h * 0.42, h * 0.21);
    const gl = g.createLinearGradient(0, y + 8, 0, y + 8 + h * 0.42);
    gl.addColorStop(0, `rgba(255,255,255,${active ? 0.75 : 0.95})`);
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl;
    g.fill();
    g.restore();

    g.textBaseline = 'middle';
    g.font = '84px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    const label = section.label;
    g.font = '800 82px Rubik, "Segoe UI", system-ui, sans-serif';
    const lw = g.measureText(label).width;
    g.font = '78px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    const iconW = g.measureText(section.icon).width + 22, total = iconW + lw;
    const sx = (W - total) / 2;
    g.font = '78px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.fillText(section.icon, sx, y + h / 2 + 4);
    g.font = '800 82px Rubik, "Segoe UI", system-ui, sans-serif';
    if (active) { g.fillStyle = 'rgba(0,60,20,.45)'; g.fillText(label, sx + iconW, y + h / 2 + 7); }
    g.fillStyle = active ? '#ffffff' : '#23432b';
    g.fillText(label, sx + iconW, y + h / 2 + 4);

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}
