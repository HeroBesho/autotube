"use client";

import { useEffect, useRef, useState } from "react";

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// A miniature of the studio, drawn once and used as the face of the 3D screen.
function drawScreen(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 576;
  const g = c.getContext("2d")!;
  const font = "system-ui, -apple-system, Segoe UI, sans-serif";
  g.fillStyle = "#0b0606";
  g.fillRect(0, 0, 1024, 576);
  g.fillStyle = "#1a0b0b";
  g.fillRect(0, 0, 1024, 60);
  g.fillStyle = "#ff4545";
  g.beginPath();
  g.arc(36, 30, 8, 0, 7);
  g.fill();
  g.fillStyle = "#d8b8ae";
  g.font = `600 22px ${font}`;
  g.fillText("Autopilot on", 56, 38);
  const gr = g.createLinearGradient(40, 96, 560, 420);
  gr.addColorStop(0, "#d91e2b");
  gr.addColorStop(1, "#ffb000");
  g.fillStyle = gr;
  roundRect(g, 40, 96, 540, 304, 18);
  g.fill();
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.moveTo(272, 196);
  g.lineTo(272, 300);
  g.lineTo(362, 248);
  g.closePath();
  g.fill();
  g.fillStyle = "#fff4e8";
  g.font = `700 30px ${font}`;
  g.fillText("Hidden rooms players", 612, 130);
  g.fillText("missed for years", 612, 168);
  const rows: [string, boolean][] = [
    ["Idea written", true],
    ["Safety check passed", true],
    ["Clips rendered", true],
    ["Uploading to YouTube", false],
  ];
  rows.forEach(([text, done], i) => {
    const y = 236 + i * 56;
    g.strokeStyle = done ? "#ffc933" : "#4a1b1b";
    g.lineWidth = 3;
    g.fillStyle = done ? "#ffc933" : "transparent";
    g.beginPath();
    g.arc(630, y, 14, 0, 7);
    if (done) g.fill();
    g.stroke();
    if (done) {
      g.strokeStyle = "#0b0606";
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(623, y);
      g.lineTo(629, y + 6);
      g.lineTo(638, y - 6);
      g.stroke();
    }
    g.fillStyle = done ? "#fff4e8" : "#ffc933";
    g.font = `500 24px ${font}`;
    g.fillText(text, 662, y + 8);
  });
  const labels = ["Write", "Safety", "Render", "Upload", "Live"];
  labels.forEach((label, i) => {
    const x = 40 + i * 190;
    g.fillStyle = i < 4 ? "#ffc933" : "#ff4545";
    roundRect(g, x, 470, 176, 10, 5);
    g.fill();
    g.fillStyle = "#d8b8ae";
    g.font = `500 20px ${font}`;
    g.fillText(label, x, 512);
  });
  return c;
}

// The floating 3D screen in the hero. If WebGL or three.js is unavailable it falls back to a flat card.
export default function Hero3D() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [no3d, setNo3d] = useState(false);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    let cleanup = () => {};
    let cancelled = false;

    (async () => {
      let THREE: typeof import("three");
      try {
        THREE = await import("three");
      } catch {
        if (!cancelled) setNo3d(true);
        return;
      }
      if (cancelled) return;

      let renderer: import("three").WebGLRenderer;
      try {
        // Keep colours as written, so the 3D scene matches the rest of the page.
        if (THREE.ColorManagement) THREE.ColorManagement.enabled = false;
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      } catch {
        setNo3d(true);
        return;
      }

      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
      camera.position.set(0, 0, 9);
      scene.add(new THREE.AmbientLight(0xffffff, 0.7));
      const key = new THREE.DirectionalLight(0xffffff, 0.9);
      key.position.set(3, 4, 6);
      scene.add(key);
      const rim = new THREE.PointLight(0xffc933, 0.9, 22);
      rim.position.set(-4, -2, 3);
      scene.add(rim);

      const tex = new THREE.CanvasTexture(drawScreen());
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;

      const group = new THREE.Group();
      scene.add(group);
      const W = 3.6, H = 2.025, D = 0.16;
      const ink = new THREE.MeshStandardMaterial({ color: 0x1a0b0b, roughness: 0.5, metalness: 0.25 });
      const face = new THREE.MeshBasicMaterial({ map: tex });
      group.add(new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [ink, ink, ink, ink, face, ink]));
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(W + 0.2, H + 0.2, D * 0.6),
        new THREE.MeshStandardMaterial({ color: 0x070303, roughness: 0.4, metalness: 0.4 })
      );
      frame.position.z = -0.07;
      group.add(frame);

      // Floating play button
      const play = new THREE.Group();
      const discGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.14, 48);
      discGeo.rotateX(Math.PI / 2);
      play.add(
        new THREE.Mesh(
          discGeo,
          new THREE.MeshStandardMaterial({ color: 0xffc933, roughness: 0.35, metalness: 0.1, emissive: 0x3d2b00 })
        )
      );
      const sh = new THREE.Shape();
      sh.moveTo(-0.13, -0.2);
      sh.lineTo(0.23, 0);
      sh.lineTo(-0.13, 0.2);
      sh.closePath();
      const tri = new THREE.Mesh(
        new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }),
        new THREE.MeshStandardMaterial({ color: 0x0b0606, roughness: 0.6 })
      );
      tri.position.z = 0.07;
      play.add(tri);
      play.position.set(1.35, -0.8, 0.62);
      group.add(play);

      // Small video cards that bob around the screen
      const cards: { mesh: import("three").Mesh; y: number; r: number }[] = [];
      (
        [
          [0xfff4e8, -2.35, 1.1, 0.8, 0.12],
          [0xff4545, 2.45, 1.25, -0.5, -0.1],
          [0xff5a36, -2.15, -1.15, 0.4, -0.06],
        ] as const
      ).forEach(([color, x, y, z, r]) => {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.54, 0.05),
          new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1 })
        );
        m.position.set(x, y, z);
        m.rotation.z = r;
        group.add(m);
        cards.push({ mesh: m, y, r });
      });

      let running = false;
      let raf = 0;
      let stageVisible = true;
      let mx = 0, my = 0, tmx = 0, tmy = 0;

      const pose = (t: number) => {
        const p = Math.min(1, window.scrollY / (window.innerHeight * 0.9));
        group.rotation.y = -0.35 + mx * 0.4 + p * 1.2;
        group.rotation.x = 0.08 - my * 0.22 + p * 0.15;
        group.position.y = Math.sin(t * 0.9) * 0.1 + p * 0.6;
        group.scale.setScalar(1 - p * 0.25);
        cards.forEach((c, i) => {
          c.mesh.position.y = c.y + Math.sin(t * (0.8 + i * 0.2) + i * 2) * 0.15;
          c.mesh.rotation.z = c.r + Math.sin(t * 0.5 + i) * 0.08;
        });
        play.position.z = 0.62 + Math.sin(t * 1.4) * 0.05;
      };

      const size = () => {
        const w = stage.clientWidth, h = stage.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.position.z = camera.aspect < 0.9 ? 11 : camera.aspect < 1.3 ? 9.8 : 9;
        camera.updateProjectionMatrix();
        pose(0);
        renderer.render(scene, camera);
      };

      const loop = (ts: number) => {
        raf = 0;
        if (!running) return;
        mx += (tmx - mx) * 0.06;
        my += (tmy - my) * 0.06;
        pose(ts / 1000);
        renderer.render(scene, camera);
        raf = requestAnimationFrame(loop);
      };
      const update = () => {
        running = stageVisible && !reduce;
        if (running && !raf) raf = requestAnimationFrame(loop);
      };

      const onMove = (e: MouseEvent) => {
        tmx = (e.clientX / window.innerWidth - 0.5) * 2;
        tmy = (e.clientY / window.innerHeight - 0.5) * 2;
      };
      const onScrollStill = () => {
        pose(0);
        renderer.render(scene, camera);
      };
      window.addEventListener("mousemove", onMove);
      if (reduce) window.addEventListener("scroll", onScrollStill, { passive: true });

      const ro = new ResizeObserver(size);
      ro.observe(stage);
      const io = new IntersectionObserver((es) => {
        stageVisible = es[0].isIntersecting;
        update();
      });
      io.observe(stage);

      size();
      update();

      cleanup = () => {
        running = false;
        if (raf) cancelAnimationFrame(raf);
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("scroll", onScrollStill);
        ro.disconnect();
        io.disconnect();
        scene.traverse((o) => {
          const mesh = o as import("three").Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
        });
        tex.dispose();
        renderer.dispose();
      };
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  return (
    <div ref={stageRef} className={`stage${no3d ? " no3d" : ""}`}>
      <canvas ref={canvasRef} aria-hidden="true" />
      <div className="fallback" aria-hidden="true">
        <i />
      </div>
    </div>
  );
}
