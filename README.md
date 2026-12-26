# Skyfold Express

![Pip the red panda waves from the cab of a blue and scarlet steam engine high above the clouds.](docs/cover.jpg)

**Lean until the rails line up. Hold still or blink to bring the islands together.**

[Watch the 47-second live demo](https://kudala-bharani.github.io/skyfold-express/) · [Replay the controls side by side](https://kudala-bharani.github.io/skyfold-express/replay/) · [Play in your browser](https://kudala-bharani.github.io/skyfold-express/play/) · [Download the desktop game](https://github.com/kudala-bharani/skyfold-express/archive/refs/heads/main.zip)

The film shows head steering and **Hold to join** with an iPhone as the webcam. Follow the red dot and the progress bar on the ticket. At 0:16 a steady hold releases the first bridge. The blink counter updates independently. I added the game's music and effects after capture.

**Try it without a camera or key.** [One switch](https://kudala-bharani.github.io/skyfold-express/play/?switch) lets you play the whole route with Space. [Sideways only](https://kudala-bharani.github.io/skyfold-express/play/?sideways) lets you play with left and right. For live SmartSpectra input, see the [desktop setup](#play-with-smartspectra).

## One lean, two railways

At Bellflower Pier the star sits low and the bridge sits high. The red dot on the ticket moves almost straight across. How can it reach both?

[Play the same movement through two copies of the game](https://kudala-bharani.github.io/skyfold-express/replay/). The comparison uses 156 rounded positions read from the public film, starting at 0:29. One copy requires the player to supply height. The other follows a curve through the targets. Try **Take control** to see what changes when you add height yourself.

| Same recorded movement | Star | Rail |
| --- | --- | --- |
| Two axes | Missed | Missed |
| Sideways only | 0:32.8 | 0:37.0 |

These are simulated outcomes from one player’s **visible game cursor**. Both decisions in the sideways replay are within 0.1 seconds of their corresponding action labels in the live film. [Reproduction instructions, tests and limits](docs/REPLAY.md).

## How to play

The first bridge is missing 3.7 train lengths of track. Move a little to the left and the gap vanishes. Blink when the brass ring closes. As the view swings around, you can see how far apart the islands really are. Then the islands fold together and the train crosses.

Pip has six deliveries, one jar of daylight and two sky whales to guide home. You can play the whole route with a camera, with one finger, or with a keyboard.

[Play offline](#play-offline) · [Set up SmartSpectra](#play-with-smartspectra) · [Inspect the illusion](docs/TECHNIQUE.md) · [Review signal handling](docs/SENSING.md) · [Record a crossing](docs/RECORDING.md)

<details>
<summary>Watch the first eight seconds of the camera-free preview</summary>

![A train waits as two arcs meet. The camera swings to the side, revealing a gap. The islands fold together and the train crosses.](docs/first-crossing.webp)

This is an animated illustration rendered by the game engine with scripted input. It uses no sensor data.

</details>

## Play offline

Download the project, extract it and open [dist/index.html](dist/index.html) in a current browser with WebGL 2. Choose **Play now**. The HTML contains the full game, art, sound and fonts. No installation or login is needed. **Camera setup** shows an animated example of the head controls and how to open the desktop edition.

1. **Make one ring.** At Bramble Mill, slide the right brass half toward the middle. You can also drag the sky left or hold **←**. The first bridge needs no up or down movement.
2. **Join the track.** When the ring shows a green check, tap it or press **Space**. Watch the camera swing around the gap. After the train crosses, **See the trick** lets you turn that view yourself.
3. **Follow the mail.** Catch a letter, carry a jar of sunshine and light the lighthouse. Later stops add height, moving islands and up to three gaps. Join them in any order. There’s no penalty for taking your time.

Choose **How to play** to try the miniature paper railway. During play, **Hint** shows two dots. Move the white one into the gold ring. In manual mode you can tap the ring directly. **Side view** reveals the hidden distance.

### Play with one switch

Open [One switch](https://kudala-bharani.github.io/skyfold-express/play/?switch) or choose **Settings → One switch → 2 seconds** or **4 seconds**. Then choose **Play one switch**. Pip moves the viewpoint. Press Space or tap the sky when the prompt turns green. The star comes first, followed by each unjoined rail. Let a choice pass to skip it. Press Space at an arrival to move on. A missed window comes around again while the puzzle is open.

With **Play with camera**, a detected blink can make the same choice. Stay centered. The game still needs reliable tracking, but you do not need to lean. Natural blinks can select a highlighted target. If you prefer to control each choice by holding still, turn One switch off and enable **Hold to join**. **Reduce motion** steps between targets without a moving sweep.

For a quiet start append `?quiet` to the game URL, or `&quiet` after a preset. M still toggles sound. No URL starts a camera, enters a key or agrees to recording.

### Find the other angle

Each stop also has two halves of a star. Catch it **before** the last rail joins. To try it at Bramble Mill, move right first. **Find star** focuses the guide on the star and **Find rail** returns to the track. Missed one? Choose **Replay for star** at the station.

Stars appear on the locomotive. All six stars and all six deliveries unlock **Night Mail**. Open **My route** from the title or pause menu to visit any unlocked station. After six deliveries, **Shuffle the route** changes the angles without losing stars. **Catch again** repeats a star for fun.

| Control | Action |
| --- | --- |
| Drag, arrow keys or WASD | Move your viewpoint |
| Space, Enter or a tap on the check | Confirm an alignment |
| H / V | Toggle the direction hint / inspect from the side |
| P or Escape | Pause or leave the current view |
| M / R | Toggle sound / reset your camera center |
| Tab, then Enter or Space | Operate a focused button |

### Take home a postcard

At a station open **Postcard → Frame a postcard**. Drag to change the view. Use **Moment** to wind back through the ride and **Zoom** for a close-up. Try the letter at Bramble Mill or a pair of whales at Northlight Beacon. **Use view** updates your photo in memory. With head controls already running, a lean frames the shot and a blink can select it when hold mode is off.

**My route → Photos** keeps the latest photo from each stop with the stamps it had then. **View travel pass** prints all six views after the last delivery. Only **Save PNG** downloads a picture. Save favorites before reloading, which clears the album, progress and settings.

## Play with SmartSpectra

Live play needs a compatible desktop, a webcam, internet and a [Presage developer key](https://physiology.presagetech.com/) with credits and access to `FACE_LANDMARKS` and `BLINKING`. Use your own key only on your own computer. No key is bundled. Check the [desktop guide](docs/DESKTOP.md) for camera choice, system requirements and shutdown.

**Apple silicon Mac** — Double-click `Play on Mac.command` for Safari or `Play in Chrome.command` for Chrome inside the extracted folder. First use may install a local copy of Node.js and the pinned packages. Keep Terminal open.

**Command line** — From the extracted project, use Node.js 24 with npm.

```sh
npm ci
npm run build
npm start
```

Open the printed loopback URL. Choose **Play with camera**. The animated control guide is an illustration. Read the notice and start only if you’re 18 or older and agree to capture. Sit comfortably, alone in frame. Once centered, Pip follows your movement and waves back at a blink. The first puzzle starts automatically. Blink freely while searching. The train only moves after the last aligned rail has been joined.

To reproduce the demo, choose **Check camera** first. This only checks device availability. Leave **One switch** off and choose **Hold to join instead of blinking** and **Sideways only for limited movement**. Lean right for the star at Bramble Mill and left for the bridge. When the ring turns green, hold still for 1.15 seconds.

At a station the next train leaves automatically after seven seconds of good tracking. Outside One switch, center yourself briefly, then lean left to inspect the solution or right to leave early. In a camera replay, move sideways to turn the view and hold right at the end for two seconds to return. **Stop camera** returns control to your hands. Press Control+C in Terminal to quit the server.

### Make the trip comfortable

- **Fit my reach with Pip** learns gentle movement in each direction independently before play. You can skip it. If vertical travel is hard to pick up, the game switches to sideways play.
- **Sideways only** puts each target on a separate horizontal position and supplies the height. **Hold to join** accepts a 1.15 second alignment with no timed blink.
- **Easy alignment** stops drift, widens targets and shows the direction. **Reduce motion** skips the automatic swing and slows scenery. The game also reads the browser’s reduced-motion preference on startup.
- Alignment uses a shape, a check mark, a text prompt and a chime. Signals can be noisy. Change sensitivity, recenter or switch to manual controls without losing deliveries.

The route is a visual puzzle. Camera setup, consent, optional downloads and some menus still need a conventional input device.

## How it works

![The same two rails seen along a single sight line, from the side with the measured gap visible, and after the islands join.](docs/triptych.jpg)

The desktop SDK supplies the position of the eye corners and blink events. The game uses those corners to move a virtual eye behind the display. It does not track gaze. Each island is separately scaled about a chosen line of sight. An accepted blink collapses the separation in 3D. [The short derivation](docs/TECHNIQUE.md) shows why even the far rail and the top of a marker agree at once.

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

## Check the integration

After `npm ci`, run the tests without a key or webcam.

```sh
npm run test:journey
npm test
```

The [three complete signal tests](tests/journey-wire.test.cjs) encode synthetic 478-point samples with Presage’s actual protobuf encoder and pass them through the decoder, adapter and game. One journey alternates the SDK’s blink flag and lid geometry. Another uses a fitted sideways range and dwell. The third uses One switch with blink events and a stationary simulated head. All three must reject off-target input, recover after losing the face, collect every star and complete ten joins. [Timing tests](tests/gesture-timing.test.cjs) compare delayed blinks and held matches across seven display rates with simulated sensor jitter. Other tests cover the 3D projection, animation, tutorial, local event stream, recorder, photo studio and cleanup. The loopback tests need an available local port.

Synthetic tests can verify control logic. They cannot verify a particular camera, account or room. For a live check, see [the sensor checklist](docs/SENSING.md#verification) and [the recorder guide](docs/RECORDING.md). To work on the game, run `npm run dev` for automatic rebuilds, `npm start` in another terminal, then refresh after changes.

## Consent and data

Manual play is offline. Live play starts only after explicit consent. The game relays normalized movement, blink events and status on the same computer. It never writes raw camera footage, landmarks or the key to a file. Tracking pauses on poor data. Hiding the tab, reaching the last delivery or stopping the session shuts capture down. There are also time limits. Pause menus leave the camera running and show a stop control.

Presage authenticates and meters usage online. Optional SDK telemetry and accumulated output are disabled. The game requests no AI insights. The optional recorder retains a gameplay clip with a motion dot, blink activity, action labels and optional game sound in tab memory until discarded or reloaded. In-memory chapter markers allow the player to review key moments. It excludes webcam imagery, microphone and desktop. Manage saved and shared copies separately. Read [the full data notes](docs/SENSING.md#consent-and-data-handling) and [Presage’s privacy policy](https://api.physiology.presagetech.com/privacypolicy).

The separate [interactive replay](docs/REPLAY.md) uses only rounded in-game dot positions digitized from the public demo. No visitor recordings are collected. The public video, captions and visible cursor samples stay published until removed. Downloads and copies may persist.

## Credits

Skyfold Express is an original project for the [Presage SmartSpectra SDK Challenge, Round Two](https://dev.to/challenges/presage-2026-12-09). OpenAI Codex and its coding agents contributed extensively to the concept, design, code, procedural 3D models, writing and testing. OpenAI image generation made the three sky paintings. OpenAI Sound made the instrumental music and sound effects. No generative model is needed to play.

The game uses [Three.js](https://threejs.org/) ([MIT notice](docs/THREE.txt)), [SmartSpectra for Node.js](https://github.com/Presage-Security/SmartSpectra/tree/main/nodejs) under Presage’s terms, and [esbuild](https://esbuild.github.io/). [Alfa Slab One](docs/alfa-slab-one.txt), [Fraunces](docs/fraunces.txt), [Nunito](docs/nunito.txt) and [Barlow Condensed](docs/barlow-condensed.txt) are supplied through [Fontsource](https://fontsource.org/) under their respective SIL Open Font Licenses. The offline build includes the bundled library and font notices.
