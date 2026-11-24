# Make-ready

![Make-ready: the first print, "Two surfaces", lying on a lamp-lit press bed](media/hero.jpg)

**An edition of six letterpress prints, pulled one over another on a press bed in your browser.**

Scroll and the press runs. A blank sheet is fed onto the pile, then each ink is laid down by its own roller. Where a print has no ink at all, the paper is pressed and keeps only a dent. Your pointer is the lamp. The top print is yours to pick up, or to throw away.

**[Open the edition →](https://ashmit0014.github.io/make-ready/)**

## The edition

![The six finished prints](media/edition.jpg)

Read in order, the six prints set one sentence:

> *Two surfaces / meet / under pressure / and part. / One keeps / the mark.*

The sentence describes printing (a plate and a sheet, pressed together and separated) and anything else that leaves a trace. Each print is made by the technique its words describe:

| | Print | How it is printed |
|---|---|---|
| 1 | *Two surfaces* | Vermilion and black on bone. The two words overprint where they touch. |
| 2 | *meet* | Two plates meet on a single seam: pink above, ochre below. |
| 3 | *under pressure* | Black, then a blind impression: the paper gives under the load, springs back, and keeps the dent. |
| 4 | *and part.* | *and* prints in register. For *part.* the teal plate has come loose and turned, so the inks open apart along the word. |
| 5 | *One keeps* | One ink, cream on ink blue. |
| 6 | *the mark.* | Gold on black. The full stop is struck at the size of everything before it. |

## Using it

- **Scroll** (or swipe, or use the keyboard) to run the press. Scroll back and it runs in reverse. The press only moves when you do.
- **Move the pointer.** It is a lamp. Raking light shows the relief of the impression, wakes the metallic inks, and is the only way to read the blind print.
- **Drag the top print.** It swings around the point you hold, like paper on a desk. Let go and it settles back. Throw it, or drag it far enough, and it leaves the pile. Removing a print steps you back one place in the edition, and scrolling forward prints it again.

![A full press cycle: feed, roller, blind impression](media/press.gif)

## How it works

Everything is drawn in one WebGL2 canvas with a handful of small shaders. There are no 3D models, no libraries and no textures except the type.

- **Plates are typeset, not painted.** Each print is set in Canvas 2D into a single plate texture. Red holds ink 1, green holds ink 2, and blue holds the blind impression. The shader decides how each plate meets the paper:
  - transparent inks multiply, so overprints make a third colour;
  - opaque inks cover;
  - metallic inks stay dull until the light finds them.
- **Relief comes from the type itself.** The plate's mipmaps give a blurred height field. Its gradient tilts the paper's normal wherever the forme bit, and the lamp (your pointer) lights it with raking light over a procedural paper tooth.
- **Every press action is a real event in the scroll timeline.** A print declares exactly the passes it needs: one roller per ink, or a press for blind work. The timeline is built from that list, so no pass is decorative.
- **The pile is the position.** The scroll offset is the number of prints on the bed. Throwing the top print subtracts one, and the press is ready to pull it again.
- **The sheets are towed.** While you hold a print it follows the pointer 1:1. Rotation comes from treating your grip as a tow point with friction at the sheet's centre. On release, a spring seeded with your real release velocity (measured over the last ~80 ms) decides between settling back and leaving the pile.
- **Shadows are analytic.** They are signed-distance rectangles whose quads are sized from the blur and offset they draw, so they never clip.

The JavaScript is about 11 KB gzipped. The type is the heaviest download.

## Accessibility and fallbacks

- The whole edition is described in real text for screen readers.
- Under `prefers-reduced-motion`, the arrival animation is skipped and each print appears whole instead of being pressed.
- Without WebGL2, or if the press fails to start, the page shows the edition as six static composited prints. Add `?static` to the URL to see that version.

## Run it locally

```sh
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # type-checks, then writes a static site to dist/
npm run preview  # serves dist/ at http://127.0.0.1:4173
```

The build uses relative paths, so `dist/` works from any static host or sub-path. Pushing to `main` deploys to GitHub Pages through `.github/workflows/pages.yml`.

## Browser support

It needs a browser with WebGL2: current Chrome, Edge, Firefox and Safari. Development and testing happened in Microsoft Edge (Chromium) on desktop, with touch exercised through Chromium's touch emulation. Firefox, Safari and physical iOS and Android devices have not been tested yet.

## Credits

- Typefaces, each under the [SIL Open Font License 1.1](https://openfontlicense.org) (license files in [`public/licenses/`](public/licenses/)), installed through [Fontsource](https://fontsource.org):
  - [Bodoni Moda](https://github.com/indestructible-type/Bodoni) by Owen Earl (indestructible type\*);
  - [Instrument Sans](https://github.com/Instrument/instrument-sans) by Instrument;
  - [IBM Plex Mono](https://github.com/IBM/plex) by IBM.
- Built with [Vite](https://vitejs.dev) and TypeScript.

## License

The code is released under the [MIT License](LICENSE). The typefaces keep their own [SIL Open Font License 1.1](public/licenses/). Their notices ship with the repository and the deployed site.
