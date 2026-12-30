# Animated Pixel-Art Wallpapers — Project Notes for Claude

Hi Claude. This folder explains an ongoing project so you can pick it up in a new session.
Read this whole file before changing anything.

## What this project is

The user (Ariel) and Claude built a series of **animated, self-contained HTML wallpapers** for macOS.
Each one is a single `index.html` file (no external files, no network) that draws a living pixel-art
scene on a `<canvas>`, with ambient life, random events, and rare events.

They are shown as the desktop wallpaper with **Plash** (free Mac App Store app that displays a web page
as the wallpaper). Plash points at the local `index.html` file. After editing a file, the user reloads it
from Plash's menu bar icon.

The user's taste: charming, cozy, high-detail retro pixel art, lots of little stories and interactions,
"entertaining when I glance at the desktop", but light on CPU/battery. They like being able to test
events via URL options. They give direct feedback and expect it to be acted on; verify your work
before reporting it as done.

## Folder layout (all in ~/Pictures)

| Folder | File | What it is |
|---|---|---|
| `Wallpaper - Flow` | `index.html` | The first one: smooth WebGL flowing color ribbons (macOS Sonoma/Sequoia-style). Themes via `#sequoia`, `#sonoma`, `#dusk`, `#ocean`, `#aurora`, `#mono`, `#blossom`, `#ember`, `#matcha`, `#lavender`, `#neon`; `#palette=ocean&speed=0.5`. |
| `Wallpaper - Space` | `index.html` (+ zip) | Retro pixel space: nebulae, rotating ringed planet, comets. Starship battles, chases, orbiting, fleets, asteroid physics, Borg-style cube; rare supernova, wormhole, black hole (gravity + lensing), space whale, armada. |
| `Wallpaper - Dungeon` | `index.html` | Enter-the-Gungeon-style auto-playing dungeon crawler. Procedural grid of rooms, fog of war, hero AI (pathfinding, strafing, dodge-rolls, falls in pits, dies and respawns), weapons pickups, enemies, 5 bosses with patterns, floors with themes; rare mimic, merchant, rat thief, dog companion, gold chest. |
| `Wallpaper - Aquarium` | `index.html` | Six worlds via `#ecosystem=` (`tank` default, `reef`, `kelp`, `deep`, `polar`, `mangrove`, `random`), each with its own scenery, animals and events (`ECOS`, `WILD` sprites, `WILD_EVENTS`). The tank: schools (boids), clownfish + anemone, puffer, seahorse, crab, eel in rock, octopus in pot, jellies, decor. Feeding, eel ambush, puffer surprise, octopus prank, cleaning station, seahorse romance, pearl finder, treasure burst; rare shark, lights-out, sea turtle, toy submarine, whale. |
| `Wallpaper - Earth` | `index.html` (~2.3 MB) | **Live weather globe** (WebGL2, not pixel art). Slowly orbiting Earth with real, live data: EUMETSAT cloud map (via clouds.matteason.co.uk, 3-hourly), Open-Meteo grid + ~100 cities (temperature/wind/pressure/rain/thunder), NASA GIBS IMERG precipitation, USGS M4.5+ quakes, live ISS position + orbit, NOAA Kp-driven aurora ovals, true subsolar point/terminator, real moon position + phase, sidereal star field + Milky Way. Lenses cycle: satellite clouds → wind (particle streamlines, isobars, H/L) → temperature → precipitation. Callout "events" pick real things on the visible side (city weather, hottest/coldest, sunrise line, quakes, ISS, aurora). NASA Blue Marble / Black Marble textures are embedded as data URIs so it works offline (falls back to an archived cloud map; HUD says OFFLINE). |
| `Wallpaper - Aurora` | `index.html` | **Northern lights over a mountain lake** (WebGL sky + vector silhouettes). Aurora curtains are ray-intersected vertical sheets; height, brightness, extra arcs and red tops follow the live NOAA planetary Kp. Real stars for Tromsø (Big Dipper/Cassiopeia turn with sidereal time), real moon. Faceted moonlit mountains, rippled lake reflections, cabin with smoke. Events: meteor, substorm, moose, wolf howl, owl, fox mousing pounce, cabin person + camera flash, canoe with headlamp, satellites, snow, hare; rare meteor shower, fireball, red aurora, STEVE, reindeer herd. `#kp=` to force. |
| `Wallpaper - Room` | `index.html` | **Cozy lofi pixel room + cat, with the real weather outside.** Five rooms via `#room=` (`study` default, `cabin`, `seaside`, `conservatory`, `tatami`, `random`): each entry in `ROOMS` has `layout()` (moves the shared anchors in `L`), `build()` (furniture, drawn with the `Pen` kit), `props` (own versions of the live things in `PROPS`) and `view()` (layers outside the window, with seasons). Indoors is drawn on its own layer so evening shade skips the view. Open-Meteo at the user's location (`#lat/#lon`, else one-time IP lookup via get.geojs.io, cached a week; `#noip` disables) every 15 min: rain on the glass with running drops, snow, fog, frost when freezing, wind in the tree, thunder (can cause a power cut). Real sun/moon/season/clock; desk display shows time + outdoor temp. Cat pathfinds between floor/radiator/sill/chair/desk/shelf. Events: laser, mug knock, bird at window, yarn, sleeps on keyboard, record, box, zoomies, fishbowl, nap (sunbeam), plant, window watch; rare blackout, UFO, friend cat, balloon, fireworks. `#weather= #time= #cat= #theme=`. |
| (loose) | `Flowing Day.heic` | A time-of-day dynamic wallpaper made with Swift/ImageIO (8 frames + `apple_desktop:h24` metadata). Added via System Settings → Wallpaper → Add Photo → **From Files**. |
| `Wallpaper - Noahs Ark` | `index.html` | **Noah's Ark in cutaway, two of everything.** A pixel ark (its own 300×172 layer, blitted in vertical whole-pixel strips so it rides the swell) with ten themed cabins on three decks; `makeCast()` draws a new passenger list on each load from `CABINS`. Animals come from builders in the cast part (`quad()` for four-legged ones, `S2` for the rest) with poses stand/blink/eat/sleep/up/w0-w3; females wear a pink bow. Every actor runs a generator `brain` (`animalLife`, `folkLife`); an event borrows actors with `take()` and `cleanupEvent()` gives everybody back. Sloths hang upside down on the jungle beam and never leave it. Real clock: sun, moon, dusk, lamps (`buildLight` multiply map), sleeping animals. The DAY sign counts real days, 1 to 40, in localStorage (`backgrounds.noahsArk.start`, `#day=`). Events: rollcall, feed, dolphins, whales, storm, dove, woodpecker, concert, skunk, monkeys, rabbits, fishing, sneeze, laundry, conga, latecomers, snow, treetops, rainbow; at night story, stars, snore, mice; rare unicorns, dinos, ararat (likelier on day 40), mixup, skywhale. `#weather=clear/cloudy/rain/storm/snow`. |
| `Wallpaper - Code Rain` | `index.html` | **Falling code (WebGL2).** Not pixel art. The simulation is a grid of cells (glyph + tint + brightness) on the CPU, about 1 ms a frame; `compose()` turns it into a tiny texture, `makeBloom()` blurs it for the glow, and one shader draws glyphs from an atlas made at the exact device-pixel cell size. Katakana are stroke data (`KATA`), so they look the same everywhere. Events draw into an overlay every frame with `put` / `text` / `sprite`, hold the rain back with `mask` or `world.hush`, and bring cells together with `form()`. `raster()` turns anything a canvas can draw (big letters, emoji, the whale) into cells. `GR` is the ground row, above the Dock. Events: message, bigword, falling, bubbles, ascii, picture, rise, rewind, freeze, shape, rabbit, umbrella, clock, snake, blocks, invaders, flood, fireworks, marquee, popups, loading, bug, chomp, breakout, life, lightning, wind, snow, fire, lighthouse, bounce, equalizer, tree, train, ducks, tap, rocket, ufo, jellyfish; rare dejavu, terminal, tunnel, whale, spectrum, eyes, door, blackhole, face, dragon, phone. For solid things there are `lum` (a lit surface made of the characters already there), `paint` / `stamp` (opaque characters and ASCII art), `man` (the little person) and `say` (a line of speech). An event can also change the rain itself: `world.dry` (no new drops), `world.slant` (wind) and `light()` (brightness cell by cell). `calmDown()` puts all of it back. `#messages=A\|B` (the user's own), `#only`, `#color=`, `#glyphs=`, `#events=off/calm/normal/busy`. |
| `Wallpaper - Laser Lines` | built from `kit/` | **Vector arcade lines** over an endless wire landscape. Vehicles, animals, solids and title cards drawn as glowing lines. |
| `Wallpaper - Light Pegs` | built from `kit/` | **Glowing pegs in a black board** on a hex grid. Pictures (`PICS`) are built peg by peg, move for a while and fall out again; some only in season. Replaced Neon Signs in 2.1.0. |
| `Wallpaper - Constellations` | built from `kit/` | **Turning star field** whose stars are borrowed to form figures that move, then drift back. A stargazer and dog on the hill. |
| `Wallpaper - Radar Room` | built from `kit/` | **Phosphor radar scope**; things show up when the sweep passes them (`echo`, `ping`). Side panels on wide screens. |
| `Wallpaper - Circuit City` | built from `kit/` | **Real cities as circuit boards** (New York, London, Paris, Tokyo, San Francisco, Amsterdam; `CITIES`). Each map gives coastlines, main roads, metro wires, parks and landmarks in units from the centre; `build()` fills the rest with chips and routes 45-degree traces on an 8-unit grid, a few milliseconds per frame, then paints color and height/metal/gloss once into a texture that a shader lights. Traffic, pulses and events are glowing lines on top. |
| `Wallpaper - Split-Flap Board` | built from `kit/` | **Departures board**, 2D canvas. Only cells that move are redrawn, so it costs almost nothing. |
| `Wallpaper - Old Terminal` | built from `kit/` | **Computer terminal**: a grid of characters with afterglow. `shell()` runs small jobs when idle, events are full-screen programs. Drawings use braille dots (`dl`, `dfig`, `ink`). |
| `Wallpaper - Pin Wall` | built from `kit/` | **Metal pins** as a height map; events press shapes in with `bump`, `cap`, `groove`, `stamp` and a shader lights the pins. |

Removed in 2.0.0 at the user's request: Ant Farm, City, Dino Valley, Football, Marble Machine, Meadow, Pirate Voyage,
Sheep, Ski Mountain, Train, Zen Garden. Removed in 2.1.0: Neon Signs (`git show v2.0.0:"Wallpaper - Neon Signs/index.html"`). They are still in git history (`git show v1.8.0:"Wallpaper - City/index.html"`).
The apps retire unedited copies on update (`retireBuiltins`, driven by `app/release/wallpaper_history.py`).

## The Backgrounds app (replaces Plash / Wallpaper Engine)

`app/` holds a small native app for **macOS** (Swift + WKWebView, like Plash) and **Windows** (C# .NET 4.8 +
WebView2, windows attached behind the desktop icons) that shows these wallpapers, plus a shared HTML settings
window (`app/shared/settings.html`). See `app/README.md`. On first launch it copies the wallpapers into
**Pictures/Backgrounds** (folders named without the "Wallpaper - " prefix) and loads them from there.

**Every wallpaper now has a settings block** in its `<head>`: `<script type="application/json" id="wallpaper-settings">`
listing its `#options` (key, label, type range/number/select/toggle/text/time/action, default, group "testing").
The app's settings panel is generated from it. **When you add or change an option, update this block too**
(and the header comment). `node app/tests/wallpapers.test.mjs` checks every block is valid, every listed option is
really read by the page, and every page loads without errors with and without options.

## The kit (the eight glowing wallpapers of 2.0.0)

The user asked for more wallpapers like Code Rain rather than like the pixel scenes: dark, one simple material, calm, with
surprise events, own messages and colors. These eight are **generated**: edit `kit/src/<Name>.js`, then run
`python3 kit/build.py "<Name>"`, which writes `Wallpaper - <Name>/index.html` (settings block, header and code in one file).
Do not edit those pages by hand. Shared parts: `util.js` (options, random, generators, director, mouse, frame loop), `lines.js`
(WebGL glow-line engine, 1000 units high), `figs.js` (line animals and people). Each source starts with a `META` block listing
which parts it needs. Run `node --check` on the source first.
Checks: `node kit/shot.js "<Name>" out.jpg 3 -:5 event:seconds ...` makes a contact sheet; `node kit/stress.js "<Name>"` runs every
event to its end in several window shapes plus long sessions with the real director (needs Playwright).

## Live data (Earth, Aurora, Room)

These three fetch real data when online and must degrade gracefully (Plash may load before the network is up):
- Every fetch has a timeout; failures retry with backoff (30 s doubling, capped at the normal interval). The HUD
  always says whether data is LIVE / cached / simulated / OFFLINE. `#offline` never touches the network.
- All endpoints are free, key-less and CORS-enabled (the page runs from `file://`, origin `null`):
  clouds.matteason.co.uk (EUMETSAT clouds, CC0), api.open-meteo.com (weather; free tier is 10k calls/day and counts each
  location, so Earth refreshes its ~585-location grid every 2 h and caches in localStorage), gibs.earthdata.nasa.gov
  (IMERG), earthquake.usgs.gov, api.wheretheiss.at, services.swpc.noaa.gov (Kp; parser handles both the old array-of-arrays
  and the newer array-of-objects formats), get.geojs.io (Room's one-time IP location).
- Earth's textures are embedded `<img src="data:...">` tags at the bottom of the file (data URIs avoid WebGL cross-origin
  tainting from `file://`). They are NASA public domain (Blue Marble, Black Marble lights with coastline noise removed,
  water mask, topography) and were resized to 2048x1024. Since 1.3.0 the day map and city lights are 4096x2048 (NASA Blue Marble / Black Marble);
  the water/height map is still 2048x1024 and the offline cloud map 1024x512.
- The cloud session that built these had no network access to these hosts, so the live paths were verified against
  mocked responses of the documented formats (see "How to test"); first real-world run may still reveal surprises.

## Shared conventions across the pixel wallpapers

- **One file, no dependencies.** Everything (sprites, fonts, sounds-none) is generated in code.
  Sprites are built procedurally with a small `SB` sprite-builder class (shaded ellipses/rects + auto outline)
  and baked to canvases.
- **Low internal resolution, CSS-scaled** with `image-rendering: pixelated`. Default ~200–270 rows of pixels.
- **Whole-number pixel scaling**: `fitPixels()` picks a scale so each art pixel covers a whole number of device pixels; it nudges
  the row count slightly.
- **30 FPS simulation cap** in a `requestAnimationFrame` loop; `dt` clamped.
- **Event system:** a `director` picks events on a cooldown. Events are **generator functions**
  (`function* name() { ... yield ... }`) — `yield` receives `dt` each frame. Helpers `wait(s)`, `until(fn, max)`.
  `COMMON` and `RARE` weight tables, ~14–15% rare chance, no repeating the same event twice in a row.
- **URL hash options** (every wallpaper): `#event=name` repeats one event (`#event=all` cycles), `#speed=3`
  runs time faster, `#debug` shows event name/counts, `#pixels=N` changes resolution. Some have extras
  (`#boss=`, `#floor=` in Dungeon). The header comment at the top of each
  file lists that file's options and event names — keep it up to date when adding events.
- **Emotes/popups:** tiny pixel icons (heart, note, bang, q, z, sparkle/star…) float above characters.
- **Day/night** in several: a multiply overlay, then additive glow lights drawn afterwards.

## How to test changes (important — this is how the previous session verified work)

1. The in-app Browser pane **cannot open `file://` URLs**. Serve the folder instead. A launch config like:
   ```json
   { "version": "0.0.1", "configurations": [ { "name": "wallpaper", "runtimeExecutable": "python3",
     "runtimeArgs": ["-m", "http.server", "8765", "--directory", "/Users/arielkaplan/Pictures/Wallpaper - Aquarium"],
     "port": 8765 } ] }
   ```
   then open `http://localhost:8765/index.html`.
2. The preview pane is narrow and often hidden (rAF may be paused). For reliable checks, in the page's JS:
   override `innerWidth/innerHeight` to 1280×800 and call `resize()`; replace the live `update`/`render`
   with no-ops and drive the simulation manually (`realUpdate(1/30)` in a loop), then call render once and
   screenshot. Take a short wait before screenshots.
3. Headless checks that caught real bugs before: run every event start-to-finish and confirm no errors and
   that global state resets afterwards; run long simulated sessions (10–25 min) with the real director;
   measure render/update ms per frame.
4. Be honest in reports: say what was verified by numbers vs. by screenshot vs. not checked.
5. Headless Chromium can run the WebGL ones with SwiftShader: launch with
   `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. It is slow (~5 fps), so time-based
   tests need `#speed=`. For the live ones, intercept the API hosts with Playwright `page.route` and serve mock JSON/images
   (the session that built them kept a mock set with a toy global circulation for Open-Meteo, a colourised IMERG PNG, etc).
6. Always `node --check` the extracted `<script>` after edits: a single `-(x) ** 2` (needs parentheses) kills the page.

## Pitfalls already hit (don't repeat)

- **Top-level name clashes** break the whole file with a SyntaxError (e.g. a sprite function named `fox`
  clashing with an event `fox`).
  Sprite builders are suffixed `...Spr`.
- `yield* x = null` style typos throw inside generators; the director catches errors and silently ends the event,
  so always check console/instrumented errors.
- Mouse reactions (Code Rain, Aquarium, Noah's Ark): `wallpaperMouse` + `mouseDown`/`mouseTick` in each page, test in a
  browser with `#mouse`. They only nudge idle animals (no brain, not scared) and must never hold up an event.
- In the Aquarium, a Swimmer brain yielding `'hold'` suppresses default steering; `'move'` keeps it.

## Getting started in a new session

1. Ask the user which wallpaper they want to work on (or what new one to make).
2. Read that wallpaper's `index.html` (they are large: 70–125 KB; read in chunks).
3. Make changes, then verify with the testing approach above before reporting.
4. For a **new** wallpaper, create `~/Pictures/Wallpaper - <Name>/index.html` following the shared conventions,
   with the same quality bar: ambient life, ~8–10 common events, ~5 rare events, interactions between characters,
   URL test options, and a header comment listing them.
