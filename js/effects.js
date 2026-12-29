// Domain effects drawn over the camera picture, all made in code.
// aura(): while a sign is held, light and sparks gather around the hands.
// domain(): once it has been held long enough, the whole screen becomes the domain.
// Ported from domains/effects.py, simplified for a 2D canvas.

let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const N = 260;
const PX = Array.from({ length: N }, rand);
const PY = Array.from({ length: N }, rand);
const PV = Array.from({ length: N }, () => 0.3 + 0.7 * rand());
const PA = Array.from({ length: N }, () => rand() * Math.PI * 2);
const CUTS = Array.from({ length: 400 }, () => [rand(), rand(), rand(), rand()]);

function flash(ctx, w, h, color, amount) {
  if (amount <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, amount);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function vignette(ctx, w, h, strength = 0.75) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.hypot(w, h) / 2);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// The camera picture, again, with a filter (grayscale and so on).
function camera(ctx, cam, w, h, filter, alpha = 1) {
  if (!cam) return;
  ctx.save();
  ctx.filter = filter;
  ctx.globalAlpha = alpha;
  cam(ctx, w, h);
  ctx.restore();
}

export function aura(ctx, t, strength, handsPx, accent, signId) {
  if (!handsPx.length || strength <= 0) return;
  const pts = handsPx.flat();
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const cy = ys.reduce((a, b) => a + b, 0) / ys.length;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 80);
  const r = span * (0.7 + 0.25 * Math.sin(t * 6));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.4);
  g.addColorStop(0, hexA(accent, 0.55 * strength));
  g.addColorStop(0.6, hexA(accent, 0.2 * strength));
  g.addColorStop(1, hexA(accent, 0));
  ctx.fillStyle = g;
  ctx.fillRect(cx - r * 1.5, cy - r * 1.5, r * 3, r * 3);
  const unit = Math.max(1, span / 160);
  for (let i = 0; i < 40; i++) {
    const a = PA[i] + t * 2.5 * PV[i];
    const rr = span * (0.55 + 0.5 * PV[i]) * (1.15 - 0.3 * strength);
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.8;
    const tw = 0.5 + 0.5 * Math.sin(t * (3 + 4 * PV[i]) + i);
    const size = Math.max(1, unit * (1 + 2 * PV[i]) * (0.6 + 0.6 * tw));
    const sg = ctx.createRadialGradient(x, y, 0, x, y, size * 4);
    sg.addColorStop(0, `rgba(255,255,255,${0.85 * strength * (0.4 + 0.6 * tw)})`);
    sg.addColorStop(0.3, hexA(accent, 0.6 * strength));
    sg.addColorStop(1, hexA(accent, 0));
    ctx.fillStyle = sg;
    ctx.fillRect(x - size * 4, y - size * 4, size * 8, size * 8);
  }
  if (signId === "malevolent_shrine") {
    const k = Math.floor(t * 10);
    ctx.strokeStyle = `rgba(255,200,200,${0.8 * strength})`;
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const a = (k * 1.7 + i * 2.1) % Math.PI, ln = span * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * ln, cy - Math.sin(a) * ln);
      ctx.lineTo(cx + Math.cos(a) * ln, cy + Math.sin(a) * ln);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}

const DOMAINS = {
  unlimited_void(ctx, w, h, t, progress, cam) {
    ctx.fillStyle = "#12062a";
    ctx.fillRect(0, 0, w, h);
    camera(ctx, cam, w, h, "grayscale(1) sepia(0.4) hue-rotate(220deg) brightness(0.8)", 0.22);
    const cx = w / 2, cy = h / 2, maxr = Math.hypot(cx, cy);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < N; i++) {
      const r = Math.pow((PV[i] * 0.6 + t * 0.35 * PV[i]) % 1, 1.6) * maxr;
      const c = Math.cos(PA[i]), s = Math.sin(PA[i]);
      ctx.strokeStyle = `rgba(${200 + 55 * PV[i] | 0},${180 + 70 * PV[i] | 0},255,0.9)`;
      ctx.beginPath();
      ctx.moveTo(cx + c * r, cy + s * r);
      ctx.lineTo(cx + c * r * 1.08, cy + s * r * 1.08);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(190,140,255,0.7)";
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc(cx, cy, ((t * 0.6 + k / 3) % 1) * maxr, 0, Math.PI * 2);
      ctx.stroke();
    }
    const core = 36 + 12 * Math.sin(t * 8);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, core * 5);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.2, "rgba(220,200,255,0.8)");
    g.addColorStop(1, "rgba(120,80,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - core * 5, cy - core * 5, core * 10, core * 10);
    ctx.restore();
    flash(ctx, w, h, "#fff", progress < 0.08 ? 1 - progress / 0.08 : 0);
  },

  malevolent_shrine(ctx, w, h, t, progress, cam) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    camera(ctx, cam, w, h, "brightness(0.35) sepia(1) hue-rotate(-50deg) saturate(3)", 1);
    ctx.fillStyle = "rgba(90,0,10,0.35)";
    ctx.fillRect(0, 0, w, h);
    const bucket = Math.floor(t * 14);
    ctx.save();
    ctx.lineCap = "round";
    for (let k = 0; k < 10; k++) {
      const [a, b, c, dd] = CUTS[(bucket * 10 + k) % CUTS.length];
      const x = a * w, y = b * h, ang = c * Math.PI, ln = (0.25 + 0.5 * dd) * w;
      const x1 = x - Math.cos(ang) * ln / 2, y1 = y - Math.sin(ang) * ln / 2;
      const x2 = x + Math.cos(ang) * ln / 2, y2 = y + Math.sin(ang) * ln / 2;
      ctx.shadowColor = "rgba(255,40,60,0.9)";
      ctx.shadowBlur = 18;
      ctx.strokeStyle = "rgba(255,60,60,0.85)";
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255,230,230,1)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.restore();
    vignette(ctx, w, h, 0.8);
    flash(ctx, w, h, "#ff2828", progress < 0.06 ? 1 - progress / 0.06 : 0);
  },

  chimera_shadow_garden(ctx, w, h, t, progress, cam) {
    camera(ctx, cam, w, h, "brightness(0.55)", 1);
    const level = h * (1.05 - Math.min(progress * 3, 1) * 0.98);
    const wave = (x) =>
      (Math.sin(x * 0.0438 + t * 1.7) + 1.8 * Math.sin(x * 0.0163 - t * 1.1) + 0.4 * Math.sin(x * 0.0875 + t * 2.9)) * h * 0.012;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, level + wave(x));
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = "#0e0e10";
    ctx.shadowColor = "rgba(60,150,200,0.9)";
    ctx.shadowBlur = 24;
    ctx.fill();
    ctx.restore();
    // pale eyes of the shadows, blinking in the dark
    ctx.fillStyle = "rgba(180,230,230,0.95)";
    for (let i = 0; i < 14; i++) {
      const ex = (PX[i] * 0.9 + 0.05) * w, ey = (0.45 + PY[i] * 0.5) * h;
      if (ey > level + wave(ex) + 20 && Math.sin(t * 2 + i * 1.3) > -0.2) {
        for (const dx of [0, 26]) {
          ctx.beginPath();
          ctx.ellipse(ex + dx, ey, 9, 3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  },

  coffin_iron_mountain(ctx, w, h, t, progress, cam) {
    ctx.save();
    ctx.translate(Math.sin(t * 9) * 3, Math.cos(t * 7) * 2);   // heat shimmer
    camera(ctx, cam, w, h, "brightness(0.5) contrast(1.2)", 1);
    ctx.restore();
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(40,10,0,0.75)");
    g.addColorStop(0.6, "rgba(200,60,10,0.55)");
    g.addColorStop(1, "rgba(255,110,20,0.85)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < N; i++) {
      const y = (((PY[i] - t * 0.25 * PV[i]) % 1) + 1) % 1;
      const x = PX[i] + Math.sin(t * 2 + PA[i]) * 0.01;
      const r = 1 + 3 * PV[i];
      const eg = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * 3);
      eg.addColorStop(0, "rgba(255,220,120,1)");
      eg.addColorStop(1, "rgba(255,120,20,0)");
      ctx.fillStyle = eg;
      ctx.fillRect(x * w - r * 3, y * h - r * 3, r * 6, r * 6);
    }
    ctx.restore();
    flash(ctx, w, h, "#ffa028", progress < 0.07 ? 1 - progress / 0.07 : 0);
  },

  self_embodiment(ctx, w, h, t, progress, cam) {
    camera(ctx, cam, w, h, "grayscale(1) brightness(0.6)", 1);
    ctx.fillStyle = "rgba(40,60,70,0.55)";
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.strokeStyle = "rgba(170,220,230,0.9)";
    ctx.shadowColor = "rgba(170,220,230,0.8)";
    ctx.shadowBlur = 10;
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      const cx = (((PX[i] + t * 0.02 * (PV[i] - 0.5)) % 1) + 1) % 1 * w;
      const cy = ((PY[i] + t * 0.03 * PV[i]) % 1) * h;
      const s = 40 + 60 * PV[i];
      ctx.beginPath();
      ctx.ellipse(cx, cy, s * 0.5, s * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      [-60, -30, -5, 20, 70].forEach((ang, k) => {
        const a = ((ang - 90) * Math.PI) / 180, ln = s * (k ? 0.85 : 0.6);
        const x0 = cx + Math.cos(a) * s * 0.45, y0 = cy + Math.sin(a) * s * 0.5;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(a) * ln, y0 + Math.sin(a) * ln); ctx.stroke();
      });
    }
    // stitched seams across the domain
    ctx.strokeStyle = "rgba(150,170,180,0.9)";
    for (let k = 0; k < 4; k++) {
      const y = h * (0.2 + 0.2 * k) + Math.sin(t + k) * 20;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + 30); ctx.stroke();
      ctx.lineWidth = 2;
      for (let x = 0; x < w; x += 34) {
        const yy = y + (30 * x) / w;
        ctx.beginPath(); ctx.moveTo(x, yy - 7); ctx.lineTo(x + 8, yy + 7); ctx.stroke();
      }
    }
    ctx.restore();
    flash(ctx, w, h, "#bedce6", progress < 0.07 ? 1 - progress / 0.07 : 0);
  },

  idle_death_gamble(ctx, w, h, t, progress, cam) {
    camera(ctx, cam, w, h, "brightness(0.35)", 1);
    ctx.fillStyle = "rgba(15,45,20,0.65)";
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 8; i++) {
      if (Math.sin(t * 9 + i * 1.9) > 0.2) {
        const x = ((i + 0.5) * w) / 8;
        const g = ctx.createLinearGradient(x - 40, 0, x + 40, 0);
        const c = i % 2 ? "255,230,60" : "140,255,120";
        g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(0.5, `rgba(${c},0.5)`); g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x - 40, 0, 80, h);
      }
    }
    ctx.restore();
    for (let i = 0; i < 90; i++) {   // balls falling
      const y = ((PY[i] + t * 0.55 * (0.5 + PV[i])) % 1) * h, x = PX[i] * w;
      ctx.fillStyle = "#cfd0d4";
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(x - 2, y - 2, 2, 0, Math.PI * 2); ctx.fill();
    }
    // three reels that spin, then land on 7 7 7
    const bw = w * 0.09, bh = h * 0.16, x0 = w / 2 - bw * 1.6, y = h * 0.7;
    ctx.font = `700 ${bh * 0.7}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 3; i++) {
      const x = x0 + i * bw * 1.1;
      ctx.fillStyle = "#141414";
      ctx.fillRect(x, y, bw, bh);
      ctx.strokeStyle = "#ffc83c";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, bw, bh);
      const digit = progress > 0.25 + 0.12 * i ? "7" : String(Math.floor(t * 20 + i * 3) % 10);
      ctx.fillStyle = "#ffdc3c";
      ctx.fillText(digit, x + bw / 2, y + bh / 2 + 2);
    }
  },
};

export function domain(ctx, signId, w, h, t, progress, cam) {
  DOMAINS[signId]?.(ctx, w, h, t, progress, cam);
}

// Used while a shikigami is summoned and its video hasn't loaded.
export function shadowFallback(ctx, w, h, t, progress, cam) {
  DOMAINS.chimera_shadow_garden(ctx, w, h, t, progress * 0.6, cam);
}
