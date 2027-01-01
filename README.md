# New Year 2027 — Interactive 3D ASCII Greeting Card

Interactive 3D generative ASCII typography New Year 2027 greeting card built with React, TypeScript, HTML5 Canvas 2D perspective math, and procedural Web Audio ("We Wish You a Merry Christmas" music-box celesta synthesis).

## Features

- **Real-Time 3D ASCII Sculpture**: Layered pine boughs, frosted tips, braided gold and ice garlands, 3D glass ornaments, faceted 5-point star, orbiting aurora frost-moth comet, falling snow, and ambient vocabulary words rendered with three-point lighting.
- **Interactive Fireworks & Orbit**: Drag or swipe to rotate in 3D with inertia damping; click or tap anywhere in the sky to launch 3D Fibonacci chrysanthemum ASCII fireworks.
- **Black Liquid-Glass Entry Curtain**: Unlocks Web Audio on click, launches the celesta music-box melody, and starts the synchronized 3D tree assembly.
- **Personalizable Recipient Mode**: Share custom cards via URL parameters:
  - `?card=1&to=Alex&msg=Happy+New+Year!&from=Sam`
  - Opening any personalized link hides all creator controls for a clean, personal gift experience.

## Local Development

```bash
npm install
npm run dev
```

Run tests and production build:

```bash
npx tsx --test src/engine/math3d.test.ts src/utils/cardParams.test.ts
npm run lint
npm run build
```

## Deploy to GitHub Pages

This repository includes `.github/workflows/deploy.yml`, which automatically detects your repository base path (both project subpaths like `https://<user>.github.io/<repo>/` and root sites `https://<user>.github.io/`) via `actions/configure-pages@v5`.

1. Push this repository to GitHub on the `main` branch.
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Wait ~1 minute for the **Deploy New Year 2027 Card to GitHub Pages** workflow to finish — your card will be live automatically.
