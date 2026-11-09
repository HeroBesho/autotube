"use client";

import { useEffect, useRef } from "react";
import AuthCard from "@/components/AuthCard";
import CursorRing from "@/components/CursorRing";
import Hero3D from "./Hero3D";
import { BRAND } from "@/lib/brand";
import { LegalLinks } from "@/components/LegalPage";
import "./landing.css";

const IDEAS = [
  {
    idea: "Three myths about speedrunning, told like a nature documentary",
    title: "Speedrunning myths, debunked",
    desc: "Three things most players get wrong about speedrunning, and what the fastest runners actually do.",
    words: "69 words, about 30 seconds",
  },
  {
    idea: "Why boss music hits harder than the fight itself",
    title: "The secret behind great boss music",
    desc: "How composers build tension so a boss fight feels huge before the first hit lands.",
    words: "71 words, about 30 seconds",
  },
  {
    idea: "Hidden rooms players missed for years",
    title: "Secret rooms nobody found for years",
    desc: "Four hidden areas that stayed undiscovered long after release, and how players finally found them.",
    words: "66 words, about 30 seconds",
  },
];

function hexToRgb(h: string): number[] {
  const s = h.replace("#", "");
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}

export default function Landing() {
  const rootRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const bar = barRef.current;
    if (!root || !bar) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const q = <T extends Element>(s: string) => root.querySelector<T>(s);
    const qa = <T extends Element>(s: string) => Array.from(root.querySelectorAll<T>(s));
    const timers = new Set<number>();
    let dead = false;
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (!dead) fn();
      }, ms);
      timers.add(id);
    };

    // Smooth in-page links
    const linkCleanups = qa<HTMLElement>("[data-scroll]").map((a) => {
      const onClick = (e: Event) => {
        e.preventDefault();
        document.getElementById(a.dataset.scroll ?? "")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      };
      a.addEventListener("click", onClick);
      return () => a.removeEventListener("click", onClick);
    });

    // Scroll-controlled colour journey
    const secs = qa<HTMLElement>("[data-color]").map((el) => ({ el, c: hexToRgb(el.dataset.color ?? "#d91e2b") }));
    let cs: number[] = [];
    let lastBg = "";
    const measure = () => {
      const sy = window.scrollY;
      cs = secs.map((s) => {
        const r = s.el.getBoundingClientRect();
        return sy + r.top + r.height / 2;
      });
    };
    const journey = () => {
      const y = window.scrollY + window.innerHeight * 0.5;
      let c = secs[secs.length - 1].c;
      if (y <= cs[0]) c = secs[0].c;
      else {
        for (let i = 0; i < cs.length - 1; i++) {
          if (y >= cs[i] && y < cs[i + 1]) {
            const t = (y - cs[i]) / (cs[i + 1] - cs[i]);
            const a = secs[i].c, b = secs[i + 1].c;
            c = [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * t));
            break;
          }
        }
      }
      const bg = `rgb(${c.join(",")})`;
      if (bg !== lastBg) {
        lastBg = bg;
        root.style.background = bg;
      }
    };

    // Parallax: panels drift a little. Their chips are children, so they never move on their own.
    const para = qa<HTMLElement>("[data-speed]").map((el) => ({
      el,
      sp: parseFloat(el.dataset.speed ?? "0"),
      sec: el.closest("section") as HTMLElement,
    }));
    const parallax = () => {
      if (reduce) return;
      const vh = window.innerHeight;
      para.forEach((p) => {
        const r = p.sec.getBoundingClientRect();
        if (r.bottom < -300 || r.top > vh + 300) return;
        const d = Math.max(-40, Math.min(40, (r.top + r.height / 2 - vh / 2) * p.sp));
        p.el.style.transform = `translate3d(0,${d.toFixed(1)}px,0)`;
      });
    };

    const progress = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = `scaleX(${h > 0 ? Math.min(1, window.scrollY / h) : 0})`;
    };

    let queued = false;
    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        if (dead) return;
        journey();
        parallax();
        progress();
      });
    };
    const remeasure = () => {
      measure();
      onScroll();
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", remeasure);
    window.addEventListener("load", remeasure);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(remeasure) : null;
    ro?.observe(root);

    // Typing demo
    const typed = q<HTMLElement>("#typed");
    const wTitle = q<HTMLElement>("#w-title");
    const wDesc = q<HTMLElement>("#w-desc");
    const wScript = q<HTMLElement>("#w-script");
    let typing = false;
    const startTyping = () => {
      if (reduce || typing || !typed) return;
      typing = true;
      let k = 0;
      const cycle = () => {
        const idx = k % IDEAS.length;
        const s = IDEAS[idx].idea;
        let n = 0;
        k++;
        typed.textContent = "";
        const type = () => {
          n++;
          typed.textContent = s.slice(0, n);
          if (n < s.length) later(type, 34);
          else {
            if (wTitle) wTitle.textContent = IDEAS[idx].title;
            if (wDesc) wDesc.textContent = IDEAS[idx].desc;
            if (wScript) wScript.textContent = IDEAS[idx].words;
            later(erase, 2200);
          }
        };
        const erase = () => {
          n = Math.max(0, n - 3);
          typed.textContent = s.slice(0, n);
          if (n > 0) later(erase, 16);
          else cycle();
        };
        type();
      };
      cycle();
    };

    // Counters
    const countUp = (el: HTMLElement) => {
      const target = Number(el.dataset.count);
      if (reduce) {
        el.textContent = String(target);
        return;
      }
      let t0 = 0;
      const step = (ts: number) => {
        if (dead) return;
        if (!t0) t0 = ts;
        const p = Math.min(1, (ts - t0) / 1400);
        el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };

    // Reveals and panel animations
    const observers: IntersectionObserver[] = [];
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.15 }
    );
    qa(".rv").forEach((el) => io.observe(el));
    const io2 = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add("run");
          io2.unobserve(e.target);
          if (e.target.id === "vis-write") startTyping();
        }),
      { threshold: 0.35 }
    );
    qa(".pvis").forEach((el) => io2.observe(el));
    const io3 = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            countUp(e.target as HTMLElement);
            io3.unobserve(e.target);
          }
        }),
      { threshold: 0.6 }
    );
    qa<HTMLElement>("[data-count]").forEach((el) => io3.observe(el));
    observers.push(io, io2, io3);

    onScroll();

    return () => {
      dead = true;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", remeasure);
      window.removeEventListener("load", remeasure);
      ro?.disconnect();
      linkCleanups.forEach((f) => f());
      observers.forEach((o) => o.disconnect());
      timers.forEach((id) => clearTimeout(id));
    };
  }, []);

  return (
    <main ref={rootRef} className="lp">
      <div id="lp-progress" ref={barRef} aria-hidden="true" />
      <CursorRing />

      <section className="lp-hero" data-color="#d91e2b">
        <div className="wrap">
          <div className="lp-top">
            <span className="brand">{BRAND.name}</span>
            <span className="tag">Free plan: 3 videos a day</span>
          </div>
          <div className="lp-grid">
            <div className="rv">
              <h1>Your channel posts while you&apos;re away.</h1>
              <p className="lead">
                Connect your accounts once. {BRAND.name} writes the idea, renders the video, runs a safety check and
                uploads it to YouTube on your schedule. Or press one button and get a video right now.
              </p>
              <div className="lp-row">
                <a className="btn btn-tally" href="#start" data-scroll="start">
                  Create free account
                </a>
                <a className="btn btn-line" href="#how" data-scroll="how">
                  See how it works
                </a>
              </div>
            </div>
            <Hero3D />
          </div>
        </div>
      </section>

      <section className="lp-feature" id="how" data-color="#8e1118">
        <div className="wrap">
          <div className="lp-grid">
            <div className="rv">
              <h2>It writes the idea for you.</h2>
              <p className="lead2">
                Give it a topic or leave the box empty. It writes the script, the title and the description for the
                length you chose.
              </p>
            </div>
            <div className="pvis" id="vis-write" data-speed="-0.08">
              <div className="pcard">
                <p className="small muted">Idea</p>
                <div className="typebox">
                  <span id="typed">{IDEAS[0].idea}</span>
                  <i className="caret" />
                </div>
                <div className="wrow">
                  <span className="small muted">Title</span>
                  <p id="w-title">{IDEAS[0].title}</p>
                </div>
                <div className="wrow">
                  <span className="small muted">Description</span>
                  <p id="w-desc">{IDEAS[0].desc}</p>
                </div>
                <div className="wrow">
                  <span className="small muted">Script</span>
                  <p className="tnum" id="w-script">
                    {IDEAS[0].words}
                  </p>
                </div>
              </div>
              <div className="chip c-a">OpenAI</div>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-feature flip" data-color="#5c0a10">
        <div className="wrap">
          <div className="lp-grid">
            <div className="rv">
              <h2>It renders every clip and adds the voice.</h2>
              <p className="lead2">
                Your fal.ai or Replicate account makes the video clips. Your ElevenLabs account reads the script aloud.
                You pay those providers directly for what you make.
              </p>
            </div>
            <div className="pvis" id="vis-render" data-speed="-0.08">
              <div className="pcard">
                <p className="small muted">Clips</p>
                <div className="tiles">
                  {Array.from({ length: 6 }, (_, i) => (
                    <div key={i} className="tile" style={{ ["--d" as string]: `${i * 0.25}s` }}>
                      <b />
                    </div>
                  ))}
                </div>
                <p className="small muted" style={{ marginTop: 18 }}>
                  Voice-over
                </p>
                <div className="wave">
                  {Array.from({ length: 30 }, (_, i) => (
                    <i key={i} style={{ ["--i" as string]: i }} />
                  ))}
                </div>
              </div>
              <div className="chip c-b">fal.ai</div>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-feature" data-color="#0E7C66">
        <div className="wrap">
          <div className="lp-grid">
            <div className="rv">
              <h2>Everything is checked before it goes live.</h2>
              <p className="lead2">
                Your idea, the script, the title and the description go through a safety check first. If something is
                blocked, nothing is rendered and your credits come back. Every upload is labeled as AI-generated.
              </p>
            </div>
            <div className="pvis" id="vis-safe" data-speed="-0.08">
              <div className="pcard">
                {[
                  "Your idea is checked",
                  "The script is checked",
                  "The title and description are checked",
                  "The upload is labeled as AI-generated",
                  "Blocked? Your credits are returned",
                ].map((t, i) => (
                  <div key={t} className="chk-row">
                    <span className="chk" style={{ ["--d" as string]: `${0.2 + i * 0.5}s` }} />
                    {t}
                  </div>
                ))}
              </div>
              <div className="chip c-a">Safety check</div>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-feature flip" data-color="#B8262B">
        <div className="wrap">
          <div className="lp-grid">
            <div className="rv">
              <h2>Then it posts to your channel.</h2>
              <p className="lead2">
                Connect your YouTube channel once with Google sign-in. New videos upload on your schedule, day and
                night. Until Google approves the app, uploads stay private.
              </p>
            </div>
            <div className="pvis" id="vis-pub" data-speed="-0.08">
              <div className="pcard ytcard">
                <div className="thumb">
                  <i />
                </div>
                <p style={{ marginTop: 14, fontWeight: 600 }}>Hidden rooms players missed for years</p>
                <div className="ytbar">
                  <b />
                </div>
                <div className="ytstat">
                  <span className="up">Uploading to your channel</span>
                  <span className="lv">
                    <span className="dot" />
                    Live
                  </span>
                </div>
              </div>
              <div className="chip c-b">YouTube</div>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-stats" data-color="#0b0606">
        <div className="wrap">
          <div className="cnt">
            {[
              [24, "hours a day on autopilot"],
              [3, "free videos a day"],
              [30, "credits when you sign up"],
              [4, "accounts you connect, all of them yours"],
            ].map(([n, label]) => (
              <div key={label} className="rv">
                <b data-count={n}>{n}</b>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-plans" data-color="#0b0606">
        <div className="wrap">
          <h2 className="rv">Start free. Upgrade when you need more.</h2>
          <div className="pgrid">
            <div className="plan cur rv">
              <h3>Free</h3>
              <p className="price">$0</p>
              <ul>
                <li>30 credits</li>
                <li>Up to 3 videos a day</li>
              </ul>
            </div>
            <div className="plan rv">
              <h3>Starter</h3>
              <p className="price">
                $9 <small>/ month</small>
              </p>
              <ul>
                <li>300 credits</li>
                <li>Up to 10 videos a day</li>
              </ul>
            </div>
            <div className="plan rv">
              <h3>Pro</h3>
              <p className="price">
                $29 <small>/ month</small>
              </p>
              <ul>
                <li>1,200 credits</li>
                <li>No daily limit</li>
              </ul>
            </div>
          </div>
          <p className="muted rv" style={{ marginTop: 16, fontSize: 14, maxWidth: "62ch" }}>
            A 15 second video costs 5 credits, 30 seconds costs 10 and 60 seconds costs 20. Starter and Pro are example
            plans. Real plans are set by the site owner.
          </p>
        </div>
      </section>

      <section className="lp-cta" id="start" data-color="#d91e2b">
        <div className="wrap">
          <div className="lp-grid">
            <div className="rv">
              <h2>Start your channel on autopilot.</h2>
              <p className="lead2" style={{ fontSize: 17 }}>
                Create an account, add your keys, and your first video can be live within minutes.
              </p>
            </div>
            <div className="rv">
              <AuthCard />
            </div>
          </div>
          <p className="lp-foot">Videos are made with AI and labeled that way on YouTube.</p>
          <LegalLinks className="lp-foot" />
        </div>
      </section>
    </main>
  );
}
