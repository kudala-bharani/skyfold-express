# Skyfold Express

**From the right angle, a gap 3.7 engine lengths wide disappears.** Find that angle, then fold the islands together so Pip’s train can cross. Drag to steer in the browser or lean and blink with a webcam on desktop.

**[Play in the browser](https://kudala-bharani.github.io/skyfold-express/play/)** · [Watch the 47-second live demo](https://kudala-bharani.github.io/skyfold-express/) · [Compare two control modes](https://kudala-bharani.github.io/skyfold-express/replay/) · [Download the game](https://github.com/kudala-bharani/skyfold-express/archive/refs/heads/main.zip)

![Two brass arcs meet, the view swings around to reveal the open track, and the islands fold together under Pip’s train.](docs/first-crossing.webp)

*This eight-second preview uses scripted input. For the [live demo](https://kudala-bharani.github.io/skyfold-express/), I used an iPhone as a webcam with Hold to join, then added the game’s music and effects after capture.*

[View the crossing from three angles](docs/triptych.jpg) · [Meet Pip](docs/cover.jpg) · [Set up head controls](#play-with-smartspectra)

## How to play

Make six deliveries, close ten gaps and guide two lost sky whales home. The browser game needs WebGL 2. You can finish the route with a keyboard or a finger, without a camera or developer key.

1. Choose **Play now**. At Bramble Mill, drag either brass arc toward the other or hold **←** until the ring shows a green check.
2. Before you join the track, choose **Side view**. Look for the space between the rails, then return to **Front view**.
3. Line up the ring again and tap the check or press **Space**. After the crossing, choose **See the trick** to turn the scene yourself.

[**One switch**](https://kudala-bharani.github.io/skyfold-express/play/?switch) lets Pip steer. Press **Space** or tap the sky on green. [**Sideways only**](https://kudala-bharani.github.io/skyfold-express/play/?sideways) lets you move left and right while the game supplies the height. Hold the alignment for 1.15 seconds.

<details>
<summary>Controls, hints and movement settings</summary>

| Control | Action |
| --- | --- |
| Drag, arrow keys or WASD | Move your viewpoint |
| Space, Enter or a tap on the check | Confirm an alignment |
| H / V | Toggle the direction hint / inspect from the side |
| P or Escape | Pause or leave the current view |
| M / R | Toggle sound / reset your camera center |
| Tab, then Enter or Space | Operate a focused button |

Choose **How to play** for a miniature practice railway. **Hint** shows where to move the white dot. **Easy alignment** widens targets and stops drift. **Reduce motion** skips the automatic swing and slows the scenery. The game reads the browser’s reduced-motion preference at startup.

In **Settings → One switch**, give yourself two or four seconds per target. Select **Play one switch**. The star comes first, followed by each open rail. Let a choice pass to skip it. Missed windows come around again. Press Space at an arrival to continue. **Reduce motion** steps between targets.

Append `?quiet` to the game URL or `&quiet` after a preset to start with sound off. Presets never start the camera or grant consent.

</details>

<details>
<summary>Stars, Night Mail and postcards</summary>

Catch each star before joining the last rail. At Bramble Mill, try moving right first. **Find star** guides you toward it and **Find rail** returns to the track. Missed one? Choose **Replay for star** at the station.

Six stars and six deliveries unlock **Night Mail**. Open **My route** to revisit stops. After the sixth delivery, **Shuffle the route** changes the angles and keeps your stars. **Catch again** repeats a star.

At a station open **Postcard → Frame a postcard**. Drag to change the view. Use **Moment** to wind back through the ride and **Zoom** for a close-up. Try the letter at Bramble Mill or a pair of whales at Northlight Beacon. **Use view** updates your photo in memory. With head controls already running, a lean frames the shot and a blink can select it when hold mode is off.

**My route → Photos** keeps the latest photo from each stop with the stamps it had then. **View travel pass** prints all six views after the last delivery. Only **Save PNG** downloads a picture. Save favorites before reloading, which clears the album, progress and settings.

</details>

## One lean, two railways

At Bellflower Pier the star sits low and the bridge sits high. In the [live demo at 0:29](https://kudala-bharani.github.io/skyfold-express/#pier), the red dot on the ticket moves almost straight across. How can it reach both?

[Replay the same movement in two copies of the game](https://kudala-bharani.github.io/skyfold-express/replay/). Each gets the same 156 rounded cursor positions from the film. **Sideways only** gives each target a distinct horizontal position and follows a curve through their heights.

| Bellflower Pier | Star caught | Rail joined |
| --- | ---: | ---: |
| Live demo, visible action labels | 32.83 s | 37.06 s |
| Replay with Sideways only | 32.80 s | 37.03 s |
| Replay with two axes | Missed | Missed |

Try **Take control → Add up and down movement**. Aim about 60% right and 50% up to reach the rail on the two-axis train. The comparison reconstructs one player’s visible cursor. It can’t measure sensor latency or predict how other players would move. [Reproduce the replay](docs/REPLAY.md).

## How it works

![The same crossing seen head-on, from the side with a gauge across the gap, and after the islands join.](docs/triptych.jpg)

**Keeping every rail lined up.** Each island has its own scale and position. From the solution viewpoint, matching points on both rails and the brass ring lie on the same sight lines. [The geometry](src/geometry.js) adds each gap’s contribution separately. Folding one gap removes only its contribution, so the three gaps at Northlight Beacon can close in any order. [See the derivation](docs/TECHNIQUE.md).

```mermaid
flowchart TD
    Keys["Drag, keys or one switch"] --> Game["Journey game state"]
    SDK["SmartSpectra on desktop"] --> Adapter["Local Node.js adapter"]
    Adapter -->|Movement and blinks| Game
    Game --> Geometry["Island positions and perspective"]
    Geometry --> Scene["Three.js railway"]
    Game --> History["Recent alignments"]
    History -->|At blink time| Game
```

**Which frame did you blink on?** The [sensor adapter](server/sensor.cjs) measures head movement from the corners of the eyes, independently of gaze. A blink can arrive after the ring has moved. [Journey](src/journey.js) looks back up to 300 ms for the alignment at the estimated blink time. An off-target blink stays harmless even if a rail lines up a moment later. Pausing or losing tracking clears that history.

<details>
<summary>Source guide for the controls, railway, story and recorder</summary>

| Start here | What to inspect |
| --- | --- |
| [Sensor adapter](server/sensor.cjs) | Requested metrics, protobuf decoding, calibration, blink sources and teardown |
| [Local server](server.cjs) and [browser client](src/live.js) | Consent, single-session ownership, recovery and shutoff |
| [Switch timing](src/scan.js) and [replay](replay/comparison.js) | Automatic steering and two outcomes from the same displayed movement |
| [Journey](src/journey.js) and [reach setup](src/reach.js) | Timing, held alignment, blink history, movement range and automatic transitions |
| [Geometry](src/geometry.js), [camera](src/lens.js) and [replay](src/illusion.js) | Multiple gaps, projection and the interactive explanation |
| [Railway](src/world.js), [engine](src/locomotive.js) and [whales](src/whale.js) | Three.js scene, animated mechanical parts, characters and finale |
| [Play lesson](src/workshop.js) and [guide](src/coach.js) | Interactive practice, direction cues and touch targets |
| [Letter](src/letter.js), [jar](src/sunlight.js) and [station animation](src/vignettes.js) | What changes after each delivery |
| [Route](src/itinerary.js) and [photo studio](src/darkroom.js) | Progress, 3D scene reconstruction and souvenir framing |
| [Recorder](src/recorder.js) and [playback](src/screening.js) | Optional local gameplay video, signal labels and chapter jumps |

</details>

## Play offline

[Download and extract the project](https://github.com/kudala-bharani/skyfold-express/archive/refs/heads/main.zip). Open [dist/index.html](dist/index.html) in a current browser with WebGL 2. That one file contains the game, art, sound and fonts. Choose **Play now** for manual play.

## Play with SmartSpectra

Live input needs a [supported desktop](docs/DESKTOP.md), webcam, internet and your own [Presage developer key](https://physiology.presagetech.com/) with credits and access to `FACE_LANDMARKS` and `BLINKING`. No key is bundled. Only start capture on your own computer if you’re 18 or older, alone in frame and agree to the notice.

On Apple silicon, double-click `Play on Mac.command` for Safari or `Play in Chrome.command` for Chrome. First use may install Node.js and dependencies locally. Keep Terminal open. For the command line, use Node.js 24 and npm in the extracted folder.

```sh
npm ci
npm run build
npm start
```

Open the printed local address. Choose **Play with camera → Check camera** to check availability. Read the notice before starting capture. Sit comfortably while Pip learns your center. Blink when the green check appears to join a rail.

**To repeat the live demo**, leave **One switch** off. Select **Hold to join instead of blinking** and **Sideways only for limited movement**. Lean right for the star and left for the bridge. Hold the ring steady for 1.15 seconds. At 0:16 in the film the first bridge responds to the hold. The blink counter updates independently.

<details>
<summary>Reach, blink timing and hands-free departures</summary>

**Fit my reach with Pip** learns gentle movement in each direction. Skip it if you prefer. The game can switch to sideways play if vertical movement is hard to detect. Adjust sensitivity or recenter as needed. A shape, check mark, text prompt and chime signal alignment.

With **One switch** and a camera, stay centered and blink on green. Natural blinks can also select a target. To choose by holding still, turn **One switch** off and enable **Hold to join**.

At a station the next train leaves automatically after seven seconds of good tracking. Outside One switch, center yourself briefly, then lean left to inspect the solution or right to leave early. In a camera replay, move sideways to turn the view and hold right at the end for two seconds to return.

The route is a visual puzzle. Camera setup, consent, optional downloads and some menus still need a conventional input device.

</details>

**Stop camera** returns control to your hands. Press Control+C in Terminal to quit the server. See [camera selection and troubleshooting](docs/DESKTOP.md#choose-a-camera).

## Check the integration

After `npm ci`, run these checks without a key or webcam. The full suite needs an available local port.

```sh
node --test tests/geometry.test.cjs tests/comparison.test.cjs
npm run test:journey
npm test
```

The first command checks the sight lines and the replay above. The [three journey tests](tests/journey-wire.test.cjs) feed synthetic 478-point samples through Presage’s protobuf codec, the adapter and the game. Each must recover from tracking loss, collect six stars and complete ten joins. [Timing tests](tests/gesture-timing.test.cjs) exercise delayed blinks and holds at seven display rates.

Synthetic inputs can’t check a particular webcam or account. Use the [live checklist](docs/SENSING.md#verification) for that. During development, run `npm run dev` for automatic rebuilds and `npm start` in a second terminal. Refresh after changes.

## Consent and data

Manual play works offline. Live play starts only after explicit consent. The game relays normalized movement, blink events and status on the same computer. It never writes raw camera footage, landmarks or the key to a file. Tracking pauses on poor data. The game requests camera shutdown when you hide the tab, finish the route, stop the session, lose reliable tracking for 30 seconds or reach eight minutes. **Pausing leaves the camera running.** Use **Stop camera** to end capture.

Presage authenticates and meters usage online. Optional SDK telemetry and accumulated output are disabled. The game requests no AI insights. The [optional recorder](docs/RECORDING.md) retains a gameplay clip with a motion dot, blink activity, action labels and optional game sound in tab memory until discarded or reloaded. In-memory chapter markers allow the player to review key moments. It excludes webcam imagery, microphone and desktop. Manage saved and shared copies separately. Read [the full data notes](docs/SENSING.md#consent-and-data-handling) and [Presage’s privacy policy](https://api.physiology.presagetech.com/privacypolicy).

The separate [interactive replay](docs/REPLAY.md) uses only rounded in-game dot positions digitized from the public demo. No visitor recordings are collected. The public video, captions and visible cursor samples stay published until removed. Downloads and copies may persist.

## Credits

Skyfold Express is an original project for the [Presage SmartSpectra SDK Challenge, Round Two](https://dev.to/challenges/presage-2026-12-09). OpenAI Codex and its coding agents contributed extensively to the concept, design, code, procedural 3D models, writing and testing. OpenAI image generation made the three sky paintings. OpenAI Sound made the instrumental music and sound effects. No generative model is needed to play.

The game uses [Three.js](https://threejs.org/) ([MIT notice](docs/THREE.txt)), [SmartSpectra for Node.js](https://github.com/Presage-Security/SmartSpectra/tree/main/nodejs) under Presage’s terms, and [esbuild](https://esbuild.github.io/). [Alfa Slab One](docs/alfa-slab-one.txt), [Fraunces](docs/fraunces.txt), [Nunito](docs/nunito.txt) and [Barlow Condensed](docs/barlow-condensed.txt) are supplied through [Fontsource](https://fontsource.org/) under their respective SIL Open Font Licenses. The offline build includes the bundled library and font notices.
