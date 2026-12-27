# Glyph Curtain Hero

A travel hero where a roof hangs a curtain of script. Move the cursor through the strings and they part, sway back and chime: low notes on the left, high notes on the right.

**[Live demo](https://omkarshirole.github.io/glyph-curtain/)**

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. Browsers block audio until the first click, tap or key press, so click once (or press **Enable sound**) and then sweep across the strings.

## Use it

```tsx
import GlyphCurtainHero from "@/components/ui/glyph-curtain-hero"

export default function Page() {
  return <GlyphCurtainHero />
}
```

- `components/ui/glyph-curtain-hero.tsx`: the hero. Pass `destinations`, `brand`, `links`, `cta`, `onCta` and `onChange` to change its content.
- `components/ui/glyph-curtain-sound.ts`: the chimes, made with the Web Audio API. There are no audio files.

`npm test`, `npm run lint` and `npm run build` check the project. Every push to `main` deploys it to GitHub Pages.

## Credits

Based on [Glyph Curtain Hero by @kedhareswer](https://21st.dev/@kedhareswer/components/glyph-curtain-hero). The roof images load from the author's site.
