import * as THREE from 'three';
import { mulberry32 } from './terrain.js';

const S = 512;
const cache = new Map();
const TAU = Math.PI * 2;

const BODY = { circuit: '#161c12', lava: '#2a1712', aurora: '#151c3d', carbon: '#9aa3ad', eagle: '#c8901c' };
export const bodyColor = (item) => BODY[item.pattern] ?? item.color;

function canvas() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  return cv;
}

function texture(cv, repeat = false) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  return t;
}

function fill(c, color) {
  c.fillStyle = color;
  c.fillRect(0, 0, S, S);
}

function shade(c, top = 0.14, bottom = 0.22) {
  const g = c.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, `rgba(255,255,255,${top})`);
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, `rgba(0,0,0,${bottom})`);
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
}

function vgrad(c, stops) {
  const g = c.createLinearGradient(0, 0, 0, S);
  stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col));
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
}

function blob(c, x, y, r, rnd) {
  c.beginPath();
  const n = 9;
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * TAU;
    const rr = r * (0.7 + rnd() * 0.5);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.75;
    if (k === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
}

function walk(c, x, y, steps, len, rnd, turn = 0.9) {
  let a = rnd() * TAU;
  c.beginPath();
  c.moveTo(x, y);
  for (let k = 0; k < steps; k++) {
    a += (rnd() - 0.5) * turn;
    x += Math.cos(a) * len;
    y += Math.sin(a) * len;
    c.lineTo(x, y);
  }
  c.stroke();
}

function dots(c, n, rnd, colors, rMin, rMax) {
  for (let k = 0; k < n; k++) {
    c.fillStyle = colors[k % colors.length];
    c.beginPath();
    c.arc(rnd() * S, rnd() * S, rMin + rnd() * (rMax - rMin), 0, TAU);
    c.fill();
  }
}

const PATTERNS = {
  chevron(c, e, it) {
    fill(c, it.color);
    shade(c);
    c.fillStyle = it.accent;
    for (let k = 0; k < 3; k++) {
      const y = S * (0.5 + k * 0.15);
      c.beginPath();
      c.moveTo(0, y + S * 0.14);
      c.lineTo(S / 2, y);
      c.lineTo(S, y + S * 0.14);
      c.lineTo(S, y + S * 0.19);
      c.lineTo(S / 2, y + S * 0.05);
      c.lineTo(0, y + S * 0.19);
      c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fillRect(0, S * 0.3, S, 5);
  },
  ice(c, e, it, rnd) {
    vgrad(c, ['#bfe6fb', it.color, '#3d8fc4']);
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 2;
    for (let k = 0; k < 26; k++) walk(c, rnd() * S, rnd() * S, 8, 14 + rnd() * 10, rnd, 1.4);
    c.strokeStyle = it.accent;
    c.globalAlpha = 0.35;
    c.lineWidth = 3;
    for (let k = 0; k < 8; k++) walk(c, rnd() * S, rnd() * S, 6, 20, rnd, 1.2);
    c.globalAlpha = 1;
    shade(c, 0.2, 0.15);
  },
  camo(c, e, it, rnd) {
    fill(c, it.color);
    const tones = [it.accent, '#5f7f3a', '#2c5a35', '#8a9a5b'];
    for (let k = 0; k < 70; k++) {
      c.fillStyle = tones[k % tones.length];
      blob(c, rnd() * S, rnd() * S, 18 + rnd() * 34, rnd);
    }
    shade(c, 0.08, 0.2);
  },
  stars(c, e, it, rnd) {
    vgrad(c, ['#3a4380', it.color, '#121638']);
    const r2 = mulberry32(77);
    dots(c, 160, r2, ['#ffffff', it.accent, '#cfd6ff'], 0.8, 2.2);
    fill(e, '#000000');
    const r3 = mulberry32(77);
    dots(e, 160, r3, ['#ffffff', it.accent, '#cfd6ff'], 1.2, 2.8);
    e.strokeStyle = it.accent;
    e.lineWidth = 3;
    e.beginPath();
    e.moveTo(0, S * 0.75);
    e.bezierCurveTo(S * 0.3, S * 0.55, S * 0.7, S * 0.95, S, S * 0.7);
    e.stroke();
    e.fillStyle = '#fff6d0';
    e.beginPath();
    e.arc(S * 0.72, S * 0.58, 22, 0, TAU);
    e.fill();
    e.fillStyle = '#000000';
    e.beginPath();
    e.arc(S * 0.735, S * 0.57, 20, 0, TAU);
    e.fill();
  },
  feathers(c, e, it) {
    vgrad(c, ['#ffb3d1', it.color, '#d43f80']);
    c.lineWidth = 3;
    for (let row = 0; row < 16; row++) {
      const y = row * 34;
      for (let col = -1; col < 18; col++) {
        const x = col * 32 + (row % 2) * 16;
        c.fillStyle = row % 3 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)';
        c.strokeStyle = 'rgba(90,20,60,0.35)';
        c.beginPath();
        c.ellipse(x, y, 16, 26, 0, 0, Math.PI);
        c.fill();
        c.stroke();
      }
    }
    shade(c, 0.12, 0.18);
  },
  swiss(c, e, it) {
    fill(c, it.color);
    shade(c, 0.12, 0.25);
    c.fillStyle = '#ffffff';
    for (const u of [0.24, 0.76]) {
      const x = S * u, y = S * 0.58, a = 34, b = 11;
      c.fillRect(x - b, y - a, b * 2, a * 2);
      c.fillRect(x - a, y - b, a * 2, b * 2);
    }
    c.fillRect(0, S * 0.84, S, 14);
    c.fillRect(0, S * 0.88, S, 5);
  },
  tiger(c, e, it, rnd) {
    vgrad(c, ['#ffc04d', it.color, '#e06a00']);
    c.fillStyle = it.accent;
    for (let k = 0; k < 30; k++) {
      const left = k % 2 === 0;
      const y = rnd() * S;
      const len = S * (0.15 + rnd() * 0.22);
      const w = 8 + rnd() * 10;
      const x0 = left ? 0 : S, dir = left ? 1 : -1;
      c.beginPath();
      c.moveTo(x0, y - w);
      c.quadraticCurveTo(x0 + dir * len * 0.5, y - w * 1.6 + rnd() * 20, x0 + dir * len, y + (rnd() - 0.5) * 30);
      c.quadraticCurveTo(x0 + dir * len * 0.5, y + w * 0.4, x0, y + w);
      c.fill();
    }
    shade(c, 0.1, 0.2);
  },
  carbon(c, e, it) {
    vgrad(c, ['#f4f7fa', it.color, '#7d8792']);
    const cell = 12;
    for (let y = S * 0.2; y < S * 0.95; y += cell) {
      for (let x = S * 0.36; x < S * 0.64; x += cell) {
        const odd = ((x / cell) | 0) + ((y / cell) | 0);
        c.fillStyle = odd % 2 ? '#2b3138' : '#3c444d';
        c.fillRect(x, y, cell, cell);
      }
    }
    shade(c, 0.25, 0.15);
    fill(e, '#000000');
    e.strokeStyle = '#3ad7ff';
    e.lineWidth = 4;
    for (const u of [0.34, 0.66]) {
      e.beginPath();
      e.moveTo(S * u, S * 0.18);
      e.lineTo(S * u, S * 0.96);
      e.stroke();
    }
    e.lineWidth = 3;
    for (const [x0, x1] of [[0.34, 0.02], [0.66, 0.98]]) {
      e.beginPath();
      e.moveTo(S * x0, S * 0.36);
      e.lineTo(S * x1, S * 0.42);
      e.stroke();
    }
  },
  circuit(c, e, it, rnd) {
    fill(c, '#0c120a');
    fill(e, '#000000');
    const grid = 32;
    for (let k = 0; k < 46; k++) {
      let x = Math.floor(rnd() * (S / grid)) * grid, y = Math.floor(rnd() * (S / grid)) * grid;
      const pts = [[x, y]];
      for (let s = 0; s < 4; s++) {
        if (rnd() < 0.5) x += (rnd() < 0.5 ? -1 : 1) * grid * (1 + Math.floor(rnd() * 3));
        else y += (rnd() < 0.5 ? -1 : 1) * grid * (1 + Math.floor(rnd() * 3));
        pts.push([x, y]);
      }
      for (const [ctx, col, w] of [[c, '#2f5f12', 3], [e, it.color, 2.5]]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.stroke();
        ctx.fillStyle = col;
        for (const [px, py] of [pts[0], pts[pts.length - 1]]) {
          ctx.beginPath();
          ctx.arc(px, py, w * 1.8, 0, TAU);
          ctx.fill();
        }
      }
    }
  },
  lava(c, e, it, rnd) {
    fill(c, '#1f120e');
    for (let k = 0; k < 40; k++) {
      c.fillStyle = k % 2 ? '#2e1a14' : '#140b09';
      blob(c, rnd() * S, rnd() * S, 20 + rnd() * 40, rnd);
    }
    fill(e, '#000000');
    for (const [ctx, cols] of [[c, ['#7a1d05', '#a83208']], [e, ['#ff7a1a', '#ffd04d']]]) {
      const r2 = mulberry32(911);
      ctx.lineCap = 'round';
      for (let k = 0; k < 34; k++) {
        ctx.strokeStyle = cols[k % 2];
        ctx.lineWidth = 2 + r2() * 4;
        walk(ctx, r2() * S, r2() * S, 7, 16 + r2() * 12, r2, 1.6);
      }
    }
  },
  eagle(c, e, it) {
    vgrad(c, ['#fff0b0', it.color, '#b8800f']);
    fill(e, '#000000');
    for (let row = 0; row < 9; row++) {
      const y = S * (0.28 + row * 0.08);
      for (let col = -1; col < 14; col++) {
        const x = col * 40 + (row % 2) * 20;
        const dir = x < S / 2 ? -0.35 : 0.35;
        c.save();
        c.translate(x, y);
        c.rotate(dir);
        const g = c.createLinearGradient(0, -30, 0, 30);
        g.addColorStop(0, 'rgba(255,240,180,0.55)');
        g.addColorStop(1, 'rgba(140,90,10,0.55)');
        c.fillStyle = g;
        c.strokeStyle = '#7a4c08';
        c.lineWidth = 2.5;
        c.beginPath();
        c.ellipse(0, 0, 15, 34, 0, 0, TAU);
        c.fill();
        c.stroke();
        c.beginPath();
        c.moveTo(0, -30);
        c.lineTo(0, 30);
        c.stroke();
        c.restore();
        e.save();
        e.translate(x, y);
        e.rotate(dir);
        e.strokeStyle = 'rgba(255,200,80,0.5)';
        e.lineWidth = 2;
        e.beginPath();
        e.ellipse(0, -4, 12, 28, 0, Math.PI * 1.1, Math.PI * 1.9);
        e.stroke();
        e.restore();
      }
    }
  },
  aurora(c, e, it, rnd) {
    vgrad(c, ['#1c2a66', it.accent, '#05070f']);
    dots(c, 120, rnd, ['#ffffff', '#b8c6ff'], 0.6, 1.6);
    fill(e, '#000000');
    for (let x = 0; x < S; x += 2) {
      const u = x / S;
      const y0 = S * (0.32 + 0.08 * Math.sin(TAU * u + 1) + 0.05 * Math.sin(TAU * 3 * u));
      const h = S * (0.22 + 0.1 * Math.sin(TAU * 2 * u + 2));
      const alpha = 0.55 + 0.45 * Math.sin(TAU * 4 * u + 0.5);
      const g = e.createLinearGradient(0, y0, 0, y0 + h);
      g.addColorStop(0, 'rgba(120,80,255,0)');
      g.addColorStop(0.3, `rgba(110,90,255,${0.5 * alpha})`);
      g.addColorStop(0.65, `rgba(61,255,176,${alpha})`);
      g.addColorStop(1, 'rgba(40,220,255,0)');
      e.fillStyle = g;
      e.fillRect(x, y0, 2, h);
    }
  },
};

function tracePath(ctx, outline) {
  ctx.beginPath();
  outline.forEach(([u, v], i) => (i ? ctx.lineTo(u * S, (1 - v) * S) : ctx.moveTo(u * S, (1 - v) * S)));
  ctx.closePath();
}

export function suitTextures(item, outline, key, trim = true) {
  const id = `${item.id}|${key}|${trim ? 1 : 0}`;
  if (cache.has(id)) return cache.get(id);
  const base = canvas();
  const c = base.getContext('2d');
  const glow = canvas();
  const e = glow.getContext('2d');
  const rnd = mulberry32(item.id.length * 997 + item.color.charCodeAt(1));
  (PATTERNS[item.pattern] ?? PATTERNS.chevron)(c, e, item, rnd);
  const hasGlow = !!item.glow || ['stars', 'carbon', 'circuit', 'lava', 'eagle', 'aurora'].includes(item.pattern);
  if (trim) {
    tracePath(c, outline);
    c.lineJoin = 'round';
    c.strokeStyle = item.pattern === 'aurora' || item.pattern === 'carbon' ? '#e6ecf5' : item.accent;
    c.lineWidth = 16;
    c.stroke();
  }
  if (trim && hasGlow && item.pattern !== 'aurora') {
    tracePath(e, outline);
    e.lineJoin = 'round';
    e.strokeStyle = item.glow ? item.color : item.accent;
    e.lineWidth = 7;
    e.stroke();
  }
  const out = { map: texture(base), emissiveMap: hasGlow ? texture(glow, item.pattern === 'aurora') : null };
  cache.set(id, out);
  return out;
}
