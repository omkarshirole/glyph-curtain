# glyph-curtain

A travel hero where a roof hangs a curtain of script. Move the cursor through the strings and they part, sway back and play: low notes on the left, high notes on the right.

**[Live demo](https://omkarshirole.github.io/glyph-curtain/)**

[![The China roof with its curtain of characters pushed aside by the cursor](docs/preview.webp)](https://omkarshirole.github.io/glyph-curtain/)

## Five places, five sounds

Each country has its own roof, script and instrument. Change country with the small cards at either side or the arrow keys.

| Country | Roof | Sound |
| --- | --- | --- |
| Vietnam | Terracotta tiles with a sun on the ridge | Bamboo xylophone |
| China | Two green-tiled tiers with gold ridges | Zither |
| Japan | Slate-blue tiles and a wooden gable | Temple bell |
| Kazakhstan | Felt yurt with woven bands and tassels | Dombra lute |
| Russia | Carved timber house with a painted window | Balalaika |

The sounds are synthesised in the browser with the Web Audio API, so there are no audio files.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. Browsers block audio until the first click, tap or key press, so click once (or press **Enable sound**) and then sweep across the strings.

## Use it

Copy `components/ui/glyph-curtain-hero.tsx`, `components/ui/glyph-curtain-sound.ts` and `components/ui/roofs/` into a Next.js project, then:

```tsx
import GlyphCurtainHero from "@/components/ui/glyph-curtain-hero"

export default function Page() {
  return <GlyphCurtainHero />
}
```

Pass `destinations`, `brand`, `links`, `cta`, `onCta` and `onChange` to change its content. A destination's `voice` sets its instrument: pick one from `VOICES` or write your own.

## Work on it

| Command | What it does |
| --- | --- |
| `npm test` | Tests which strings sound, and their notes |
| `npm run lint` | Checks the code style |
| `npm run build` | Builds the static site into `out/` |
| `npm run roofs` | Redraws the roofs from `scripts/draw-roofs.mjs` |

Every push to `main` deploys to GitHub Pages.
