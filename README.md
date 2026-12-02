# Make-ready

![Make-ready: the first print, Two surfaces, lying on a lamp-lit press bed](media/hero.jpg)

An interactive edition of six letterpress prints pulled synchronously on scroll over a lamp-lit press bed in WebGL 2.

**[Open the edition](https://sear-x.github.io/make-ready/)**

Scroll and the press cycles: a blank sheet feeds onto the pile, each ink roller makes its pass, blind impressions stamp un-inked paper into relief, your pointer sweeps a raking lamp across metallic pigments and paper grain, and the top sheet can be dragged or thrown off the pile.

## The Edition

![The six finished prints](media/edition.jpg)

Read sequentially, the six prints set a single sentence describing both relief printing and any surface encounter that leaves a trace:

> *Two surfaces / meet / under pressure / and part. / One keeps / the mark.*

| # | Print | Technique |
|---|---|---|
| 1 | *Two surfaces* | Vermilion and black on bone. The words overprint into a darker third tone where they cross. |
| 2 | *meet* | Pink above, ochre below, meeting along a single seam. |
| 3 | *under pressure* | Black impression followed by a blind deboss—readable only as shadow in raking light. |
| 4 | *and part.* | *and* inked in register; the teal plate for *part.* loosens and rotates across the pull. |
| 5 | *One keeps* | Single cream ink pulled on ink blue stock. |
| 6 | *the mark.* | Metallic gold on black, struck beside a full stop scaled to match the edition. |

## Controls and Behaviour

![A full press cycle: feed, roller, blind impression](media/press.gif)

| Input | Action |
|---|---|
| Scroll / Touch swipe / Keyboard | Advance or reverse the press timeline synchronously (the press never runs ahead of your input) |
| Move pointer | Move the virtual lamp; raking angles reveal blind relief, paper tooth, and metallic ink specular response |
| Drag / Throw top sheet | Pulls from your exact grip point with center friction; releasing with velocity either settles back or leaves the pile (stepping the edition back by one print) |

## Architecture

Written in strict TypeScript and raw WebGL 2 shaders with zero runtime graphics or animation dependencies (~11 KB gzipped JavaScript; webfont assets are the main payload).

| File | Responsibility |
|---|---|
| `src/sheets.ts` | Typesets all six plates into Canvas 2D RGBA textures (`R` = ink 1, `G` = ink 2, `B` = blind impression) (274 lines) |
| `src/press.ts` | WebGL 2 renderer, scroll-driven pass timeline, mipmap normal derivation, analytic SDF shadows, and towed-sheet grip physics (578 lines) |
| `src/fallback.ts` | Static composited 6-print fallback view (95 lines) |
| `src/main.ts`, `src/style.css` | Font loading and viewport chrome (120 lines total) |

### Rendering Details

- **Channel-Packed Plates:** Transparent inks multiply against the stock and prior passes, opaque pigments cover cleanly, and metallic inks modulate specular highlight response by viewing/light angle.
- **Derived Relief Normals:** Mipmap chains of the deboss channel act as a smooth height field; screen-space gradients tilt surface normals over procedural paper tooth.
- **Analytic Sheet Shadows:** Signed-distance rectangles sized dynamically to blur radius and elevation offset avoid clipping artifacts.
- **Grip Physics:** Dragged sheets pivot naturally around the pointer grip point; release velocity sampled over the final ~80 ms resolves spring settle vs discard.

## Accessibility and Fallbacks

- Full edition copy and press progression are exposed as semantic DOM text for screen readers.
- `prefers-reduced-motion` skips arrival travel and presents each print whole.
- Browsers without WebGL 2—or `?static` appended to the URL—fall back to a six-print static composited view (`src/fallback.ts`).

## Local Development

```bash
npm install
npm run dev        # Development server at http://127.0.0.1:5173
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm run build      # Type-checks and outputs static bundle to dist/
npm run preview    # Serves dist/ at http://127.0.0.1:4173
```

Vite builds with relative asset paths so `dist/` deploys cleanly under any sub-path. Pushes to `main` deploy automatically to GitHub Pages via `.github/workflows/pages.yml`.

Requires a WebGL 2-capable browser. Primarily developed and tested in desktop Microsoft Edge (Chromium) with Chromium touch emulation; Firefox, Safari, and mobile hardware remain lightly tested.

## Typefaces and License

- Typefaces bundled via [Fontsource](https://fontsource.org) under the SIL Open Font License 1.1 (`public/licenses/`): [Bodoni Moda](https://github.com/indestructible-type/Bodoni), [Instrument Sans](https://github.com/Instrument/instrument-sans), Archivo, and [IBM Plex Mono](https://github.com/IBM/plex).
- Built with Vite and TypeScript.
- Source code is licensed under the [MIT License](LICENSE).
