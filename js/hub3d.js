// The 3D view: a console-style home screen. Section tiles sit on a ring that turns to bring the
// selected one to the front, over a dark backdrop of flowing light ribbons whose colour follows
// the selected tile. Opening a tile pushes the camera in and the display slides up over it.

import * as THREE from './santa-sled/vendor/three.module.min.js';
import { audioContext } from './music.js';
import { PADS } from './controllers.js';

export function createHub(canvas, sections, { onFocus, onOpen }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

    /* ---------- backdrop: gradient + flowing ribbons, tinted by the selected section ---------- */
    const tint = new THREE.Color(sections[0].color);
    const bg = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
            depthWrite: false, depthTest: false,
            uniforms: { uTime: { value: 0 }, uTint: { value: tint }, uAspect: { value: 1 } },
            vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.999, 1.0); }',
            fragmentShader: `
                uniform float uTime; uniform vec3 uTint; uniform float uAspect; varying vec2 vUv;
                float ribbon(vec2 p, float off, float amp, float freq, float speed, float width){
                    float y = 0.52 + sin(p.x*freq + uTime*speed + off)*amp + sin(p.x*freq*0.47 - uTime*speed*0.6 + off*2.0)*amp*0.6;
                    float d = abs(p.y - y);
                    return smoothstep(width, 0.0, d) * 0.55 + smoothstep(width*8.0, 0.0, d) * 0.12;
                }
                void main(){
                    vec2 p = vUv; p.x *= uAspect;
                    vec3 deep = mix(vec3(0.015,0.02,0.05), uTint*0.22, 0.55);
                    vec3 top = mix(vec3(0.03,0.04,0.09), uTint*0.45, 0.6);
                    vec3 col = mix(deep, top, smoothstep(0.0, 1.0, vUv.y));
                    float r = 0.0;
                    r += ribbon(p, 0.0, 0.08, 2.1, 0.22, 0.004);
                    r += ribbon(p, 1.7, 0.11, 1.6, 0.17, 0.003);
                    r += ribbon(p, 3.1, 0.06, 2.8, 0.27, 0.0025);
                    r += ribbon(p, 4.6, 0.13, 1.2, 0.12, 0.002) * 0.8;
                    col += mix(uTint, vec3(1.0), 0.45) * r;
                    float v = 1.0 - smoothstep(0.35, 1.1, length(vUv - vec2(0.5, 0.55)) * 1.3);
                    col *= 0.55 + 0.45 * v;
                    gl_FragColor = vec4(col, 1.0);
                }`
        })
    );
    bg.frustumCulled = false;
    bg.renderOrder = -10;
    scene.add(bg);

    // drifting motes
    const MOTES = 220;
    const motePos = new Float32Array(MOTES * 3);
    const moteSeed = [];
    for (let i = 0; i < MOTES; i++) moteSeed.push([Math.random() * 40 - 20, Math.random() * 14 - 4, -Math.random() * 30 + 2, Math.random() * 6.28, 0.15 + Math.random() * 0.35]);
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: glowTexture(), size: 0.22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff, opacity: 0.6 }));
    scene.add(motes);

    /* ---------- ring of elemental crystals ---------- */
    // Each section is a clear, faceted crystal with its element's energy swirling inside. The icon and
    // name float in the middle of the crystal; the selected one lifts, turns and glows.
    const N = sections.length;
    const R = 6.4;
    const ring = new THREE.Group();
    scene.add(ring);
    const TILE = 2.7;
    const CH = 1.8; // crystal centre height
    const crystalGeo = crystalGeometry();
    const contentGeo = new THREE.PlaneGeometry(2.5, 2.5);
    const reflectFade = fadeTexture();

    const tiles = sections.map((s, i) => {
        const a = (i / N) * Math.PI * 2;
        const pivot = new THREE.Group();
        pivot.rotation.y = a;
        ring.add(pivot);
        const holder = new THREE.Group();
        holder.position.z = R;
        pivot.add(holder);

        const col = new THREE.Color(s.color);
        const shell = new THREE.Group();
        shell.position.y = CH;
        holder.add(shell);
        const back = new THREE.Mesh(crystalGeo, crystalMaterial(col, THREE.BackSide));
        const front = new THREE.Mesh(crystalGeo, crystalMaterial(col, THREE.FrontSide));
        front.userData.index = i;
        shell.add(back, front);
        back.frustumCulled = front.frustumCulled = false;
        // two small shards at the foot of the big crystal
        const shards = [[-0.95, -1.15, 0.25, 0.42, 0.5], [0.85, -1.25, -0.2, 0.34, -0.45]].map(([x, y, z, sc, tilt]) => {
            const m = new THREE.Mesh(crystalGeo, crystalMaterial(col, THREE.FrontSide));
            m.position.set(x, y, z); m.scale.setScalar(sc); m.rotation.z = tilt;
            shell.add(m);
            return m;
        });

        const tex = tileTexture(s, false), texOn = tileTexture(s, true);
        const mesh = new THREE.Mesh(contentGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
        mesh.position.y = CH;
        mesh.userData.index = i;
        holder.add(mesh);

        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: col.clone().lerp(new THREE.Color('#fff'), 0.3), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        glow.scale.set(TILE * 2.6, TILE * 2.9, 1);
        glow.position.set(0, CH, -0.4);
        holder.add(glow);
        const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: col.clone().lerp(new THREE.Color('#fff'), 0.5), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
        core.scale.set(2.2, 2.8, 1);
        core.position.set(0, CH, -0.05);
        holder.add(core);

        // reflection on the floor: the crystal and its contents, mirrored and faded
        const refl = new THREE.Group();
        refl.scale.y = -1;
        refl.position.y = -0.08;
        holder.add(refl);
        const reflShell = new THREE.Mesh(crystalGeo, crystalMaterial(col, THREE.FrontSide, true));
        reflShell.position.y = CH;
        const reflContent = new THREE.Mesh(contentGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.22, alphaMap: reflectFade, depthWrite: false }));
        reflContent.position.y = CH;
        refl.add(reflShell, reflContent);

        return { s, holder, shell, back, front, shards, mesh, glow, core, refl, reflShell, reflContent, tex, texOn, lift: 0, scale: 1, spin: Math.random() * 6, shatter: 0 };
    });

    // The Credits crystal holds real controllers through the generations instead of an icon, cycling
    // like the badge on the Credits page. Two photo planes take turns: one spins out as the next springs in.
    const padShow = (() => {
        const tile = tiles.find((tl) => tl.s.id === 'credits');
        if (!tile) return null;
        const geo = new THREE.PlaneGeometry(1, 1);
        const make = () => {
            const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 }));
            m.position.set(0, CH + 0.27, 0.02);
            tile.holder.add(m);
            return m;
        };
        const planes = [make(), make()];
        const texs = new Array(PADS.length).fill(null);
        PADS.forEach(([, , src], k) => loadKeyed(src).then((tx) => { texs[k] = tx; }).catch(() => {}));
        return { tile, planes, texs, cur: -1, front: 0, p: 1, next: 0 };
    })();
    function stepPads(dt, vis) {
        const ps = padShow;
        if (!ps) return;
        ps.next -= dt;
        if (ps.next <= 0) {
            // advance to the next photo that has loaded
            for (let n = 1; n <= PADS.length; n++) {
                const k = (ps.cur + n) % PADS.length;
                if (ps.texs[k]) {
                    ps.cur = k; ps.front ^= 1; ps.p = 0;
                    const m = ps.planes[ps.front].material;
                    m.map = ps.texs[k]; m.needsUpdate = true;
                    break;
                }
            }
            ps.next = 2;
        }
        ps.p = Math.min(1, ps.p + dt / 0.75);
        const p = ps.p, back = 2.2, ease = 1 + (back + 1) * Math.pow(p - 1, 3) + back * Math.pow(p - 1, 2);
        const inn = ps.planes[ps.front], out = ps.planes[ps.front ^ 1];
        inn.material.opacity = Math.min(1, p * 1.6) * vis;
        const si = inn.material.map?.userData.size || [1, 1], so = out.material.map?.userData.size || [1, 1];
        const ki = 0.6 + 0.4 * ease, ko = 1 + 0.25 * p;
        inn.scale.set(si[0] * ki, si[1] * ki, 1);
        inn.rotation.z = -0.25 * (1 - p);
        out.material.opacity = out.material.map ? (1 - Math.min(1, p * 1.8)) * vis : 0;
        out.scale.set(so[0] * ko, so[1] * ko, 1);
        out.rotation.z = 0.21 * p;
        inn.renderOrder = out.renderOrder = ps.tile.mesh.renderOrder;
    }

    const floor = new THREE.Mesh(new THREE.RingGeometry(R - 0.2, R + 0.2, 128), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.04;
    ring.add(floor);
    const spot = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), new THREE.MeshBasicMaterial({ map: glowTexture(), color: tint.clone(), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(0, -0.03, R);
    scene.add(spot);

    document.fonts?.ready.then(() => tiles.forEach((t, i) => {
        t.tex.dispose(); t.texOn.dispose();
        t.tex = tileTexture(t.s, false); t.texOn = tileTexture(t.s, true);
        applyTex(t, i === sel);
    }));
    function applyTex(t, on) {
        t.mesh.material.map = on ? t.texOn : t.tex;
        t.reflContent.material.map = t.mesh.material.map;
        t.mesh.material.needsUpdate = t.reflContent.material.needsUpdate = true;
    }

    /* ---------- state ---------- */
    let sel = 0, hover = -1, isOpen = false;
    let rot = 0, rotTarget = 0;
    let push = 0, pushTarget = 0;
    const look = { x: 0, y: 0, mx: 0, my: 0, rx: 0, ry: 0 };
    const tintTarget = tint.clone();

    function select(i, silent = false) {
        const dir = Math.sign(i - sel) || 1;
        sel = ((i % N) + N) % N;
        let target = -(sel / N) * Math.PI * 2;
        while (target - rotTarget > Math.PI) target -= Math.PI * 2;
        while (target - rotTarget < -Math.PI) target += Math.PI * 2;
        rotTarget = target;
        tintTarget.set(sections[sel].color);
        tiles.forEach((t, k) => applyTex(t, k === sel));
        onFocus?.(sel);
        if (!silent) blip(sel, dir);
    }
    let reformAt = 0, wasOpen = false;
    function setOpen(open) {
        isOpen = open;
        pushTarget = open ? 1 : 0;
        // closing: give the window a moment to shrink back into the crystal before the shards return
        if (!open) reformAt = t + 0.32;
        if (open !== wasOpen) playShatter(!open);
        wasOpen = open;
    }

    /* ---------- pointer, wheel, touch ---------- */
    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    function pick(e) {
        const r = canvas.getBoundingClientRect();
        ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ptr, camera);
        const hit = ray.intersectObjects(tiles.map((t) => t.front))[0];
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
        if (i === sel) onOpen?.(sel); else select(i);
    };
    let wheelLock = 0;
    const onWheel = (e) => {
        if (isOpen) return;
        const now = performance.now();
        const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (now < wheelLock || Math.abs(d) < 8) return;
        wheelLock = now + 240;
        select(sel + Math.sign(d));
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
        camera.fov = w / h < 1.3 ? 52 : 36;
        camera.updateProjectionMatrix();
        bg.material.uniforms.uAspect.value = w / h;
    }
    window.addEventListener('resize', resize);
    resize();

    let last = performance.now(), t = 0, raf = 0, alive = true, paused = false;
    const white = new THREE.Color('#fff');
    function frame(now) {
        if (!alive) return;
        raf = requestAnimationFrame(frame);
        if (document.hidden || paused) { last = now; return; }
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now; t += dt;
        const k = 1 - Math.pow(0.002, dt);

        rot += (rotTarget - rot) * k;
        ring.rotation.y = rot;
        push += (pushTarget - push) * k * 0.8;
        tint.lerp(tintTarget, k * 0.6);
        spot.material.color.copy(tint);
        bg.material.uniforms.uTime.value = t;

        look.x += ((look.mx * 0.6 + look.rx) - look.x) * k * 0.4;
        look.y += ((look.my * 0.35 + look.ry) - look.y) * k * 0.4;
        camera.position.set(look.x * 0.9, 5.6 - look.y * 0.6 - push * 2.4, R + 13.5 - push * 9.5);
        camera.lookAt(look.x * 0.25, 0.9 + push * 0.9, -1 + push * (R + 1));

        tiles.forEach((tile, i) => {
            const on = i === sel;
            const wantScale = on ? 1.22 : i === hover ? 1.06 : 0.92;
            tile.scale += (wantScale - tile.scale) * k;
            tile.lift += ((on ? 0.35 + Math.sin(t * 1.8) * 0.08 : 0) - tile.lift) * k;
            tile.holder.scale.setScalar(tile.scale);
            tile.holder.position.y = tile.lift;
            tile.glow.material.opacity += ((on ? 0.6 : 0) - tile.glow.material.opacity) * k;
            tile.core.material.opacity = (on ? 0.55 : 0.28) + Math.sin(t * 2.2 + i) * 0.08;
            const world = (i / N) * Math.PI * 2 + rot;
            tile.holder.rotation.y = -world - Math.sin(world) * 0.45;
            const facing = Math.cos(world);
            const vis = THREE.MathUtils.clamp(0.45 + (facing + 1) * 0.3, 0.45, 1);
            // the crystal turns slowly; the selected one turns a little faster and catches more light
            tile.spin += dt * (on ? 0.55 : 0.18);
            tile.shell.rotation.y = tile.spin;
            tile.reflShell.rotation.y = tile.spin;
            // contents of the crystals at the back fade out so they don't show through the front ones
            const inside = THREE.MathUtils.smoothstep(facing, -0.75, 0.2);
            tile.mesh.material.opacity = vis * inside;
            tile.reflContent.material.opacity = vis * inside * 0.2;
            tile.core.material.opacity *= 0.3 + inside * 0.7;
            // shatter when this crystal's window is open, reform when it closes
            const breaking = isOpen && on;
            if (breaking) tile.shatter = Math.min(1, tile.shatter + dt / 0.75);
            else if (t >= reformAt) tile.shatter = Math.max(0, tile.shatter - dt / 0.9);
            const sh = breaking ? 1 - Math.pow(1 - tile.shatter, 3) : tile.shatter * tile.shatter * (3 - 2 * tile.shatter);
            const intact = 1 - Math.min(1, sh * 2.5);
            tile.mesh.material.opacity *= intact;
            tile.reflContent.material.opacity *= intact;
            tile.core.material.opacity *= intact;
            const burst = 4 * sh * (1 - sh);
            tile.glow.scale.set(TILE * 2.6 * (1 + burst * 1.4), TILE * 2.9 * (1 + burst * 1.4), 1);
            tile.glow.material.opacity = Math.max(tile.glow.material.opacity, burst);
            for (const m of [tile.back, tile.front, ...tile.shards, tile.reflShell]) {
                const u = m.material.uniforms;
                u.uTime.value = t;
                u.uOn.value += ((on ? 1 : i === hover ? 0.5 : 0) - u.uOn.value) * k;
                u.uOpacity.value = vis;
                u.uShatter.value = sh;
            }
            const base = Math.round((facing + 1) * 10) * 4;
            tile.back.renderOrder = base; tile.mesh.renderOrder = base + 1;
            tile.front.renderOrder = base + 2; tile.shards.forEach((m) => { m.renderOrder = base + 2; });
            tile.reflShell.renderOrder = tile.reflContent.renderOrder = base - 1;
            if (padShow?.tile === tile) stepPads(dt, tile.mesh.material.opacity);
        });

        for (let i = 0; i < MOTES; i++) {
            const [x, y, z, ph, sp] = moteSeed[i];
            motePos[i * 3] = x + Math.sin(t * 0.2 + ph) * 0.8;
            motePos[i * 3 + 1] = ((y + t * sp + 4) % 18) - 4;
            motePos[i * 3 + 2] = z;
        }
        moteGeo.attributes.position.needsUpdate = true;
        motes.material.color.copy(tint).lerp(white, 0.6);

        renderer.render(scene, camera);
    }
    select(0, true);
    raf = requestAnimationFrame(frame);

    /* ---------- interface sounds (after the first interaction) ---------- */
    let ac = null;
    // Moving between crystals: a quiet tick, just an acknowledgement. A short click of filtered
    // noise with a faint glassy ping in it, nudged a little left or right with the turn.
    let tickNoise = null;
    function blip(i, dir = 1) {
        try {
            if (!ready()) return;
            const now = ac.currentTime;
            if (!tickNoise) {
                tickNoise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.03), ac.sampleRate);
                const d = tickNoise.getChannelData(0);
                for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / d.length, 6);
            }
            const pan = ac.createStereoPanner(); pan.pan.value = 0.25 * dir;
            pan.connect(ac.destination);
            const src = ac.createBufferSource(); src.buffer = tickNoise;
            const hp = ac.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3800; hp.Q.value = 0.9;
            const ng = ac.createGain(); ng.gain.value = 0.22;
            src.connect(hp).connect(ng).connect(pan);
            src.start(now);
            const o = ac.createOscillator(), g = ac.createGain();
            o.type = 'sine'; o.frequency.value = 2900 + (i % 3) * 120;
            g.gain.setValueAtTime(0.0001, now);
            g.gain.exponentialRampToValueAtTime(0.018, now + 0.002);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
            o.connect(g).connect(pan);
            o.start(now); o.stop(now + 0.07);
        } catch { /* sound is optional */ }
    }
    // Glass shatter, synthesised once: a sharp crack, a low thump and a spray of tiny glass chimes.
    // It plays forwards when a crystal breaks and backwards when it pulls itself back together.
    let shatterBuf = null, reformBuf = null;
    function makeShatter() {
        const sr = ac.sampleRate, len = Math.floor(sr * 1.4);
        const buf = ac.createBuffer(2, len, sr);
        const bits = Array.from({ length: 70 }, () => ({
            t0: Math.pow(Math.random(), 2.2) * 0.95, f: 2200 + Math.random() * 7000,
            d: 18 + Math.random() * 45, a: 0.08 + Math.random() * 0.22, pan: Math.random()
        }));
        let peak = 0;
        for (let ch = 0; ch < 2; ch++) {
            const out = buf.getChannelData(ch);
            let prev = 0;
            for (let i = 0; i < len; i++) {
                const t = i / sr;
                const n = Math.random() * 2 - 1;
                let v = (n - prev) * Math.exp(-t * 26) * 0.9; prev = n;       // crack (high-passed noise)
                v += Math.sin(2 * Math.PI * 85 * t) * Math.exp(-t * 16) * 0.55;  // thump
                for (const b of bits) {
                    const dt = t - b.t0;
                    if (dt < 0 || dt > 0.35) continue;
                    const g = b.a * Math.exp(-dt * b.d) * (ch ? b.pan : 1 - b.pan) * 2;
                    v += g * (Math.sin(2 * Math.PI * b.f * dt) + 0.4 * Math.sin(2 * Math.PI * b.f * 1.51 * dt));
                }
                out[i] = v;
                peak = Math.max(peak, Math.abs(v));
            }
        }
        const rev = ac.createBuffer(2, len, sr);
        for (let ch = 0; ch < 2; ch++) {
            const a = buf.getChannelData(ch), r = rev.getChannelData(ch);
            for (let i = 0; i < len; i++) { a[i] *= 0.9 / peak; }
            for (let i = 0; i < len; i++) r[i] = a[len - 1 - i];
        }
        shatterBuf = buf; reformBuf = rev;
    }
    function playShatter(reverse) {
        try {
            if (!ready()) return;
            if (!shatterBuf) makeShatter();
            const src = ac.createBufferSource();
            src.buffer = reverse ? reformBuf : shatterBuf;
            const g = ac.createGain(); g.gain.value = 0.32;
            src.connect(g).connect(ac.destination);
            src.start();
        } catch { /* sound is optional */ }
    }
    const unlock = () => { try { ac = audioContext(); ac.resume(); if (!shatterBuf) setTimeout(() => { if (!shatterBuf) makeShatter(); }, 300); } catch { /* ignore */ } };
    const ready = () => { try { ac ||= audioContext(); if (ac.state !== 'running') ac.resume(); return ac.state === 'running'; } catch { return false; } };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    if (audioContext().state === 'running') unlock();

    return {
        select: (i, silent) => { if (i !== sel) select(i, silent); },
        next: () => select(sel + 1),
        prev: () => select(sel - 1),
        open: () => onOpen?.(sel),
        setOpen,
        // redraw the crystals' captions (after the totals load)
        refreshLabels() { tiles.forEach((tl, i) => { tl.tex.dispose(); tl.texOn.dispose(); tl.tex = tileTexture(tl.s, false); tl.texOn = tileTexture(tl.s, true); applyTex(tl, i === sel); }); },
        // stop drawing while something else has the screen (the Santa game)
        pause(p) { paused = p; },
        // where the drifting motes are on screen right now, so a 2D starfield can pick up from them
        screenStars() {
            const v = new THREE.Vector3(), out = [];
            for (let i = 0; i < MOTES; i++) {
                v.set(motePos[i * 3], motePos[i * 3 + 1], motePos[i * 3 + 2]).project(camera);
                if (v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1) out.push({ x: (v.x + 1) / 2, y: (1 - v.y) / 2, near: 1 - v.z });
            }
            return out;
        },
        look: (x, y) => { look.rx = x * 1.2; look.ry = y * 0.8; },
        dispose() {
            alive = false;
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', resize);
            window.removeEventListener('pointerdown', unlock, true);
            window.removeEventListener('keydown', unlock, true);
            canvas.removeEventListener('pointermove', onMove);
            canvas.removeEventListener('click', onClick);
            canvas.removeEventListener('wheel', onWheel);
            canvas.removeEventListener('touchstart', onTouchStart);
            canvas.removeEventListener('touchend', onTouchEnd);
            tiles.forEach((tl) => { tl.tex.dispose(); tl.texOn.dispose(); });
            scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => { m.map?.dispose(); m.alphaMap?.dispose(); m.dispose(); }); });
            renderer.dispose();
        }
    };
}

/* ---------- helpers ---------- */
// Load a product photo and cut away its white studio background (flood fill from the edges, so white
// parts of the controller itself stay), leaving the controller floating on transparency.
function loadKeyed(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            const w = img.naturalWidth, h = img.naturalHeight;
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            const g = c.getContext('2d', { willReadFrequently: true });
            g.drawImage(img, 0, 0);
            let data;
            try { data = g.getImageData(0, 0, w, h); } catch (e) { reject(e); return; }
            const d = data.data, seen = new Uint8Array(w * h), stack = [];
            const bg = (i) => { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; return Math.min(r, gg, b) > 222 && Math.max(r, gg, b) - Math.min(r, gg, b) < 18; };
            for (let x = 0; x < w; x++) stack.push(x, x + (h - 1) * w);
            for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
            while (stack.length) {
                const i = stack.pop();
                if (seen[i] || !bg(i)) continue;
                seen[i] = 1;
                d[i * 4 + 3] = 0;
                const x = i % w, y = (i / w) | 0;
                if (x > 0) stack.push(i - 1); if (x < w - 1) stack.push(i + 1);
                if (y > 0) stack.push(i - w); if (y < h - 1) stack.push(i + w);
            }
            // soften the cut edge
            for (let i = 0; i < w * h; i++) {
                if (seen[i]) continue;
                const x = i % w, y = (i / w) | 0;
                if ((x > 0 && seen[i - 1]) || (x < w - 1 && seen[i + 1]) || (y > 0 && seen[i - w]) || (y < h - 1 && seen[i + w])) d[i * 4 + 3] = 150;
            }
            g.putImageData(data, 0, 0);
            const t = new THREE.CanvasTexture(c);
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = 4;
            // fit inside a 1.55 x 1.2 box, keeping the photo's shape
            const a = w / h;
            t.userData.size = a > 1.55 / 1.2 ? [1.55, 1.55 / a] : [1.2 * a, 1.2];
            resolve(t);
        };
        img.onerror = reject;
        img.src = src;
    });
}

// A six-sided crystal with a long point on top and a short one underneath, flattened a little so
// it presents a broad face to the camera.
function crystalGeometry() {
    const pts = [[0, -1.75], [0.92, -1.0], [1.04, 0.8], [0, 1.95]].map(([x, y]) => new THREE.Vector2(x, y));
    const lathe = new THREE.LatheGeometry(pts, 6);
    lathe.scale(1, 1, 0.62);
    const src = lathe.toNonIndexed().attributes.position;
    // Split every face into four, so the crystal breaks into plenty of shards. Each triangle is one
    // shard: it carries its own centre, a random direction and a random amount for the shatter.
    const v = (i) => new THREE.Vector3().fromBufferAttribute(src, i);
    const tris = [];
    for (let i = 0; i < src.count; i += 3) {
        const a = v(i), b = v(i + 1), c = v(i + 2);
        const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
        tris.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
    }
    const pos = [], cen = [], dir = [], rnd = [];
    for (const t of tris) {
        const cc = t[0].clone().add(t[1]).add(t[2]).multiplyScalar(1 / 3);
        const d = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
        const r = Math.random();
        for (const p of t) { pos.push(p.x, p.y, p.z); cen.push(cc.x, cc.y, cc.z); dir.push(d.x, d.y, d.z); rnd.push(r); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aCentroid', new THREE.Float32BufferAttribute(cen, 3));
    g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3));
    g.setAttribute('aRand', new THREE.Float32BufferAttribute(rnd, 1));
    g.computeBoundingSphere();
    return g;
}

// Clear glass with a fresnel rim, sharp facet highlights and slow coloured energy inside.
function crystalMaterial(color, side, mirrored = false) {
    return new THREE.ShaderMaterial({
        side, transparent: true, depthWrite: false,
        uniforms: {
            uColor: { value: color.clone() },
            uLight: { value: color.clone().lerp(new THREE.Color('#ffffff'), 0.55) },
            uTime: { value: 0 }, uOn: { value: 0 }, uOpacity: { value: 1 },
            uBack: { value: side === THREE.BackSide ? 1 : 0 }, uMirror: { value: mirrored ? 1 : 0 }, uShatter: { value: 0 }
        },
        vertexShader: `
            attribute vec3 aCentroid; attribute vec3 aDir; attribute float aRand;
            uniform float uShatter;
            varying vec3 vView; varying vec3 vLocal;
            mat3 rot(vec3 ax, float a){
                ax = normalize(ax); float s = sin(a), c = cos(a), o = 1.0 - c;
                return mat3(o*ax.x*ax.x + c, o*ax.x*ax.y + ax.z*s, o*ax.z*ax.x - ax.y*s,
                            o*ax.x*ax.y - ax.z*s, o*ax.y*ax.y + c, o*ax.y*ax.z + ax.x*s,
                            o*ax.z*ax.x + ax.y*s, o*ax.y*ax.z - ax.x*s, o*ax.z*ax.z + c);
            }
            void main(){
                float s = uShatter;
                // each shard tumbles about its own centre and flies outward and toward the camera
                vec3 p = aCentroid + rot(aDir, s * (3.0 + aRand * 7.0)) * (position - aCentroid) * (1.0 - s * 0.3);
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                vec3 outward = normalize((modelViewMatrix * vec4(aCentroid * vec3(1.0, 0.45, 1.0), 0.0)).xyz + aDir * 0.45 + 1e-4);
                mv.xyz += (outward * (1.6 + aRand * 4.0) + vec3(0.0, 0.0, 2.0 + aRand * 6.0)) * s;
                mv.y -= s * s * 1.4;
                vView = mv.xyz; vLocal = position;
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: `
            uniform vec3 uColor; uniform vec3 uLight; uniform float uTime, uOn, uOpacity, uBack, uMirror, uShatter;
            varying vec3 vView; varying vec3 vLocal;
            void main(){
                vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
                vec3 v = normalize(-vView);
                if (dot(n, v) < 0.0) n = -n;
                float ndv = clamp(dot(n, v), 0.0, 1.0);
                float fres = pow(1.0 - ndv, 2.2);
                vec3 L1 = normalize(vec3(-0.5, 0.9, 0.7)), L2 = normalize(vec3(0.8, 0.2, 0.5));
                float spec = pow(max(dot(n, normalize(L1 + v)), 0.0), 60.0) * 1.6 + pow(max(dot(n, normalize(L2 + v)), 0.0), 24.0) * 0.5;
                // elemental energy drifting up through the crystal
                float e = sin(vLocal.y * 3.4 - uTime * 1.3 + sin(vLocal.x * 4.0 + uTime * 0.7) * 1.4) * 0.5 + 0.5;
                e *= sin(vLocal.y * 1.7 + vLocal.x * 2.3 - uTime * 0.8) * 0.5 + 0.5;
                float h = smoothstep(-1.8, 2.0, vLocal.y);
                vec3 body = mix(uColor * 0.8, uLight, h * 0.7);
                vec3 col = body * (0.45 + e * (0.5 + uOn * 0.6)) + uLight * fres * (1.1 + uOn * 0.6) + vec3(1.0) * spec;
                float a = 0.12 + fres * 0.55 + spec * 0.7 + e * (0.08 + uOn * 0.1) + uOn * 0.05;
                col += uLight * uShatter * 0.6;
                a = mix(a, a + 0.25, uShatter) * (1.0 - smoothstep(0.55, 1.0, uShatter));
                if (uBack > 0.5) { col *= 0.6; a *= 0.55; }
                if (uMirror > 0.5) a *= 0.22 * (1.0 - smoothstep(-1.9, 0.6, vLocal.y));
                gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uOpacity);
                #include <colorspace_fragment>
            }`
    });
}
function roundedPlane(w, h, r) {
    const s = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ShapeGeometry(s, 8);
    const uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x) / w, (p.getY(i) - y) / h);
    return g;
}

function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.3, 'rgba(255,255,255,.45)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
}

function fadeTexture() {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 128);
    grd.addColorStop(0, '#000');
    grd.addColorStop(0.55, '#000');
    grd.addColorStop(1, '#fff');
    g.fillStyle = grd;
    g.fillRect(0, 0, 4, 128);
    return new THREE.CanvasTexture(c);
}

// What floats inside a crystal: the section's icon, name and caption on a transparent background.
function tileTexture(s, on) {
    const S = 512;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const glowCol = '#' + new THREE.Color(s.color).lerp(new THREE.Color('#fff'), 0.4).getHexString();
    g.textAlign = 'center';
    g.textBaseline = 'middle';

    g.shadowColor = glowCol; g.shadowBlur = on ? 48 : 26;
    g.font = '150px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.globalAlpha = on ? 1 : 0.88;
    if (s.id !== 'credits') g.fillText(s.icon, S / 2, S * 0.4);

    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 14; g.shadowOffsetY = 3;
    g.fillStyle = '#fff';
    g.font = '800 64px Rubik, "Segoe UI", system-ui, sans-serif';
    g.fillText(s.label, S / 2, S * 0.68);
    g.shadowColor = glowCol; g.shadowBlur = on ? 22 : 0; g.shadowOffsetY = 0;
    g.fillText(s.label, S / 2, S * 0.68);
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 10; g.shadowOffsetY = 2;
    g.font = '600 30px Inter, "Segoe UI", system-ui, sans-serif';
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.fillText(s.tile || '', S / 2, S * 0.79);

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
}
