# One lean, two railways

[Run the comparison](https://kudala-bharani.github.io/skyfold-express/replay/) · [Watch the source moment](https://kudala-bharani.github.io/skyfold-express/#pier) · [Read the simulation](../replay/comparison.js)

At Bellflower Pier the star is below the center of the control map and the bridge is above it. In the [live SmartSpectra take](https://kudala-bharani.github.io/skyfold-express/live.mp4), the controller dot barely changes height. Can those particular movements solve this puzzle if the player has to aim vertically as well?

## Try it

Choose **Replay both** or scrub to a moment. The small maps show the horizontal and vertical positions of each filtered control, the star and the ring. The pointer on the right follows the height of a curved path through the targets.

Choose **Take control** for a fresh puzzle. Slide left to the star and leave the slider there for a little over a second. Then move right to the ring. For the other train, expand **Add up and down movement**. Put the horizontal slider near 60% right and the vertical slider near 50% up. The two-axis train can cross too. Both sliders accept the arrow keys.

## One recorded input, two outcomes

In the public video, the first frame showing the second star as collected is at about 32.83 seconds. The first frame showing that the second rail has joined is at about 37.06 seconds. The ticket credits a hold for each action. The visible controller dot was enough to reproduce the two decisions in Sideways only.

| Bellflower Pier | Star caught | Rail selected |
| --- | ---: | ---: |
| Original live film, action labels | 32.83 s | 37.06 s |
| Reconstructed input, Sideways only | 32.80 s | 37.03 s |
| Same input, two axes | No | No |

The times refer to the original film clock. They are rounded to hundredths so it is easy to find the frames. A difference of a frame or two is expected. This comparison cannot establish SDK latency.

## Reproduce it

1. The [recorder](../src/recorder.js) draws a dot centered on pixel (394, 666) when the control is neutral. Its range is 27 pixels in each direction. The [reader](../tools/read-ticket.cjs) examines only that corner of the published game ticket. It finds the center of the red pixels in the nearest frame every 0.1 seconds, from 29.0 through 44.5 seconds, and rounds the offsets to whole pixels. The 156 [coordinate pairs](../replay/dots.json) span 38 pixels horizontally and two vertically. They describe the in-game control after calibration and sensitivity adjustments. They contain no webcam frames, landmarks, blink records, key or private log.
2. Both views interpolate those offsets at 60 steps per second and feed them into the same [Journey](../src/journey.js) used by the game. Each starts at Bellflower Pier, with the normal target widths, the same smoothing and a 1.15-second dwell. Each step is treated as a new control reading. No sensor or network connection is opened. No catch or join is scheduled.
3. The changed option is [Sideways only](../src/geometry.js). It assigns the targets distinct horizontal positions, preserves their original heights and supplies the height along a smooth path. At this stop the star is on the left and the rail is on the right. It changes target spacing as well as the height control.
4. The two scenes use the [actual 3D renderer](../src/world.js). The maps and textual outcomes keep working without WebGL 2. A reduced-motion preference changes the camera transition after a decision. Scrubbing backward rebuilds the simulation from the first sample.

After installing the pinned dependencies with Node.js 24 and `npm ci`, run the comparison checks and build the standalone page.

```sh
node --test tests/comparison.test.cjs
npm run build:replay
```

Open `.work/replay/index.html`. The replay runs offline. On the hosted site, the navigation also links to the original film and full game.

To repeat extraction, save a local copy of the original **game** MP4 linked above and use FFmpeg on your path. This is optional. The reader writes to standard output.

```sh
node tools/read-ticket.cjs /path/to/live.mp4 > .work/recovered.json
node -e "require('node:assert/strict').deepEqual(require('./.work/recovered.json'),require('./replay/dots.json'))"
```

Video decoders can round colors and frame times differently. If a pixel near a threshold differs, compare the positions and the resulting decisions. The two timings in the test are checks against visible action labels, never instructions to the game.

## Limits

This is a reconstruction from one player’s public recording. No usability study was conducted. The ticket is a small, compressed display of a processed control, and we do not have the original sample times or face data. A player using two axes could move differently. The test asks only what this recorded movement does under the two mappings. It says nothing about the percentage of people who could use either mode.

**Take control** is manual. The page sends no movement to a server, writes no progress to storage and never asks for a camera, microphone or key. The public film and the digitized positions remain in the project until removed by the publisher. Copies outside the project are controlled by their recipients.
