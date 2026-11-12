// Sound effects and soft background music made entirely by code, so there is nothing to download, nothing to license and it always works.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

const run = promisify(execFile);

// ------------------------------------------------------------------ sound effects
const noise = "(2*random(0)-1)";
// a note: frequency f starting at t0 for d seconds, decaying with rate k
const note = (f: number, t0: number, d: number, a: number, k = 6) => `${a}*sin(2*PI*${f}*(t-${t0}))*exp(-${k}*(t-${t0}))*between(t,${t0},${t0 + d})`;
const sum = (...p: string[]) => p.join("+");
const burst = (t0: number, d: number, a: number, k = 30) => `${a}*${noise}*exp(-${k}*(t-${t0}))*between(t,${t0},${t0 + d})`;

type Recipe = { src: string; fx?: string; about: string };
const R = (dur: number, expr: string, about: string, fx = ""): Recipe => ({ src: `aevalsrc='${expr}':d=${dur}:s=44100`, fx, about });

export const SFX: Record<string, Recipe> = {
  // moves
  whoosh: R(0.7, `0.6*${noise}*pow(sin(PI*t/0.7),2)`, "a smooth swoosh for a new topic or a quick move", "lowpass=f=3500,highpass=f=250"),
  whoosh_fast: R(0.35, `0.7*${noise}*pow(sin(PI*t/0.35),2)`, "a very fast swish", "lowpass=f=6000,highpass=f=500"),
  swoosh_up: R(0.6, `0.5*sin(2*PI*(300*t+700*t*t)*1)*sin(PI*t/0.6)`, "rising sweep, something goes up or appears"),
  swoosh_down: R(0.6, `0.5*sin(2*PI*(1200*t-900*t*t))*sin(PI*t/0.6)`, "falling sweep, something goes down"),
  zip: R(0.3, `0.4*sin(2*PI*(500*t+4000*t*t))*sin(PI*t/0.3)`, "a quick zip"),
  slide: R(0.5, `0.35*${noise}*sin(PI*t/0.5)`, "a soft slide", "lowpass=f=1800,highpass=f=300"),
  flutter: R(0.6, `0.3*${noise}*(0.5+0.5*sin(2*PI*30*t))*exp(-3*t)`, "wings or paper flutter", "highpass=f=800,lowpass=f=5000"),
  // interface
  pop: R(0.25, `0.8*sin(2*PI*(900*exp(-15*t)+300)*t)*exp(-18*t)`, "a bubble pop for a surprise or something appearing"),
  click: R(0.08, `0.7*${noise}*exp(-120*t)`, "a crisp click", "highpass=f=1500"),
  tick: R(0.06, `0.6*sin(2*PI*2400*t)*exp(-90*t)`, "a clock tick"),
  bubble: R(0.35, `0.6*sin(2*PI*(400+1800*t)*t)*exp(-9*t)`, "a bubble blip"),
  blip: R(0.12, `0.5*sin(2*PI*1200*t)*exp(-20*t)`, "a small digital blip"),
  bloop: R(0.3, `0.6*sin(2*PI*(500*exp(-5*t)+200)*t)*exp(-8*t)`, "a funny bloop"),
  ding: R(1, sum(`0.5*sin(2*PI*1568*t)*exp(-4*t)`, `0.25*sin(2*PI*3136*t)*exp(-6*t)`), "a bright ding for a fact or a good point"),
  chime: R(1.4, sum(note(1319, 0, 1.4, 0.4, 3), note(1760, 0.12, 1.3, 0.35, 3), note(2093, 0.24, 1.1, 0.3, 3)), "a gentle chime for a soft highlight"),
  notification: R(0.6, sum(note(988, 0, 0.2, 0.5, 8), note(1319, 0.15, 0.4, 0.5, 7)), "a phone notification"),
  success: R(0.9, sum(note(523, 0, 0.2, 0.5, 6), note(659, 0.12, 0.2, 0.5, 6), note(784, 0.24, 0.2, 0.5, 6), note(1047, 0.36, 0.5, 0.5, 5)), "a happy success jingle"),
  error: R(0.5, sum(note(220, 0, 0.18, 0.5, 4), note(165, 0.18, 0.3, 0.5, 4)), "a wrong answer buzz"),
  wrong: R(0.5, `0.4*(2*gt(sin(2*PI*150*t),0)-1)*exp(-4*t)`, "a harsh wrong buzzer"),
  level_up: R(1.1, sum(note(392, 0, 0.15, 0.45, 5), note(523, 0.1, 0.15, 0.45, 5), note(659, 0.2, 0.15, 0.45, 5), note(784, 0.3, 0.15, 0.45, 5), note(1047, 0.4, 0.7, 0.5, 3)), "a rising level up fanfare"),
  powerup: R(0.6, `0.4*sin(2*PI*(300+900*t)*t)*sin(PI*t/0.6)`, "a game power up"),
  powerdown: R(0.6, `0.4*sin(2*PI*(900-700*t)*t)*sin(PI*t/0.6)`, "a game power down"),
  coin: R(0.5, sum(note(988, 0, 0.1, 0.5, 8), note(1319, 0.08, 0.4, 0.5, 6)), "a coin pickup"),
  laser: R(0.4, `0.4*sin(2*PI*(2000*exp(-8*t)+300)*t)*exp(-4*t)`, "a laser zap"),
  zap: R(0.3, `0.5*(2*gt(sin(2*PI*(800+3000*t)*t),0)-1)*exp(-9*t)`, "an electric zap"),
  sparkle: R(1, sum(...[0, 1, 2, 3, 4, 5].map((i) => note(2000 + i * 430, i * 0.08, 0.5, 0.25, 7))), "a twinkling sparkle, magic or something shiny"),
  magic: R(1.4, sum(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => note(660 * Math.pow(1.122, i * 2), i * 0.1, 0.8, 0.22, 4))), "a magical glissando"),
  tada: R(1.6, sum(note(523, 0, 0.2, 0.4, 5), note(659, 0.15, 0.2, 0.4, 5), note(784, 0.3, 1.2, 0.45, 2.5), note(1047, 0.3, 1.2, 0.3, 2.5)), "a ta da reveal"),
  // impacts
  hit: R(0.6, `0.9*sin(2*PI*(110*exp(-6*t)+50)*t)*exp(-5*t)`, "a heavy hit for a shock"),
  thud: R(0.4, `0.9*sin(2*PI*(70*exp(-10*t)+40)*t)*exp(-9*t)`, "a dull thud"),
  punch: R(0.3, sum(`0.9*sin(2*PI*(150*exp(-20*t)+60)*t)*exp(-14*t)`, burst(0, 0.1, 0.5, 40)), "a punch"),
  slam: R(0.8, sum(`0.9*sin(2*PI*(90*exp(-8*t)+45)*t)*exp(-5*t)`, burst(0, 0.15, 0.6, 25)), "a door slam"),
  boom: R(1.6, sum(`0.95*sin(2*PI*(60*exp(-3*t)+30)*t)*exp(-2.2*t)`, burst(0, 0.5, 0.45, 6)), "a deep boom for a big reveal", "lowpass=f=400"),
  explosion: R(2, sum(burst(0, 1.8, 0.8, 2.4), `0.7*sin(2*PI*(80*exp(-2*t)+30)*t)*exp(-1.8*t)`), "an explosion", "lowpass=f=1500"),
  crash: R(1.2, burst(0, 1.2, 0.8, 4), "a crash, something breaking", "highpass=f=400"),
  glass: R(0.9, sum(burst(0, 0.2, 0.5, 20), ...[0, 1, 2, 3, 4].map((i) => note(3000 + i * 811, i * 0.05, 0.6, 0.18, 9))), "glass breaking", "highpass=f=1500"),
  rumble: R(2, `0.8*${noise}*(0.6+0.4*sin(2*PI*9*t))*sin(PI*t/2)`, "a low rumble", "lowpass=f=140"),
  stomp: R(0.35, `0.9*sin(2*PI*(60*exp(-12*t)+35)*t)*exp(-10*t)`, "a heavy footstep"),
  // fun
  boing: R(0.7, `0.6*sin(2*PI*(300+250*sin(2*PI*8*t))*t)*exp(-4*t)`, "a springy boing"),
  bounce: R(0.7, sum(note(180, 0, 0.2, 0.6, 14), note(200, 0.25, 0.2, 0.45, 16), note(220, 0.45, 0.2, 0.3, 18)), "a bouncing ball"),
  sad_trombone: R(1.6, sum(note(311, 0, 0.4, 0.5, 2), note(293, 0.4, 0.4, 0.5, 2), note(277, 0.8, 0.8, 0.5, 1.5)), "a sad wah wah fail"),
  drumroll: R(1.6, `0.5*${noise}*(0.5+0.5*sin(2*PI*28*t))*(0.3+0.7*t/1.6)`, "a drum roll before a reveal", "lowpass=f=900"),
  cymbal: R(1.4, `0.6*${noise}*exp(-3*t)`, "a cymbal crash after a reveal", "highpass=f=3000"),
  rimshot: R(0.6, sum(burst(0, 0.1, 0.6, 30), burst(0.2, 0.1, 0.6, 30), burst(0.4, 0.15, 0.7, 15)), "a joke rimshot", "highpass=f=700,lowpass=f=6000"),
  record_scratch: R(0.7, `0.5*sin(2*PI*(900+700*sin(2*PI*5*t))*t)*exp(-3*t)+0.2*${noise}*exp(-4*t)`, "a record scratch, something stops suddenly"),
  heartbeat: R(1.2, sum(`0.8*sin(2*PI*55*t)*exp(-22*t)`, `0.6*sin(2*PI*50*(t-0.2))*exp(-24*(t-0.2))*between(t,0.2,0.6)`, `0.8*sin(2*PI*55*(t-0.8))*exp(-22*(t-0.8))*between(t,0.8,1.2)`), "a heartbeat for tension or fear"),
  // everyday
  camera: R(0.25, sum(burst(0, 0.04, 0.7, 120), burst(0.08, 0.04, 0.5, 120)), "a camera shutter", "highpass=f=1200"),
  typing: R(1.2, sum(...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => burst(i * 0.13, 0.04, 0.5, 100))), "keyboard typing", "highpass=f=1200,lowpass=f=6000"),
  page: R(0.5, `0.35*${noise}*sin(PI*t/0.5)*(0.5+0.5*sin(2*PI*40*t))`, "a page turning", "highpass=f=1500"),
  applause: R(2.4, `0.5*${noise}*(0.6+0.4*sin(2*PI*14*t))*sin(PI*t/2.4)`, "applause", "highpass=f=700,lowpass=f=6500"),
  cash: R(0.9, sum(note(2200, 0, 0.1, 0.4, 25), note(2900, 0.1, 0.8, 0.45, 5), burst(0, 0.05, 0.4, 70)), "a cash register ka-ching"),
  alarm: R(1.2, `0.4*(2*gt(sin(2*PI*(900+300*(2*gt(sin(2*PI*4*t),0)-1))*t),0)-1)`, "an alarm", "lowpass=f=4000"),
  siren: R(1.6, `0.4*sin(2*PI*(700+300*sin(2*PI*1.3*t))*t)`, "a police siren"),
  doorbell: R(1.4, sum(note(660, 0, 0.7, 0.5, 3), note(523, 0.5, 0.9, 0.5, 3)), "a doorbell ding dong"),
  phone: R(1.2, `0.35*sin(2*PI*1400*t)*sin(2*PI*20*t)*between(mod(t,0.6),0,0.4)`, "a phone ringing"),
  thunder: R(2.4, `0.9*${noise}*exp(-1.4*t)*(0.5+0.5*sin(2*PI*6*t))`, "thunder", "lowpass=f=300"),
  wind: R(2.5, `0.5*${noise}*(0.5+0.5*sin(2*PI*0.7*t))*sin(PI*t/2.5)`, "wind", "lowpass=f=900,highpass=f=120"),
  rain: R(3, `0.35*${noise}`, "rain", "highpass=f=1000,lowpass=f=7000"),
  splash: R(0.8, sum(burst(0, 0.5, 0.6, 7), `0.5*sin(2*PI*(500*exp(-9*t)+150)*t)*exp(-8*t)`), "a water splash", "highpass=f=300"),
  gulp: R(0.4, `0.6*sin(2*PI*(250+300*t)*t)*exp(-7*t)`, "a gulp"),
  giggle: R(0.9, `0.4*sin(2*PI*(700+200*sin(2*PI*11*t))*t)*exp(-2*t)*(0.6+0.4*sin(2*PI*11*t))`, "a tiny giggle sound"),
  gasp: R(0.6, `0.4*${noise}*pow(sin(PI*t/0.6),2)`, "a quick gasp", "highpass=f=500,lowpass=f=2600"),
  sigh: R(1.2, `0.3*${noise}*pow(sin(PI*t/1.2),2)`, "a sigh", "lowpass=f=1200"),
  suspense: R(2.2, sum(`0.4*sin(2*PI*110*t)`, `0.3*sin(2*PI*116.5*t)`, `0.2*sin(2*PI*55*t)`) + `*sin(PI*t/2.2)`, "a tense rising drone before something bad"),
};

export type SfxName = keyof typeof SFX;
export const SFX_NAMES = Object.keys(SFX);
export const sfxMenu = () => SFX_NAMES.map((n) => `${n} (${SFX[n].about})`).join("; ");

export async function makeSfxFile(name: string, dir: string): Promise<string | null> {
  const r = SFX[name];
  if (!r) return null;
  const out = join(dir, `sfx-${name}.wav`);
  if (!existsSync(out)) {
    const args = ["-y", "-loglevel", "error", "-f", "lavfi", "-i", r.src];
    args.push("-af", [r.fx, "afade=t=in:st=0:d=0.004", "volume=0.9", "alimiter=limit=0.9"].filter(Boolean).join(","), "-ac", "2", out);
    await run("ffmpeg", args);
  }
  return out;
}

// ------------------------------------------------------------------ soft background music
const SR = 44100;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
type Style = { name: string; about: string; bpm: number; chords: number[][]; bass: number; arp: "none" | "up" | "pluck" | "pairs"; wave: "sine" | "tri"; pad: number; arpVol: number; swing: number };

export const MUSIC: Style[] = [
  { name: "Calm Morning", about: "calm, soft and warm, for explainers and facts", bpm: 66, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], bass: 1, arp: "pluck", wave: "sine", pad: 0.5, arpVol: 0.5, swing: 0 },
  { name: "Soft Lo-Fi", about: "relaxed lo-fi chords, chill storytelling", bpm: 72, chords: [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]], bass: 1, arp: "pairs", wave: "tri", pad: 0.35, arpVol: 0.45, swing: 0.12 },
  { name: "Dreamy Clouds", about: "floating dreamy pads, wonder and space", bpm: 54, chords: [[57, 64, 67, 72], [53, 60, 65, 69], [60, 67, 71, 76], [55, 62, 67, 71]], bass: 0, arp: "none", wave: "sine", pad: 0.8, arpVol: 0, swing: 0 },
  { name: "Gentle Piano", about: "simple piano-like notes, emotional and sweet", bpm: 60, chords: [[60, 64, 67], [67, 71, 74], [69, 72, 76], [65, 69, 72]], bass: 1, arp: "up", wave: "tri", pad: 0.15, arpVol: 0.75, swing: 0 },
  { name: "Warm Sunset", about: "warm hopeful feeling, nice endings", bpm: 78, chords: [[65, 69, 72, 76], [64, 67, 71, 74], [62, 65, 69, 72], [67, 71, 74, 77]], bass: 1, arp: "pluck", wave: "sine", pad: 0.5, arpVol: 0.5, swing: 0.05 },
  { name: "Quiet Mystery", about: "dark soft and curious, mysteries and secrets", bpm: 58, chords: [[57, 60, 64, 69], [55, 58, 62, 67], [53, 57, 60, 65], [52, 56, 59, 64]], bass: 1, arp: "pluck", wave: "tri", pad: 0.55, arpVol: 0.38, swing: 0 },
  { name: "Hopeful Dawn", about: "uplifting and light, good news and progress", bpm: 84, chords: [[60, 64, 67, 72], [62, 67, 71, 74], [57, 64, 69, 72], [65, 69, 72, 77]], bass: 1, arp: "up", wave: "sine", pad: 0.4, arpVol: 0.55, swing: 0 },
  { name: "Playful Breeze", about: "light and bouncy but still soft, fun topics", bpm: 96, chords: [[60, 64, 67, 71], [65, 69, 72, 76], [62, 65, 69, 74], [67, 71, 74, 77]], bass: 1, arp: "pairs", wave: "tri", pad: 0.25, arpVol: 0.6, swing: 0.1 },
];
export const MUSIC_NAMES = MUSIC.map((m) => m.name);
export const musicMenu = () => MUSIC.map((m) => `${m.name} (${m.about})`).join("; ");

function oscAt(wave: "sine" | "tri", ph: number): number {
  return wave === "sine" ? Math.sin(2 * Math.PI * ph) : 2 * Math.abs(2 * (ph - Math.floor(ph + 0.5))) - 1;
}

export async function makeMusic(name: string, dir: string, seconds = 72): Promise<string> {
  const st = MUSIC.find((m) => m.name.toLowerCase() === name.toLowerCase()) ?? MUSIC[0];
  const out = join(dir, `music-${st.name.replace(/\W+/g, "-")}.wav`);
  if (existsSync(out)) return out;
  const n = Math.floor(seconds * SR);
  const L = new Float32Array(n), Rr = new Float32Array(n);
  const beat = 60 / st.bpm, bar = beat * 4;
  const nbars = Math.floor(seconds / bar);
  for (let b = 0; b < nbars; b++) {
    const ch = st.chords[b % st.chords.length];
    const t0 = b * bar, t1 = t0 + bar;
    const i0 = Math.floor(t0 * SR), i1 = Math.min(n, Math.floor((t1 + 0.6) * SR));
    // pad: each chord note as two slightly detuned oscillators with a slow swell
    for (const m of ch) {
      const f = mtof(m - 12);
      for (const [det, pan] of [[0.997, 0.35], [1.003, 0.65]] as const) {
        let ph = Math.random();
        for (let i = i0; i < i1; i++) {
          const t = i / SR - t0;
          const env = Math.min(1, t / (bar * 0.45)) * Math.min(1, Math.max(0, (bar + 0.6 - t) / 0.6));
          const v = oscAt("sine", ph) * env * st.pad * 0.05;
          ph += (f * det) / SR;
          L[i] += v * (1 - pan); Rr[i] += v * pan;
        }
      }
    }
    // bass: root once per bar, soft
    if (st.bass) {
      const f = mtof(ch[0] - 24);
      for (let i = i0; i < Math.min(n, Math.floor((t0 + bar * 0.98) * SR)); i++) {
        const t = i / SR - t0;
        const v = Math.sin(2 * Math.PI * f * t) * Math.exp(-0.9 * t) * 0.16 * Math.min(1, t * 30);
        L[i] += v; Rr[i] += v;
      }
    }
    // arpeggio notes
    if (st.arp !== "none") {
      const steps = st.arp === "pairs" ? 8 : 8;
      for (let s = 0; s < steps; s++) {
        const idx = st.arp === "up" ? s % ch.length : st.arp === "pairs" ? [0, 2, 1, 3, 0, 2, 1, 3][s] % ch.length : [0, 1, 2, 3, 2, 1, 2, 3][s] % ch.length;
        if (st.arp === "pluck" && s % 2 === 1 && s % 4 !== 3) continue;
        const swing = s % 2 === 1 ? st.swing * beat * 0.5 : 0;
        const ts = t0 + s * (bar / steps) + swing;
        const f = mtof(ch[idx % ch.length] + 12);
        const j0 = Math.floor(ts * SR), len = Math.floor(1.6 * SR);
        const pan = 0.3 + 0.4 * ((s * 37) % 10) / 10;
        let ph = 0;
        for (let j = 0; j < len && j0 + j < n; j++) {
          const t = j / SR;
          const v = (oscAt(st.wave, ph) * 0.7 + Math.sin(2 * Math.PI * 2 * ph) * 0.15) * Math.exp(-3.2 * t) * Math.min(1, t * 120) * st.arpVol * 0.12;
          ph += f / SR;
          L[j0 + j] += v * (1 - pan); Rr[j0 + j] += v * pan;
        }
      }
    }
  }
  // gentle room: a few feedback echoes, then a low pass to keep it soft
  const echo = (buf: Float32Array, d: number, g: number) => { for (let i = d; i < n; i++) buf[i] += buf[i - d] * g; };
  for (const [d, g] of [[Math.floor(0.19 * SR), 0.3], [Math.floor(0.37 * SR), 0.22]] as const) { echo(L, d, g); echo(Rr, d + 211, g); }
  let lp1 = 0, lp2 = 0;
  const a = 0.18;
  const fadeN = Math.floor(2 * SR);
  const pcm = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    lp1 += a * (L[i] - lp1); lp2 += a * (Rr[i] - lp2);
    const fade = Math.min(1, i / fadeN) * Math.min(1, (n - i) / fadeN); // loops cleanly because both ends are silent
    const l = Math.max(-1, Math.min(1, lp1 * 2.2 * fade)), r = Math.max(-1, Math.min(1, lp2 * 2.2 * fade));
    pcm.writeInt16LE(Math.round(l * 30000), i * 4);
    pcm.writeInt16LE(Math.round(r * 30000), i * 4 + 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVEfmt ", 8); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22);
  header.writeUInt32LE(SR, 24); header.writeUInt32LE(SR * 4, 28); header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34); header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
  await writeFile(out, Buffer.concat([header, pcm]));
  return out;
}
