// Static fallback: the edition as six composited prints, for when WebGL2 is unavailable.
import { EDITION, renderPlate } from './sheets';

function composite(cv: HTMLCanvasElement, i: number, cssW: number, cssH: number, scale: number): void {
  const c = cv.getContext('2d', { willReadFrequently: true });
  if (!c) return;
  c.fillStyle = '#000';
  c.fillRect(0, 0, cv.width, cv.height);
  c.setTransform(scale, 0, 0, scale, 0, 0);
  renderPlate(c, i, cssW, cssH);
  c.setTransform(1, 0, 0, 1, 0, 0);

  const W = cv.width;
  const H = cv.height;
  const img = c.getImageData(0, 0, W, H);
  const src = img.data;
  const out = c.createImageData(W, H);
  const dst = out.data;
  const spec = EDITION[i];
  const blueAt = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : src[(y * W + x) * 4 + 2] / 255);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const cov = [src[o] / 255, src[o + 1] / 255];
      const col = [spec.stock[0], spec.stock[1], spec.stock[2]];
      for (let k = 0; k < 2; k++) {
        const a = cov[k];
        if (a <= 0) continue;
        const ink = spec.inks[k];
        for (let j = 0; j < 3; j++) {
          col[j] = ink.mode === 0 ? col[j] * (1 - a + a * ink.color[j]) : col[j] + (ink.color[j] - col[j]) * a;
        }
      }
      // blind impression: a faint tint plus a 1-px highlight/shadow at the edge of the forme
      const b = blueAt(x, y);
      if (b > 0 || blueAt(x - 1, y - 1) > 0 || blueAt(x + 1, y + 1) > 0) {
        const relief = (blueAt(x - 1, y - 1) - blueAt(x + 1, y + 1)) * 0.1;
        const f = 1 - b * 0.06 + relief;
        for (let j = 0; j < 3; j++) col[j] *= f;
      }
      dst[o] = Math.round(Math.min(1, Math.max(0, col[0])) * 255);
      dst[o + 1] = Math.round(Math.min(1, Math.max(0, col[1])) * 255);
      dst[o + 2] = Math.round(Math.min(1, Math.max(0, col[2])) * 255);
      dst[o + 3] = 255;
    }
  }
  c.putImageData(out, 0, 0);
}

export function showFallback(): void {
  for (const id of ['press', 'run']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }

  const section = document.createElement('section');
  section.className = 'fallback';
  section.setAttribute('aria-label', 'Make-ready');

  const header = document.createElement('header');
  const title = document.createElement('p');
  title.className = 'fallback-title';
  title.textContent = 'Make-ready';
  const sub = document.createElement('p');
  sub.className = 'fallback-sub';
  sub.textContent = 'An edition of six prints';
  header.append(title, sub);
  section.append(header);

  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  const cssW = Math.max(1, Math.floor(Math.min(1100, vw - 32)));
  const landscape = vw / vh >= 0.85;
  const cssH = Math.round(landscape ? (cssW * 10) / 16 : (cssW * 16) / 9);
  const scale = Math.min(2, window.devicePixelRatio || 1);

  EDITION.forEach((spec, i) => {
    const fig = document.createElement('figure');
    const cv = document.createElement('canvas');
    cv.width = Math.round(cssW * scale);
    cv.height = Math.round(cssH * scale);
    cv.style.width = `${cssW}px`;
    cv.style.height = `${cssH}px`;
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', `Nº ${i + 1}: ${spec.phrase}. ${spec.colophon.toLowerCase()}`);
    composite(cv, i, cssW, cssH, scale);
    const cap = document.createElement('figcaption');
    cap.textContent = `Nº ${i + 1}`;
    fig.append(cv, cap);
    section.append(fig);
  });

  document.body.append(section);
}
