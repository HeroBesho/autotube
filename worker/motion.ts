// How the thing the narrator talks about (the "subject" cut-out) moves, and what the character does with it.
// Every path is an ffmpeg expression of t (seconds), so the same text is used to draw the video and to test it.
export const MOTIONS = ["float", "bounce", "kick", "throw", "roll", "walk", "hop", "hold", "pet", "fall", "spin"] as const;
export type Motion = (typeof MOTIONS)[number];

// the character's matching action (used when the script does not choose one)
export const MOTION_ACTION: Partial<Record<Motion, "kick" | "throw" | "hold" | "pet" | "jump">> = { kick: "kick", throw: "throw", hold: "hold", pet: "pet", hop: "jump" };

export type MotionCtx = {
  W: number; H: number;
  skX: number; skY: number; skW: number; skH: number; // where the object rests, and its size (pixels)
  cx: number; feet: number; ch: number; cw: number; // the character's centre, feet line, height, width
  dir: -1 | 1; // which way the object is from the character
};
export type Plan = {
  x: string; y: string; rot: string | null; // the object's centre and tilt (degrees), after it popped in
  point: { x: number; y: number } | null; // where the character's hand goes (percent of the picture)
  kt: number; // when the big moment (the kick, the throw) happens
};

const u = (a: number, b: number) => `clip((t-${a.toFixed(2)})/${(b - a).toFixed(2)},0,1)`;
const f = (n: number) => n.toFixed(1);

export function motionPlan(m: Motion, c: MotionCtx): Plan | null {
  const ground = c.feet - c.skH * 0.5 - c.H * 0.004;
  const pct = (x: number, y: number) => ({ x: Math.min(95, Math.max(5, (x / c.W) * 100)), y: Math.min(85, Math.max(8, (y / c.H) * 100)) });
  switch (m) {
    case "bounce": {
      // dropped, bounces lower and lower
      const A = c.H * 0.2;
      return { x: `${c.skX}`, y: `${f(ground)}-${f(A)}*abs(sin(PI*(t+0.2)/0.85))*max(0,1-t/3.2)`, rot: null, point: pct(c.skX, c.skY), kt: 0 };
    }
    case "kick": {
      const kt = 1.0, fly = 0.85;
      const sx = c.cx + c.dir * c.cw * 0.42, sy = ground;
      const k = u(kt, kt + fly);
      const arc = c.H * 0.2;
      const settle = `max(0,1-(t-${kt + fly})/1.3)*abs(sin(PI*(t-${kt + fly})/0.5))*${f(c.H * 0.035)}*gte(t,${kt + fly})`;
      return { x: `${f(sx)}+(${f(c.skX)}-${f(sx)})*${k}`, y: `${f(sy)}-${f(arc)}*4*${k}*(1-${k})-${settle}`, rot: `${c.dir * 720}*${k}`, point: null, kt };
    }
    case "throw": {
      const kt = 1.0;
      const sx = c.cx + c.dir * c.cw * 0.3, sy = c.feet - c.ch * 0.86;
      const out = u(kt, kt + 0.9), back = u(kt + 1.6, kt + 2.5);
      const arc = c.H * 0.16;
      const k = `(${out}-${back})`;
      return { x: `${f(sx)}+(${f(c.skX)}-${f(sx)})*${k}`, y: `${f(sy)}+(${f(c.skY)}-${f(sy)})*${k}-${f(arc)}*4*${out}*(1-${out})-${f(arc)}*4*${back}*(1-${back})`, rot: `${c.dir * 360}*${k}`, point: pct(c.skX, c.skY), kt };
    }
    case "roll": {
      const sx = c.cx + c.dir * c.cw * 0.5;
      const k = `(3*pow(${u(0.6, 2.6)},2)-2*pow(${u(0.6, 2.6)},3))`;
      return { x: `${f(sx)}+(${f(c.skX)}-${f(sx)})*${k}`, y: `${f(ground)}`, rot: `${c.dir * 540}*${k}`, point: null, kt: 0.6 };
    }
    case "walk": {
      const k = u(0.5, 3.4);
      const x0 = c.skX, x1 = c.cx + c.dir * c.cw * 0.6;
      return { x: `${f(x0)}+(${f(x1)}-${f(x0)})*${k}`, y: `${f(ground)}-${f(c.skH * 0.05)}*abs(sin(2*PI*t*2.2))`, rot: `4*sin(2*PI*t*2.2)`, point: null, kt: 0 };
    }
    case "hop":
      return { x: `${c.skX}`, y: `${f(ground)}-${f(c.H * 0.1)}*abs(sin(PI*(t-0.3)/0.7))*gte(t,0.3)`, rot: `5*sin(2*PI*t*1.4)`, point: null, kt: 0 };
    case "hold": {
      const hx = c.cx + c.dir * c.cw * 0.42, hy = c.feet - c.ch * 0.62;
      return { x: `${f(hx)}+3*sin(2*PI*t/2.2)`, y: `${f(hy)}+6*sin(2*PI*t/1.7)`, rot: `3*sin(2*PI*t/2.6)`, point: pct(hx, hy), kt: 0 };
    }
    case "pet": {
      const px = c.cx + c.dir * c.cw * 0.62, py = Math.min(ground, c.feet - c.skH * 0.5);
      return { x: `${f(px)}`, y: `${f(py)}+${f(c.skH * 0.015)}*sin(2*PI*t*2.4)`, rot: `2*sin(2*PI*t*2.4)`, point: pct(px, py - c.skH * 0.3), kt: 0 };
    }
    case "fall": {
      const k = u(0.3, 1.1);
      const bounce = `abs(sin(PI*(t-1.1)/0.4))*${f(c.H * 0.03)}*max(0,1-(t-1.1)/0.9)*gte(t,1.1)`;
      return { x: `${c.skX}`, y: `${f(c.skY)}-${f(c.H * 0.6)}*pow(1-${k},2)-${bounce}`, rot: `${c.dir * 25}*(1-${k})`, point: pct(c.skX, c.skY), kt: 1.1 };
    }
    case "spin":
      return { x: `${c.skX}+8*sin(2*PI*t/3)`, y: `${c.skY}+10*sin(2*PI*t/2.4)`, rot: `${c.dir * 360}*t/1.6`, point: pct(c.skX, c.skY), kt: 0 };
    default:
      return null; // "float": the earlier pop and float variants
  }
}
