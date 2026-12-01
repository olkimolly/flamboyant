**English** · [Bahasa Indonesia](README.id.md)

# Flamboyant Tree 3D

An interactive 3D model of a flamboyant tree (*Delonix regia*, also called royal poinciana or flame tree), built with
three.js. It started from a childhood memory of playing under a flamboyant tree.

**Try it:** https://olkimolly.github.io/flamboyant/

![A flamboyant tree in full red bloom at dusk](og-image.jpg)

## Features

- **Rotate 360°** and zoom from the whole tree down to a single flower; leaves and flowers turn into detailed 3D
  models up close.
- **24-hour cycle** with sun, moon and stars, plus **time-lapse** (one day or a whole year).
- **Three seasons:** bloom, green, and leaf-fall (dry season).
- **Weather:** clear, cloudy and rain, with wet surfaces, puddles and ripples.
- **Growth simulation:** watch the tree grow from a seed, sprout and sapling to a mature, flowering tree.
- **Walk mode:** first-person walk under the tree (keyboard and mouse, or a joystick on phones), with an optional
  child's eye height.
- **Tire swing** (enable it in Settings) that you can ride in Walk mode.
- Wind, falling petals, butterflies, birds, fireflies, a garden lamp at night, and synthesized nature sounds.
- **Cinematic tour**, an **info panel** with nature facts, and tap-to-learn cards for each part of the tree.
- High-resolution **screenshots**, **shareable links** that keep the exact view, graphics quality and frame-rate limit settings, and a
  phone-friendly layout.
- **Two languages:** English (default) and Bahasa Indonesia.

### Controls

| Action | Computer | Phone |
|---|---|---|
| Rotate / zoom | drag / scroll | drag / pinch |
| Info about a part of the tree | click it | tap it |
| Walk mode | W A S D or arrow keys, Shift to run, drag to look | joystick, drag to look |
| Ride the swing (Walk mode) | E to get on/off, W to swing higher, S to brake | on-screen button + joystick |
| Screenshot | P | Photo button |
| Exit tour / walk | Esc | on-screen button |

## Running locally

Serve the folder with any web server (for example WAMP) and open `http://localhost/flamboyant/`.
Opening `index.html` directly from disk (`file://`) won't work, because browsers don't load JavaScript modules from
`file://`. Everything is included in this folder (three.js too), so no internet connection is needed; the title fonts
come from Google Fonts and fall back to system fonts when offline.

## Project structure

```
index.html        page skeleton: canvas, control bar, settings & info panels, three.js import map
css/style.css     all styles
favicon.svg       browser tab icon
og-image.jpg      link preview image (1200×630)
js/               ES modules, loaded in order by main.js
vendor/three/     three.js r160 (MIT): the build plus only the add-ons in use
```

| Module | Contents |
|---|---|
| `core.js` | renderer, scene, camera & orbit controls, seeded random numbers, shared state `S`, shared DOM elements |
| `i18n.js` | the two languages: dictionary, applying it to the page, language choice |
| `textures.js` | textures drawn on canvas (bark, grass, leaves, flowers, petals) |
| `sky.js` | sky, clouds, stars & moon, sun/moon light, environment map, 24-hour cycle, weather layer |
| `ground.js` | ground, 3D grass, bare soil under the tree, close-up detail, puddles, bench |
| `wind.js` | shared wind-bending function (shader) + swaying shadow materials |
| `foliage.js` | materials & geometry: bark, leaf/flower planes, 3D flowers, buds, pods |
| `leaves3d.js` | close-up 3D leaves and 3D flowers (LOD) |
| `petals.js` | falling petals and leaves |
| `tree.js` | procedural tree, light inside the crown, seasons |
| `creatures.js` | butterflies, birds, fireflies |
| `weather.js` | rain (drops, splashes, wet surfaces) & time-lapse |
| `ambience.js` | globe garden lamp that turns on at dusk, glow & moths |
| `audio.js` | synthesized nature sounds (Web Audio) |
| `camera.js` | starting camera view & reset animation |
| `growth.js` | growth simulation: tree age, size, the seed, camera follow, the "Grow" animation |
| `ui.js` | buttons, settings panel, info panel & cards, state in the URL |
| `tour.js` | cinematic tour |
| `swing.js` | tire swing (via Settings): automatic hanging spot, pendulum, rope creak |
| `walk.js` | first-person walking: keyboard/drag, phone joystick, child's eye height, footsteps, riding the swing |
| `post.js` | camera effects: AO, depth of field, bloom, vignette, tone mapping |
| `quality.js` | graphics quality, frame-rate limit & FPS monitor |
| `screenshot.js` | high-resolution PNG screenshots |
| `main.js` | entry point: loads the modules in order, reads the URL, runs the animation loop |

### Languages

- The page text in `index.html` is written in English and tagged with `data-i18n` (text), `data-i18n-html`
  (text with markup) or `data-i18n-attr` (attributes). The Indonesian translations live in `js/i18n.js`, together
  with the text that JavaScript creates (cards, tour captions, labels, messages) in both languages.
- The info panel content is written twice per section (`data-lang="en"` / `data-lang="id"`); CSS shows the one that
  matches `<html lang>`.
- The language comes from the URL (`#…&lang=id`), then the visitor's last choice, otherwise English.
- To add a language: add a dictionary to `js/i18n.js`, add it to `LANGS`, add `data-lang` blocks to the info panel
  and a button with `data-setlang`.

### three.js

`vendor/three/` is a copy of the npm package `three@0.160.0`, limited to the files in use:
`build/three.module.min.js` and, under `examples/jsm/`, `controls/OrbitControls.js`, `utils/BufferGeometryUtils.js`,
`postprocessing/{Pass,OutputPass,UnrealBloomPass}.js` and `shaders/{CopyShader,LuminosityHighPassShader,OutputShader}.js`.
Its license is in `vendor/three/LICENSE`. When using a new add-on, copy that file and the files it imports.

### Publishing (GitHub Pages) & link previews

- The site is served by GitHub Pages straight from the `main` branch (root folder); every `git push` to `main`
  updates it within about a minute. The `.nojekyll` file makes GitHub serve the files as they are.
- `index.html` contains Open Graph and Twitter Card tags, so shared links (WhatsApp, Telegram, Facebook, X,
  LinkedIn, Discord) show a title, description and the `og-image.jpg` picture. If the site address changes, also
  update the URLs in `og:url`, `og:image`, `twitter:image` and `canonical`.

### Dependency rules

- Each module only imports modules **above it** in the table (no circular imports). `main.js` imports them all in
  order, so the execution order is always the same.
- Values changed from several modules (season, weather, quality, …) live in the `S` object in `core.js`, because
  imported variables can't be reassigned in ES modules.
- A module never calls functions of modules below it; when needed, the lower module installs its own listeners (for
  example, the tour button and its Esc key are handled in `tour.js`, and modules register `onLang()` callbacks to
  update their own text when the language changes).
