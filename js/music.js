// Ethereal background music, made live with the Web Audio API (no audio files): slow evolving pad
// chords, a soft low drone, and glassy bell notes that drift through a long echo and reverb.
// Browsers only allow sound after a click or key press, so it starts on the first interaction.

const CHORDS = [
    // D lydian-ish, slow and open: Dmaj9, Bm11, Gmaj7#11, Aadd9 (MIDI notes)
    [50, 57, 61, 64, 69],
    [47, 54, 57, 62, 64],
    [43, 50, 54, 61, 66],
    [45, 52, 57, 59, 64]
];
const BELLS = [74, 76, 78, 81, 83, 85, 86, 88, 90, 93];
const CHORD_SECONDS = 9;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

let ac = null, master = null, bus = null, playing = false, timers = [], chordIx = 0;
const listeners = [];

function build() {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain();
    master.gain.value = 0;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20; comp.ratio.value = 3;
    master.connect(comp).connect(ac.destination);

    // reverb: a generated, slowly decaying noise impulse
    const verb = ac.createConvolver();
    const len = ac.sampleRate * 6;
    const ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    verb.buffer = ir;
    const wet = ac.createGain(); wet.gain.value = 0.85;
    const dry = ac.createGain(); dry.gain.value = 0.35;
    verb.connect(wet).connect(master);
    dry.connect(master);

    // a long, dark echo for the bells
    const delay = ac.createDelay(2); delay.delayTime.value = 0.62;
    const fb = ac.createGain(); fb.gain.value = 0.48;
    const tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2400;
    delay.connect(tone).connect(fb).connect(delay);
    tone.connect(verb);

    bus = { verb, dry, delay };
}

function pad(notes, at, dur) {
    const filt = ac.createBiquadFilter();
    filt.type = 'lowpass'; filt.Q.value = 0.7;
    filt.frequency.setValueAtTime(500, at);
    filt.frequency.linearRampToValueAtTime(1500, at + dur * 0.5);
    filt.frequency.linearRampToValueAtTime(600, at + dur + 3);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(0.05, at + 3.5);
    g.gain.setValueAtTime(0.05, at + dur - 0.5);
    g.gain.linearRampToValueAtTime(0.0001, at + dur + 3.5);
    filt.connect(g);
    g.connect(bus.verb); g.connect(bus.dry);
    for (const n of notes) {
        for (const det of [-7, 6]) {
            const o = ac.createOscillator();
            o.type = n < 48 ? 'sine' : 'triangle';
            o.frequency.value = hz(n);
            o.detune.value = det;
            const v = ac.createGain(); v.gain.value = n < 48 ? 1.4 : 0.55;
            o.connect(v).connect(filt);
            o.start(at); o.stop(at + dur + 4);
        }
    }
}

function bell(at) {
    const n = BELLS[Math.floor(Math.random() * BELLS.length)];
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.045, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 3.2);
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (pan) pan.pan.value = Math.random() * 1.4 - 0.7;
    const out = pan ? (g.connect(pan), pan) : g;
    out.connect(bus.delay); out.connect(bus.verb); out.connect(bus.dry);
    [[1, 'sine', 1], [2.76, 'sine', 0.25], [5.4, 'sine', 0.08]].forEach(([mul, type, amp]) => {
        const o = ac.createOscillator();
        o.type = type; o.frequency.value = hz(n) * mul;
        const v = ac.createGain(); v.gain.value = amp;
        o.connect(v).connect(g);
        o.start(at); o.stop(at + 3.4);
    });
}

function schedule() {
    if (!playing) return;
    const now = ac.currentTime + 0.05;
    pad(CHORDS[chordIx % CHORDS.length], now, CHORD_SECONDS);
    chordIx++;
    // a few bells scattered through this chord
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) bell(now + 1 + Math.random() * (CHORD_SECONDS - 1.5));
    timers.push(setTimeout(schedule, CHORD_SECONDS * 1000));
}

// One shared audio context for the whole site (music, menu sounds, the crystal shatter), so that a
// single click, key press or button press unlocks all of it.
export function audioContext() { if (!ac) build(); return ac; }

export const Music = {
    get on() { return playing; },
    onChange(fn) { listeners.push(fn); },
    async start() {
        if (playing) return;
        try {
            if (!ac) build();
            await ac.resume();
        } catch { return; }
        if (ac.state !== 'running') return;
        playing = true;
        master.gain.cancelScheduledValues(ac.currentTime);
        master.gain.setValueAtTime(master.gain.value, ac.currentTime);
        master.gain.linearRampToValueAtTime(0.9, ac.currentTime + 4);
        schedule();
        listeners.forEach((fn) => fn(true));
    },
    stop() {
        if (!playing) return;
        playing = false;
        timers.forEach(clearTimeout); timers = [];
        master.gain.cancelScheduledValues(ac.currentTime);
        master.gain.setValueAtTime(master.gain.value, ac.currentTime);
        master.gain.linearRampToValueAtTime(0, ac.currentTime + 1.5);
        listeners.forEach((fn) => fn(false));
    },
    // Hold everything (music and sound effects share this context) while something else plays, such
    // as the Santa game, and carry on afterwards. The schedule restarts cleanly rather than piling up.
    suspend() {
        if (!ac) return;
        timers.forEach(clearTimeout); timers = [];
        ac.suspend().catch(() => {});
    },
    resume() {
        if (!ac) return;
        ac.resume().then(() => { if (playing && !timers.length) schedule(); }).catch(() => {});
    },
    toggle() { return playing ? (this.stop(), false) : (this.start(), true); }
};
