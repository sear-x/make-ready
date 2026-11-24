// The edition: six prints that set one sentence, each fragment printed by the
// technique it describes. Plates: R = ink 1, G = ink 2, B = blind (pressed, no ink).

export interface InkSpec {
  color: [number, number, number];
  mode: 0 | 1 | 2; // 0 transparent (multiply), 1 opaque, 2 metallic
}
// What the press does to a fresh sheet, in order. Each pass is one visible action.
export type Pass = { kind: 'roll'; ch: 0 | 1 } | { kind: 'press' };
export interface Spec {
  phrase: string;
  stock: [number, number, number];
  inks: [InkSpec, InkSpec];
  passes: Pass[];
  colophon: string;
  draw: (d: Draw) => void;
}

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const NONE: InkSpec = { color: [0, 0, 0], mode: 0 };

const SERIF = '"Bodoni Moda Variable", "Bodoni Moda", Didot, serif';
const SANS = '"Instrument Sans Variable", "Instrument Sans", system-ui, sans-serif';
const MONO = '"IBM Plex Mono", ui-monospace, monospace';
const CH = ['#ff0000', '#00ff00', '#0000ff'];
export type Plate = 0 | 1 | 2;
type Fit = { size: number; left: number; asc: number; desc: number; width: number; weight: number; italic: boolean; text: string };

export class Draw {
  constructor(
    public c: CanvasRenderingContext2D,
    public w: number,
    public h: number,
    public index: number,
    public total: number,
  ) {}
  get portrait() {
    return this.w / this.h < 0.85;
  }
  get m() {
    return Math.round(Math.max(18, Math.min(this.w, this.h) * 0.05));
  }
  ink(p: Plate) {
    this.c.fillStyle = CH[p];
    this.c.strokeStyle = CH[p];
  }
  serif(px: number, weight = 400, italic = false) {
    this.c.font = `${italic ? 'italic ' : ''}${weight} ${px}px ${SERIF}`;
  }
  fit(text: string, width: number, weight = 400, italic = false): Fit {
    this.serif(100, weight, italic);
    const mm = this.c.measureText(text);
    const k = width / (mm.actualBoundingBoxLeft + mm.actualBoundingBoxRight);
    return { size: 100 * k, left: mm.actualBoundingBoxLeft * k, asc: mm.actualBoundingBoxAscent * k, desc: mm.actualBoundingBoxDescent * k, width, weight, italic, text };
  }
  blind: { x0: number; y0: number; x1: number; y1: number } | null = null;
  put(f: Fit, x: number, top: number, p: Plate) {
    if (p === 2) {
      const b = { x0: x, y0: top, x1: x + f.width, y1: top + f.asc + f.desc };
      this.blind = this.blind ? { x0: Math.min(this.blind.x0, b.x0), y0: Math.min(this.blind.y0, b.y0), x1: Math.max(this.blind.x1, b.x1), y1: Math.max(this.blind.y1, b.y1) } : b;
    }
    this.serif(f.size, f.weight, f.italic);
    this.ink(p);
    this.c.textBaseline = 'alphabetic';
    this.c.textAlign = 'left';
    this.c.fillText(f.text, x + f.left, top + f.asc);
  }
  sans(text: string, x: number, y: number, px: number, p: Plate, weight = 500, align: CanvasTextAlign = 'left') {
    this.c.font = `${weight} ${px}px ${SANS}`;
    this.ink(p);
    this.c.textBaseline = 'top';
    this.c.textAlign = align;
    this.c.fillText(text, x, y);
    this.c.textAlign = 'left';
  }
  mono(text: string, x: number, y: number, px: number, p: Plate, align: CanvasTextAlign = 'left') {
    this.c.font = `500 ${px}px ${MONO}`;
    this.ink(p);
    this.c.textBaseline = 'top';
    this.c.textAlign = align;
    this.c.fillText(text, x, y);
    this.c.textAlign = 'left';
  }
  // number + colophon along the foot, the print's number at the head
  furniture(p: Plate, colophon: string) {
    const { w, h, m } = this;
    const fs = this.portrait ? 10 : 12;
    this.mono(`${String(this.index + 1).padStart(2, '0')} / ${String(this.total).padStart(2, '0')}`, m, h - m * 0.62, fs, p);
    this.mono(colophon, w - m, h - m * 0.62, fs, p, 'right');
    this.sans(`Nº ${this.index + 1}`, w - m, m, this.portrait ? 13 : 16, p, 600, 'right');
  }
}

export const EDITION: Spec[] = [
  {
    phrase: 'Two surfaces',
    stock: hex('#ebe4d6'),
    inks: [{ color: hex('#d8361f'), mode: 0 }, { color: hex('#171513'), mode: 0 }],
    passes: [{ kind: 'roll', ch: 0 }, { kind: 'roll', ch: 1 }],
    colophon: 'VERMILION AND BLACK ON BONE',
    draw(d) {
      const { w, h, m, portrait } = d;
      const W = w - 2 * m;
      const two = d.fit('Two', portrait ? W * 0.82 : W * 0.5, 900);
      const sur = d.fit('surfaces', portrait ? W : W * 0.72, 400, true);
      const k = portrait ? 0.8 : 0.62;
      const block = two.asc * k + sur.asc + sur.desc;
      const ty = (h - block) * 0.5;
      d.put(two, m, ty, 1);
      // the second surface lands across the first: where they touch, a third colour
      const sy = ty + two.asc * k;
      d.put(sur, portrait ? m : m + W * 0.24, sy, 0);
      d.sans('Make-ready', m, m, portrait ? 13 : 15, 1, 600);
      d.sans('An edition of six prints', m, m + (portrait ? 17 : 20), portrait ? 13 : 15, 1, 450);
      d.furniture(1, portrait ? 'VERMILION, BLACK / BONE' : 'VERMILION AND BLACK ON BONE');
    },
  },
  {
    phrase: 'meet',
    stock: hex('#5b1a17'),
    inks: [{ color: hex('#f2cfc6'), mode: 1 }, { color: hex('#e2a547'), mode: 1 }],
    passes: [{ kind: 'roll', ch: 0 }, { kind: 'roll', ch: 1 }],
    colophon: 'PINK AND OCHRE ON OXBLOOD',
    draw(d) {
      const { w, h, m, portrait } = d;
      const f = d.fit('meet', portrait ? (w - 2 * m) * 0.76 : w * 0.78, 900);
      const top = (h - f.asc) * (portrait ? 0.46 : 0.48);
      const seam = top + f.asc * 0.5;
      const x = (w - f.width) / 2;
      // upper halves in one ink, lower halves in the other: two plates meeting on one line
      d.c.save();
      d.c.beginPath();
      d.c.rect(0, 0, w, seam + 0.5);
      d.c.clip();
      d.put(f, x, top, 0);
      d.c.restore();
      d.c.save();
      d.c.beginPath();
      d.c.rect(0, seam - 0.5, w, h);
      d.c.clip();
      d.put(f, x, top, 1);
      d.c.restore();
      // register crosses at both ends of the seam, half in each ink
      const r = Math.max(6, Math.min(m * 0.32, f.asc * 0.07));
      for (const cx of [m * 0.9, w - m * 0.9]) {
        for (const p of [0, 1] as Plate[]) {
          d.ink(p);
          d.c.lineWidth = 1.5;
          d.c.beginPath();
          d.c.arc(cx, seam, r, p ? 0 : Math.PI, p ? Math.PI : Math.PI * 2);
          d.c.moveTo(cx - r * 1.7, seam);
          d.c.lineTo(cx + r * 1.7, seam);
          d.c.moveTo(cx, seam + (p ? 0 : -r * 1.7));
          d.c.lineTo(cx, seam + (p ? r * 1.7 : 0));
          d.c.stroke();
        }
      }
      d.furniture(0, portrait ? 'PINK, OCHRE / OXBLOOD' : 'PINK AND OCHRE ON OXBLOOD');
    },
  },
  {
    phrase: 'under pressure',
    stock: hex('#f2f0ea'),
    inks: [{ color: hex('#171513'), mode: 0 }, NONE],
    passes: [{ kind: 'roll', ch: 0 }, { kind: 'press' }],
    colophon: 'BLACK AND BLIND ON WHITE',
    draw(d) {
      const { w, h, m, portrait } = d;
      const pr = d.fit('pressure', w - 2 * m, 900);
      const py = portrait ? h * 0.48 : (h - pr.asc) * 0.6;
      d.put(pr, m, py, 2);
      const un = d.fit('under', portrait ? w * 0.38 : w * 0.17, 400, true);
      d.put(un, m, py - un.asc - un.desc - pr.asc * 0.16, 0);
      d.furniture(0, portrait ? 'BLACK, BLIND / WHITE' : 'BLACK AND BLIND ON WHITE');
    },
  },
  {
    phrase: 'and part.',
    stock: hex('#d3d2cb'),
    inks: [{ color: hex('#ff5b24'), mode: 0 }, { color: hex('#11615c'), mode: 0 }],
    passes: [{ kind: 'roll', ch: 0 }, { kind: 'roll', ch: 1 }],
    colophon: 'ORANGE AND TEAL ON FOG',
    draw(d) {
      const { w, h, m, portrait } = d;
      // 'and' prints in register: both inks on one word. For 'part.' the teal plate has come loose and
      // turned on its first letter, so the two inks open apart along the word. Every word stays whole.
      const W = w - 2 * m;
      const phrase = d.fit('and part.', portrait ? W * 1.6 : W * 0.8, 400, true);
      const size = phrase.size;
      d.serif(size, 400, true);
      const gap = d.c.measureText('and ').width;
      const asc = phrase.asc;
      const turn = portrait ? 0.09 : 0.075;
      const word = (text: string, x: number, base: number, p: Plate, rot = 0) => {
        d.serif(size, 400, true);
        d.ink(p);
        d.c.textBaseline = 'alphabetic';
        d.c.save();
        d.c.translate(x, base);
        d.c.rotate(rot);
        d.c.fillText(text, 0, 0);
        d.c.restore();
      };
      let ax: number, abase: number, px: number, pbase: number;
      if (portrait) {
        // two lines: 'and' over 'part.', indented so the pair reads as one phrase
        ax = m; abase = h * 0.4;
        px = m + asc * 0.45; pbase = abase + asc * 1.15;
      } else {
        ax = m + phrase.left; abase = (h + asc) * 0.5;
        px = ax + gap; pbase = abase;
      }
      word('and', ax, abase, 0);
      word('and', ax, abase, 1);
      word('part.', px, pbase, 0);
      word('part.', px + asc * 0.02, pbase + asc * 0.03, 1, turn);
      d.furniture(1, portrait ? 'ORANGE, TEAL / FOG' : 'ORANGE AND TEAL ON FOG');
    },
  },
  {
    phrase: 'One keeps',
    stock: hex('#1b2350'),
    inks: [{ color: hex('#eee5d0'), mode: 1 }, NONE],
    passes: [{ kind: 'roll', ch: 0 }],
    colophon: 'CREAM ON INK BLUE',
    draw(d) {
      const { w, h, m, portrait } = d;
      const one = d.fit('One', portrait ? (w - 2 * m) * 0.8 : w * 0.46, 400, true);
      const keeps = d.fit('keeps', portrait ? (w - 2 * m) * 0.62 : w * 0.27, 900);
      const top = portrait ? h * 0.3 : (h - one.asc) * 0.46;
      d.put(one, m, top, 0);
      const base = top + one.asc;
      // one phrase: the second word sits on the first word's line, a word space away
      if (portrait) d.put(keeps, w - m - keeps.width, base + one.desc + m * 0.5, 0);
      else d.put(keeps, m + one.width + one.size * 0.16, base - keeps.asc, 0);
      d.furniture(0, portrait ? 'CREAM / INK BLUE' : 'CREAM ON INK BLUE');
    },
  },
  {
    phrase: 'the mark.',
    stock: hex('#151412'),
    inks: [{ color: hex('#caa75f'), mode: 2 }, NONE],
    passes: [{ kind: 'roll', ch: 0 }],
    colophon: 'GOLD ON BLACK',
    draw(d) {
      const { w, h, m, portrait } = d;
      // the sentence ends; its full stop is struck at the size of everything before it
      const W = w - 2 * m;
      const words = portrait ? [d.fit('the', W * 0.4, 400, true), d.fit('mark', W * 0.6, 400, true)] : [d.fit('the mark', W * 0.5, 400, true)];
      const last = words[words.length - 1];
      const lead = words[0].asc * 1.15;
      const room = w - m - (m + last.width) - last.asc * 0.18;
      const R = Math.min(portrait ? room / 2 : h * 0.2, room / 2);
      const blockH = (words.length - 1) * lead + last.asc;
      let top = (h - blockH) * (portrait ? 0.5 : 0.56);
      for (const f of words) { d.put(f, m, top, 0); top += lead; }
      const base = top - lead + last.asc;
      d.ink(0);
      d.c.beginPath();
      d.c.arc(m + last.width + last.asc * 0.18 + R, base - R, R, 0, Math.PI * 2);
      d.c.fill();
      d.furniture(0, 'GOLD ON BLACK');
    },
  },
];

export function renderPlate(c: CanvasRenderingContext2D, i: number, w: number, h: number) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  const d = new Draw(c, w, h, i, EDITION.length);
  EDITION[i].draw(d);
  c.restore();
  return d.blind; // where the forme for a blind impression sits, in sheet px
}
