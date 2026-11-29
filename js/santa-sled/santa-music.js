// Background music for Santa's Sled: original 80s-synth arrangements of public-domain carols,
// synthesized live with the Web Audio API (no audio files). A brassy detuned-saw lead with a
// filter sweep and delayed vibrato, slow-swelling pads, a pulsing sequenced bass and electronic
// drums with a gated-reverb snare, all washed in a long synthetic hall reverb. Each stage has its
// own carol and lead voice; the boss fight plays the same carol faster and harder.

const NOTE_INDEX = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };

function midi(name) {
    const m = /^([A-G](?:#|b)?)(-?\d)$/.exec(name);
    return 12 * (parseInt(m[2], 10) + 1) + NOTE_INDEX[m[1]];
}

const freq = (n) => 440 * Math.pow(2, (n - 69) / 12);

// "E4:1 R:.5 G4:1.5" -> [[midi|null, beats], ...]
function parseMelody(text) {
    return text.trim().split(/\s+/).filter((t) => t !== '|').map((tok) => {
        const [n, d] = tok.split(':');
        return [n === 'R' ? null : midi(n), parseFloat(d)];
    });
}

// "Gm Gm Eb D" -> [{ root, minor }]
function parseChords(text) {
    return text.trim().split(/\s+/).map((c) => {
        const m = /^([A-G](?:#|b)?)(m?)$/.exec(c);
        return { root: NOTE_INDEX[m[1]], minor: m[2] === 'm' };
    });
}

// All melodies are traditional and in the public domain.
const SONGS = [
    {
        title: 'Carol of the Bells',
        bpm: 156, beats: 3, lead: 'brass', bells: true, key: 7, minor: true,
        melody: `
            Bb4:1 A4:.5 Bb4:.5 G4:1  Bb4:1 A4:.5 Bb4:.5 G4:1  Bb4:1 A4:.5 Bb4:.5 G4:1  Bb4:1 A4:.5 Bb4:.5 G4:1
            D5:1 C5:.5 D5:.5 Bb4:1  D5:1 C5:.5 D5:.5 Bb4:1  D5:1 C5:.5 D5:.5 Bb4:1  D5:1 C5:.5 D5:.5 Bb4:1
            G5:1 F5:.5 G5:.5 D5:1  G5:1 F5:.5 G5:.5 D5:1
            G5:.5 G5:.5 G5:.5 G5:.5 F5:.5 Eb5:.5  D5:.5 D5:.5 D5:.5 D5:.5 C5:.5 Bb4:.5
            C5:.5 C5:.5 C5:.5 C5:.5 D5:.5 C5:.5  G4:3
            Bb4:1 A4:.5 Bb4:.5 G4:1  Bb4:1 A4:.5 Bb4:.5 G4:1`,
        chords: 'Gm Gm Eb D Gm Gm Eb D Gm Gm Gm Gm Cm Gm Gm D'
    },
    {
        title: 'Jingle Bells',
        bpm: 168, beats: 4, lead: 'pluck', key: 7,
        melody: `
            B4:1 B4:1 B4:2  B4:1 B4:1 B4:2  B4:1 D5:1 G4:1.5 A4:.5  B4:4
            C5:1 C5:1 C5:1.5 C5:.5  C5:1 B4:1 B4:1 B4:.5 B4:.5  B4:1 A4:1 A4:1 B4:1  A4:2 D5:2
            B4:1 B4:1 B4:2  B4:1 B4:1 B4:2  B4:1 D5:1 G4:1.5 A4:.5  B4:4
            C5:1 C5:1 C5:1.5 C5:.5  C5:1 B4:1 B4:1 B4:.5 B4:.5  D5:1 D5:1 C5:1 A4:1  G4:4`,
        chords: 'G G G G C G A D G G G G C G D G'
    },
    {
        title: 'Deck the Halls',
        bpm: 132, beats: 4, lead: 'chime', key: 5,
        melody: `
            C5:1.5 Bb4:.5 A4:1 G4:1  F4:1 G4:1 A4:1 F4:1  G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5  F4:1 E4:1 F4:2
            C5:1.5 Bb4:.5 A4:1 G4:1  F4:1 G4:1 A4:1 F4:1  G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5  F4:1 E4:1 F4:2
            G4:1.5 A4:.5 Bb4:1 G4:1  A4:1.5 Bb4:.5 C5:1 G4:1  A4:.5 B4:.5 C5:1 D5:.5 E5:.5 F5:1  E5:1 D5:1 C5:2
            C5:1.5 Bb4:.5 A4:1 G4:1  F4:1 G4:1 A4:1 F4:1  D5:.5 D5:.5 D5:.5 D5:.5 C5:1.5 Bb4:.5  A4:1 G4:1 F4:2`,
        chords: 'F F C F F F C F C C F C F F Bb F'
    },
    {
        title: 'God Rest Ye Merry Gentlemen',
        bpm: 150, beats: 4, lead: 'brass', key: 4, minor: true,
        melody: `
            E4:1 E4:1 B4:1 B4:1  A4:1 G4:1 F#4:1 E4:1  D4:1 E4:1 F#4:1 G4:1  A4:1 B4:3
            E4:1 E4:1 B4:1 B4:1  A4:1 G4:1 F#4:1 E4:1  D4:1 E4:1 F#4:1 G4:1  A4:1 B4:3
            B4:1 C5:1 A4:1 B4:1  C5:1 D5:1 E5:1 B4:1  A4:1 G4:1 E4:1 F#4:1  G4:2 A4:1 B4:1
            C5:1 B4:1 A4:1 G4:1  F#4:1 E4:1 D4:1 G4:1  F#4:2 G4:1 A4:1  E4:4`,
        chords: 'Em Am D B Em Am D B G C Am Em Am Em B Em'
    },
    {
        title: 'Joy to the World',
        bpm: 150, beats: 4, lead: 'brass', bells: true, key: 2,
        melody: `
            D5:2 C#5:1.5 B4:.5  A4:3 G4:1  F#4:2 E4:2  D4:3 A4:1
            B4:3 B4:1  C#5:3 C#5:1  D5:4  D5:1 D5:1 C#5:1 B4:1
            A4:1.5 G4:.5 F#4:1 D5:1  D5:1 C#5:1 B4:1 A4:1  A4:1.5 G4:.5 F#4:1 F#4:1  F#4:1 F#4:1 F#4:1 F#4:.5 G4:.5
            A4:3 G4:.5 F#4:.5  E4:1 E4:1 E4:1 E4:.5 F#4:.5  G4:3 F#4:.5 E4:.5  D4:1 D5:2 B4:1
            A4:1.5 G4:.5 F#4:1 G4:1  F#4:2 E4:2  D4:4  R:4`,
        chords: 'D D G A G A D D D G D D A A G D D A D D'
    }
];

// The title theme: an epic trailer-style arrangement of Hark! The Herald Angels Sing
// (Mendelssohn, public domain). Four bars of build-up, then the full hymn over orchestra,
// choir and taiko.
const TITLE_SONG = {
    title: 'Hark! The Herald Angels Sing',
    bpm: 84, beats: 4, key: 7, intro: 4,
    melody: `
        R:16
        D4:1 G4:1 G4:1.5 F#4:.5  G4:1 B4:1 B4:1 A4:1
        D5:1 D5:1 D5:1.5 C5:.5  B4:1 A4:1 B4:2
        D4:1 G4:1 G4:1.5 F#4:.5  G4:1 B4:1 B4:1 A4:1
        D5:1 A4:1 A4:1.5 F#4:.5  F#4:1 E4:1 D4:2
        D5:1 D5:1 D5:1 G4:1  C5:1 B4:1 B4:1 A4:1
        D5:1 D5:1 D5:1 G4:1  C5:1 B4:1 B4:1 A4:1
        E5:1 E5:1 E5:1 D5:1  C5:1 B4:1 C5:2
        A4:1 B4:.5 C5:.5 D5:1 G4:1  G4:1 A4:1 B4:2
        E5:1.5 E5:.5 E5:1 D5:1  C5:1 B4:1 C5:2
        A4:1 B4:.5 C5:.5 D5:1 G4:1  G4:1 A4:1 G4:2`,
    chords: 'Em C Am D  G G D G  G G D D  G D G D  Em C Am G  C C D G'
};

// Shift the major third, sixth and seventh of a key down a semitone (natural minor).
function minorize(n, key) {
    const deg = (((n - key) % 12) + 12) % 12;
    return deg === 4 || deg === 9 || deg === 11 ? n - 1 : n;
}

function impulse(ctx, seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
}

export class Music {
    constructor(ctx, destination) {
        this.ctx = ctx;
        this.out = ctx.createGain();
        this.out.gain.value = 0.6;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.ratio.value = 3;
        this.out.connect(comp).connect(destination);
        // long, dark synthetic hall
        this.verb = ctx.createConvolver();
        this.verb.buffer = impulse(ctx, 3.8, 2.6);
        const verbTone = ctx.createBiquadFilter();
        verbTone.type = 'lowpass';
        verbTone.frequency.value = 4200;
        const verbOut = ctx.createGain();
        verbOut.gain.value = 0.55;
        this.verb.connect(verbTone).connect(verbOut).connect(this.out);
        this.verbSend = this.verb;
        // dotted-eighth echo for the lead
        this.delay = ctx.createDelay(2);
        const fb = ctx.createGain();
        fb.gain.value = 0.32;
        const delTone = ctx.createBiquadFilter();
        delTone.type = 'lowpass';
        delTone.frequency.value = 2600;
        this.delayIn = ctx.createGain();
        this.delayIn.gain.value = 0.28;
        this.delayIn.connect(this.delay);
        this.delay.connect(delTone).connect(fb).connect(this.delay);
        delTone.connect(this.out);
        delTone.connect(this.verb);
        this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.timer = null;
        this.song = null;
    }

    play(index, boss = false) {
        this.songIndex = index;
        this.stop();
        const title = index === 'title';
        const s = title ? TITLE_SONG : SONGS[index % SONGS.length];
        const melody = parseMelody(s.melody);
        const chords = parseChords(s.chords);
        let t = 0;
        const notes = melody.map(([n, d]) => {
            const ev = { t, n, d };
            t += d;
            return ev;
        });
        const loopBeats = Math.max(Math.ceil(t / s.beats), chords.length) * s.beats;
        let bpm = title ? s.bpm : s.bpm * 0.82; // a touch slower and more cinematic
        let songNotes = notes;
        let songChords = chords;
        if (boss) {
            // Boss fights get their own arrangement: the carol turned to a minor key, driven by a
            // hybrid orchestral-electronic band (string ostinato, brass hits, choir, arps, taiko).
            bpm = Math.min(172, s.bpm * 1.02);
            if (!s.minor) {
                songNotes = notes.map((ev) => (ev.n === null ? ev : { ...ev, n: minorize(ev.n, s.key) }));
                songChords = chords.map((c) => {
                    const root = (minorize(c.root + 60, s.key) - 60 + 12) % 12;
                    const deg = (root - s.key + 12) % 12;
                    return { root, minor: deg === 0 || deg === 5 || deg === 2 };
                });
            }
        }
        this.song = { ...s, notes: songNotes, chords: songChords, loopBeats, boss, epic: title, spb: 60 / bpm };
        this.delay.delayTime.value = this.song.spb * 0.75;
        this.start = this.ctx.currentTime + 0.1;
        this.cursorBeat = 0;
        this.timer = setInterval(() => this.schedule(), 50);
        this.schedule();
    }

    stop() {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        this.song = null;
    }

    schedule() {
        const s = this.song;
        if (!s) return;
        const now = this.ctx.currentTime;
        const horizonBeat = (now + 0.25 - this.start) / s.spb;
        // sixteenth-note steps for the sequenced bass
        while (this.cursorBeat < horizonBeat) {
            const beat = this.cursorBeat;
            const when = this.start + beat * s.spb;
            const inLoop = beat % s.loopBeats;
            const bar = Math.floor(inLoop / s.beats);
            const inBar = inLoop - bar * s.beats;
            const chord = s.chords[bar % s.chords.length];
            if (when >= now - 0.02) {
                if (s.epic) {
                    for (const n of s.notes) {
                        if (Math.abs(n.t - inLoop) < 1e-6 && n.n !== null) this.epicLead(n.n, when, n.d * s.spb, s);
                    }
                    this.epicStep(chord, inBar, bar, when, s);
                    this.cursorBeat += 0.25;
                    continue;
                }
                if (s.boss) {
                    for (const n of s.notes) {
                        if (Math.abs(n.t - inLoop) < 1e-6 && n.n !== null) this.bossLead(n.n, when, n.d * s.spb, s);
                    }
                    this.bossStep(chord, inBar, bar, inLoop, when, s);
                    this.cursorBeat += 0.25;
                    continue;
                }
                for (const n of s.notes) {
                    if (Math.abs(n.t - inLoop) < 1e-6 && n.n !== null) this.lead(n.n, when, n.d * s.spb, s);
                }
                this.bass(chord, inBar, when, s);
                if (Math.abs(inBar * 2 - Math.round(inBar * 2)) < 1e-6) this.drums(inBar, bar, when, s);
                if (inBar === 0) this.pad(chord, when, s.beats * s.spb);
            }
            this.cursorBeat += 0.25;
        }
    }

    voice(type, f, when, dur, peak, { attack = 0.01, release = 0.25, detune = 0, dest = this.out, filter = null } = {}) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f, when);
        o.detune.value = detune;
        g.gain.setValueAtTime(0.0001, when);
        g.gain.exponentialRampToValueAtTime(peak, when + attack);
        g.gain.setValueAtTime(peak, when + Math.max(attack, dur));
        g.gain.exponentialRampToValueAtTime(0.0001, when + dur + release);
        o.connect(g);
        if (filter) g.connect(filter); else g.connect(dest);
        o.start(when);
        o.stop(when + dur + release + 0.05);
        return o;
    }

    // a lowpass whose cutoff opens then settles: the classic brass "blat"
    sweep(when, dur, from, peak, sustain, q = 4) {
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.Q.value = q;
        f.frequency.setValueAtTime(from, when);
        f.frequency.exponentialRampToValueAtTime(peak, when + 0.09);
        f.frequency.exponentialRampToValueAtTime(sustain, when + Math.min(dur, 0.09 + 0.6));
        return f;
    }

    lead(n, when, dur, s) {
        const f = freq(n);
        const len = Math.max(0.14, dur * 0.92);
        const bus = this.ctx.createGain();
        bus.gain.value = s.boss ? 0.2 : 0.17;
        bus.connect(this.out);
        bus.connect(this.delayIn);
        const send = this.ctx.createGain();
        send.gain.value = 0.45;
        bus.connect(send).connect(this.verb);
        if (s.lead === 'pluck') {
            // bright synth pluck (square through a snapping filter)
            const flt = this.sweep(when, 0.3, 4000, 6000, 700, 6);
            flt.connect(bus);
            this.voice('square', f, when, Math.min(len, 0.25), 0.7, { attack: 0.005, release: 0.35, filter: flt });
            this.voice('sawtooth', f * 2, when, 0.08, 0.25, { attack: 0.005, release: 0.2, filter: flt, detune: 6 });
        } else if (s.lead === 'chime') {
            // glassy FM-ish chime
            const mod = this.ctx.createOscillator();
            const mg = this.ctx.createGain();
            mod.frequency.value = f * 3.5;
            mg.gain.setValueAtTime(f * 2, when);
            mg.gain.exponentialRampToValueAtTime(1, when + 0.8);
            const car = this.voice('sine', f, when, Math.min(len, 0.4), 0.8, { attack: 0.004, release: 1.1, dest: bus });
            mod.connect(mg).connect(car.frequency);
            mod.start(when);
            mod.stop(when + Math.min(len, 0.4) + 1.2);
        } else {
            // CS-80 style brass: detuned saws + sub square, swelling filter, delayed vibrato
            const flt = this.sweep(when, len, 500, s.boss ? 5200 : 3800, s.boss ? 2600 : 1700, 3);
            flt.connect(bus);
            const oscs = [
                this.voice('sawtooth', f, when, len, 0.5, { attack: 0.045, release: 0.35, detune: -9, filter: flt }),
                this.voice('sawtooth', f, when, len, 0.5, { attack: 0.045, release: 0.35, detune: 9, filter: flt }),
                this.voice('square', f / 2, when, len, 0.22, { attack: 0.06, release: 0.35, filter: flt })
            ];
            if (len > 0.35) {
                const lfo = this.ctx.createOscillator();
                const lg = this.ctx.createGain();
                lfo.frequency.value = 5.2;
                lg.gain.setValueAtTime(0, when);
                lg.gain.linearRampToValueAtTime(0, when + 0.25);
                lg.gain.linearRampToValueAtTime(14, when + Math.min(len, 0.9));
                lfo.connect(lg);
                for (const o of oscs) lg.connect(o.detune);
                lfo.start(when);
                lfo.stop(when + len + 0.4);
            }
        }
        if (s.bells) {
            const g = this.ctx.createGain();
            g.gain.value = 0.5;
            g.connect(this.verb);
            g.connect(this.out);
            this.voice('sine', f * 2, when, 0.02, 0.05, { attack: 0.003, release: 1.4, dest: g });
            this.voice('sine', f * 5.04, when, 0.01, 0.015, { attack: 0.003, release: 0.6, dest: g });
        }
    }

    bass(chord, inBar, when, s) {
        // pulsing sixteenth-note sequence: root, root, octave, root
        const root = 36 + chord.root;
        const step = Math.round(inBar * 4) % 4;
        const n = step === 2 ? root + 12 : root;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.Q.value = 7;
        const open = s.boss ? 1600 : 1000;
        flt.frequency.setValueAtTime(open, when);
        flt.frequency.exponentialRampToValueAtTime(180, when + s.spb * 0.22);
        flt.connect(this.out);
        const peak = step === 0 ? 0.3 : 0.2;
        this.voice('sawtooth', freq(n), when, s.spb * 0.16, peak, { attack: 0.004, release: 0.06, filter: flt });
        this.voice('sawtooth', freq(n), when, s.spb * 0.16, peak * 0.7, { attack: 0.004, release: 0.06, filter: flt, detune: 12 });
    }

    pad(chord, when, dur) {
        const root = 60 + chord.root;
        const third = chord.minor ? 3 : 4;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.Q.value = 2;
        flt.frequency.setValueAtTime(500, when);
        flt.frequency.linearRampToValueAtTime(1600, when + dur * 0.6);
        flt.frequency.linearRampToValueAtTime(900, when + dur + 0.8);
        const g = this.ctx.createGain();
        g.gain.value = 0.7;
        flt.connect(g);
        g.connect(this.out);
        g.connect(this.verb);
        for (const iv of [-12, 0, third, 7, 12 + third]) {
            for (const det of [-11, 0, 11]) this.voice('sawtooth', freq(root + iv), when, dur, 0.018, { attack: 0.7, release: 1.4, detune: det, filter: flt });
        }
    }

    drums(inBar, bar, when, s) {
        const boss = s.boss;
        const onBeat = Number.isInteger(inBar);
        if (s.beats === 3) {
            if (inBar === 0 || (boss && inBar === 1.5)) this.kick(when);
            if (inBar === 2) this.snare(when, 0.34);
        } else {
            if (inBar === 0 || inBar === 2.5 || (boss && onBeat && inBar !== 1 && inBar !== 3)) this.kick(when);
            if (inBar === 1 || inBar === 3) this.snare(when, 0.36);
        }
        this.hat(when, onBeat ? 0.05 : 0.035);
        if (inBar === 0 && bar % 8 === 0) this.swell(when, s.beats * s.spb);
    }

    kick(when) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.frequency.setValueAtTime(110, when);
        o.frequency.exponentialRampToValueAtTime(38, when + 0.16);
        g.gain.setValueAtTime(0.85, when);
        g.gain.exponentialRampToValueAtTime(0.0001, when + 0.35);
        o.connect(g).connect(this.out);
        o.start(when);
        o.stop(when + 0.4);
    }

    noise(when, dur, peak, type, f, dest = this.out, attack = 0) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = this.ctx.createBiquadFilter();
        flt.type = type;
        flt.frequency.value = f;
        const g = this.ctx.createGain();
        if (attack) {
            g.gain.setValueAtTime(0.0001, when);
            g.gain.exponentialRampToValueAtTime(peak, when + attack);
        } else g.gain.setValueAtTime(peak, when);
        g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        src.connect(flt).connect(g).connect(dest);
        src.start(when, Math.random() * 0.3);
        src.stop(when + dur + 0.02);
        return g;
    }

    snare(when, peak) {
        // 80s gated-reverb snare: a burst into the hall, chopped short
        const gate = this.ctx.createGain();
        gate.gain.setValueAtTime(1, when);
        gate.gain.setValueAtTime(1, when + 0.22);
        gate.gain.linearRampToValueAtTime(0, when + 0.26);
        gate.connect(this.out);
        const roomIn = this.ctx.createGain();
        roomIn.gain.value = 1;
        const room = this.ctx.createConvolver();
        room.buffer = this.shortRoom || (this.shortRoom = impulse(this.ctx, 0.5, 0.6));
        roomIn.connect(room).connect(gate);
        this.noise(when, 0.2, peak, 'bandpass', 1500, roomIn);
        this.noise(when, 0.14, peak * 0.8, 'highpass', 2500);
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.frequency.setValueAtTime(220, when);
        o.frequency.exponentialRampToValueAtTime(160, when + 0.08);
        g.gain.setValueAtTime(peak * 0.6, when);
        g.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
        o.connect(g).connect(this.out);
        o.start(when);
        o.stop(when + 0.14);
    }

    hat(when, peak) {
        this.noise(when, 0.04, peak, 'highpass', 8000);
    }

    swell(when, dur) {
        // reversed-cymbal style noise swell into the hall
        this.noise(when, dur, 0.05, 'highpass', 5000, this.verb, dur * 0.9);
    }

    // ----- boss arrangement ----------------------------------------------------------------------

    bus(gain, verb = 0.3, delay = 0) {
        const g = this.ctx.createGain();
        g.gain.value = gain;
        g.connect(this.out);
        if (verb) { const v = this.ctx.createGain(); v.gain.value = verb; g.connect(v).connect(this.verb); }
        if (delay) { const d = this.ctx.createGain(); d.gain.value = delay; g.connect(d).connect(this.delayIn); }
        return g;
    }

    chordNotes(chord, base) {
        const r = base + chord.root;
        return [r, r + (chord.minor ? 3 : 4), r + 7];
    }

    bossLead(n, when, dur, s) {
        // bright, cheeky lead (square + saw) doubled by a glockenspiel an octave up
        const f = freq(n);
        const len = Math.max(0.1, dur * 0.85);
        const bus = this.bus(0.15, 0.35, 0.5);
        const flt = this.sweep(when, len, 1200, 6000, 3200, 2);
        flt.connect(bus);
        this.voice('square', f, when, len, 0.35, { attack: 0.008, release: 0.12, filter: flt });
        this.voice('sawtooth', f, when, len, 0.3, { attack: 0.008, release: 0.12, detune: 8, filter: flt });
        const glock = this.bus(0.6, 0.5);
        this.voice('sine', f * 2, when, 0.01, 0.12, { attack: 0.002, release: 0.9, dest: glock });
        this.voice('sine', f * 2 * 2.76, when, 0.01, 0.03, { attack: 0.002, release: 0.35, dest: glock });
    }

    bossStep(chord, inBar, bar, inLoop, when, s) {
        const spb = s.spb;
        const step16 = Math.round(inBar * 4);            // sixteenth index within the bar
        const onBeat = step16 % 4 === 0;
        const [r, t, f5] = this.chordNotes(chord, 48);
        // string ostinato: driving sixteenths, root-fifth-octave-fifth, staccato
        if (!this.strBus) { this.strBus = this.bus(0.11, 0.35); }
        const pat = [r, r + 7, r + 12, r + 7][step16 % 4];
        const sf = this.ctx.createBiquadFilter();
        sf.type = 'lowpass';
        sf.frequency.value = onBeat ? 3200 : 2200;
        sf.connect(this.strBus);
        for (const det of [-10, 10]) this.voice('sawtooth', freq(pat), when, spb * 0.14, onBeat ? 0.5 : 0.36, { attack: 0.006, release: 0.07, detune: det, filter: sf });
        // low string/synth bass on eighths
        if (step16 % 2 === 0) {
            const bf = this.ctx.createBiquadFilter();
            bf.type = 'lowpass';
            bf.frequency.setValueAtTime(900, when);
            bf.frequency.exponentialRampToValueAtTime(200, when + spb * 0.4);
            bf.connect(this.out);
            this.voice('sawtooth', freq(r - 12), when, spb * 0.35, 0.26, { attack: 0.004, release: 0.06, filter: bf });
        }
        // arpeggiator up high, sixteenths through the echo
        if (!this.arpBus) this.arpBus = this.bus(0.05, 0.3, 0.6);
        const arp = [r + 24, t + 24, f5 + 24, t + 36][step16 % 4];
        this.voice('square', freq(arp), when, spb * 0.1, 0.5, { attack: 0.003, release: 0.08, dest: this.arpBus });
        // brass hits: downbeat and the syncopated "and" of beat two
        if (step16 === 0 || step16 === 6) this.brassHit(chord, when, spb * (step16 === 0 ? 0.9 : 0.5));
        // choir pad once per bar
        if (step16 === 0) this.choir(chord, when, s.beats * spb);
        // drums
        this.bossDrums(step16, bar, inLoop, when, s);
    }

    brassHit(chord, when, dur) {
        const notes = this.chordNotes(chord, 60);
        const bus = this.bus(0.09, 0.5);
        const flt = this.sweep(when, dur, 600, 4200, 1500, 3);
        flt.connect(bus);
        for (const n of [notes[0] - 12, ...notes]) {
            for (const det of [-7, 7]) this.voice('sawtooth', freq(n), when, dur, 0.4, { attack: 0.02, release: 0.25, detune: det, filter: flt });
        }
    }

    choir(chord, when, dur) {
        // "aah" choir: saws through two vowel formants, slow swell
        const notes = this.chordNotes(chord, 60);
        const out = this.bus(0.06, 0.8);
        const f1 = this.ctx.createBiquadFilter();
        f1.type = 'bandpass'; f1.frequency.value = 800; f1.Q.value = 5;
        const f2 = this.ctx.createBiquadFilter();
        f2.type = 'bandpass'; f2.frequency.value = 1150; f2.Q.value = 6;
        const mix = this.ctx.createGain();
        mix.gain.value = 2.2;
        f1.connect(mix); f2.connect(mix);
        mix.connect(out);
        const tap = this.ctx.createGain();
        tap.gain.value = 1;
        tap.connect(f1); tap.connect(f2);
        for (const n of notes) {
            for (const det of [-14, 0, 14]) this.voice('sawtooth', freq(n), when, dur, 0.3, { attack: 0.35, release: 0.6, detune: det, dest: tap });
        }
    }

    taiko(when, pitch = 1, peak = 0.9) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.frequency.setValueAtTime(95 * pitch, when);
        o.frequency.exponentialRampToValueAtTime(48 * pitch, when + 0.25);
        g.gain.setValueAtTime(peak, when);
        g.gain.exponentialRampToValueAtTime(0.0001, when + 0.6);
        o.connect(g);
        g.connect(this.out);
        const v = this.ctx.createGain();
        v.gain.value = 0.4;
        g.connect(v).connect(this.verb);
        o.start(when);
        o.stop(when + 0.65);
        this.noise(when, 0.08, peak * 0.35, 'lowpass', 900);
    }

    bossDrums(step16, bar, inLoop, when, s) {
        const beats4 = s.beats === 4;
        const barLen16 = s.beats * 4;
        // kick: four on the floor (or every beat in 3/4) with pickups
        if (step16 % 4 === 0 || step16 === barLen16 - 2) this.kick(when);
        // snare backbeat with the gated room
        if (beats4 ? (step16 === 4 || step16 === 12) : step16 === 8) this.snare(when, 0.4);
        // taiko pattern on top
        const taikoHits = beats4 ? [0, 3, 6, 10, 14] : [0, 3, 6, 9];
        if (taikoHits.includes(step16)) this.taiko(when, step16 === 0 ? 0.9 : 1.15, step16 === 0 ? 0.9 : 0.55);
        // sixteenth hats, accented on the offbeat eighths
        this.hat(when, step16 % 4 === 2 ? 0.06 : 0.03);
        // crash every four bars, tom fill into each eighth bar
        if (step16 === 0 && bar % 4 === 0) this.noise(when, 1.4, 0.13, 'highpass', 4000, this.out);
        if (bar % 8 === 7 && step16 >= barLen16 - 4) this.taiko(when, 1.4 - (barLen16 - step16) * 0.08, 0.6);
    }

    // ----- title theme arrangement -------------------------------------------------------------

    // A big horn section: stacked detuned saws an octave apart, slow swell, wide hall, with a
    // celesta doubling up top.
    epicLead(n, when, dur, s) {
        const f = freq(n);
        const len = Math.max(0.2, dur * 0.95);
        const bus = this.bus(0.13, 0.7, 0.18);
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.Q.value = 1.5;
        flt.frequency.setValueAtTime(700, when);
        flt.frequency.linearRampToValueAtTime(3400, when + Math.min(0.35, len * 0.6));
        flt.frequency.linearRampToValueAtTime(2000, when + len);
        flt.connect(bus);
        for (const [mul, det, peak] of [[1, -8, 0.45], [1, 8, 0.45], [0.5, 0, 0.4], [0.5, 12, 0.25]]) {
            this.voice('sawtooth', f * mul, when, len, peak, { attack: 0.07, release: 0.5, detune: det, filter: flt });
        }
        const cel = this.bus(0.5, 0.8);
        this.voice('sine', f * 2, when, 0.02, 0.06, { attack: 0.003, release: 1.6, dest: cel });
        this.voice('sine', f * 4.02, when, 0.01, 0.015, { attack: 0.003, release: 0.8, dest: cel });
    }

    epicStep(chord, inBar, bar, when, s) {
        const spb = s.spb;
        const step16 = Math.round(inBar * 4);
        const intro = bar < s.intro;
        const [r, t, f5] = this.chordNotes(chord, 48);
        const barDur = s.beats * spb;
        if (step16 === 0) {
            // choir and a low string bed every bar; the choir grows through the intro
            this.choir(chord, when, barDur);
            this.epicPad(chord, when, barDur, intro ? 0.5 + bar * 0.15 : 1);
            if (!intro) this.brassHit(chord, when, spb * 1.6);
        }
        if (intro) {
            // the build: taiko pulses that tighten, then a roll and a rising swell into bar one
            const every = bar < 2 ? 8 : bar < 3 ? 4 : 2;
            if (step16 % every === 0) this.taiko(when, 0.85, 0.35 + bar * 0.15);
            if (bar === s.intro - 1) {
                if (step16 >= 8) this.taiko(when, 1 + (step16 - 8) * 0.04, 0.3 + (step16 - 8) * 0.06);
                if (step16 === 0) this.noise(when, barDur, 0.09, 'highpass', 3000, this.verb, barDur * 0.95);
            }
            return;
        }
        // strings: driving eighths on root and fifth, low and staccato
        if (step16 % 2 === 0) {
            if (!this.epicStr) this.epicStr = this.bus(0.1, 0.4);
            const n = [r, r, f5, r, r + 12, r, f5, r][(step16 / 2) % 8] - 12;
            const sf = this.ctx.createBiquadFilter();
            sf.type = 'lowpass';
            sf.frequency.value = 1800;
            sf.connect(this.epicStr);
            for (const det of [-9, 9]) this.voice('sawtooth', freq(n), when, spb * 0.3, 0.5, { attack: 0.008, release: 0.1, detune: det, filter: sf });
        }
        // high shimmering arpeggio on sixteenths, quiet, through the echo
        if (!this.epicArp) this.epicArp = this.bus(0.03, 0.5, 0.5);
        this.voice('triangle', freq([r + 24, t + 24, f5 + 24, t + 24][step16 % 4]), when, spb * 0.12, 0.5, { attack: 0.003, release: 0.12, dest: this.epicArp });
        // drums: half-time trailer groove
        if (step16 === 0 || step16 === 10) this.kick(when);
        if (step16 === 0) this.taiko(when, 0.8, 0.9);
        if (step16 === 6 || step16 === 12) this.taiko(when, 1.1, 0.5);
        if (step16 === 8) this.snare(when, 0.5);
        if (step16 % 4 === 2) this.hat(when, 0.03);
        const melodyBar = bar - s.intro;
        if (step16 === 0 && melodyBar % 4 === 0) this.noise(when, 2.2, 0.15, 'highpass', 3500, this.out);
        // the last bar of each phrase pair gets a tom fill
        if (melodyBar % 4 === 3 && step16 >= 12) this.taiko(when, 1.5 - (16 - step16) * 0.1, 0.6);
    }

    epicPad(chord, when, dur, level) {
        const [r, t, f5] = this.chordNotes(chord, 36);
        const g = this.bus(0.05 * level, 0.6);
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.value = 900;
        flt.connect(g);
        for (const n of [r, f5, r + 12, t + 12]) {
            for (const det of [-6, 6]) this.voice('sawtooth', freq(n), when, dur, 0.4, { attack: 0.4, release: 0.8, detune: det, filter: flt });
        }
    }
}
