# The bridge that only exists from your seat

![One crossing from three angles, with a brass gauge across the open gap.](triptych.jpg)

At Bramble Mill, line up the brass arcs. From the front, check that the sleepers and the far rail also line up. Open **Side view**. The ends are still 3.7 engine lengths apart. Return to the front and confirm the ring. Now the train can really cross.

## One gap

Imagine an unbroken railway. Mark a point `P` on the boundary between two pieces, then duplicate it so each piece owns a copy. Let `C` be the eye position where we want the copies to appear joined.

Any point along the same ray from `C` appears at the same pixel. So one way to hide the gap is to scale a whole island about `C`. This makes *every* pair of matching points line up, including both rails and the top of the brass ring. A small movement away from `C` exposes the difference in depth.

The view works like a window. The virtual eye translates behind it, and the camera frustum shifts so the window stays put. A [Three.js view offset](../src/lens.js) implements that shift. With a camera, the input is the translation of the eye corners relative to the neutral pose. The player can keep looking at the screen.

## Three gaps, in any order

If we simply rotated or rescaled the last island, the next seam could spoil an earlier one. Instead, [each piece](../src/geometry.js) stores a positive scalar `w` and a vector `U`. These map an original point `P` to world space.

```text
A = (P + U) / w
```

For a seam whose solution is `C`, choose a signed separation `h`. Move across that seam by adding `h` to the denominator and `h C` to the numerator. The two copies of the same point now have these offsets from the eye.

```text
A − C = (P + U − w C) / w
B − C = (P + U − w C) / (w + h)
```

The numerators are identical. Positive denominators give the same ray, with different distances along it. The factors in the shipped layouts keep both denominators positive. We subtract half the total increments from the beginning of the chain to keep the scene centered.

Every seam has its own `C` and `h`. We accumulate the increments from left to right. Changing one gap preserves the relation across all the others. During a successful fold only that seam’s `h` approaches zero. Its two transforms become identical. After the last join every piece has unit scale and zero translation. The train travels along the original intact railway.

## A blink can arrive late

A person blinks when a ring *looks* closed. The corresponding event can arrive after they have started to move.

1. Every active alignment frame adds a timestamp, target index and virtual sight line to a short buffer. Frames off target have an explicit empty index.
2. [The adapter](../server/sensor.cjs) estimates age from the sample series and relative delivery lag. For the SDK flag it uses the first stable detection’s [update timestamp](https://presagetech.com/docs/smartspectra-sdk/data-types). For a confirmed lid movement it uses the first measured closure. These are estimates, and a detection update may follow the physical start of a blink.
3. [Journey](../src/journey.js) checks the most recent displayed state at the estimated time. If a drifting rail was latched, that rail uses its previous sight line. A blink in empty space stays harmless even if a rail is aligned at delivery.
4. A pause, a tracking interruption, a new phase or a change of control invalidates that history.

The display buffer covers at most 450 ms of active samples and holds at most 256 entries. A blink can look back up to 300 ms. The game permits 5 ms of timestamp tolerance and requires a matching frame within 115 ms. These bounds prevent an old event from being carried forward indefinitely. They do not guarantee an exact measure of sensor latency.

## What the camera does next

While alignment is active, the same eye translation determines what the player sees and which target can open. During a crossing, the camera follows a curved path around the train. A small, bounded offset responds to the current lean. Interpolating angle and distance separately keeps the lens from cutting through the carriage on tight turns. Reduced motion takes a steadier route and preserves train position if switched during a ride.

At a catch, the two [brass wings](../src/badge.js) move with the star and fold as it flies toward the cab. During a join, the [threads](../src/firelight.js) start and end at the two real rail ends throughout the fold. Even the middle pieces of a three-gap puzzle keep their own transforms.

The [postcard studio](../src/darkroom.js) reconstructs the train pose and story animation at the selected moment. It does not store a film of the journey. A live lean can move that camera too. A blink only selects a composition in memory. Downloading a PNG takes a separate action.

## Show the trick

**See the trick** uses the solved gap order and a copy of the island parameters. [Replay](../src/illusion.js) reconstructs the matching view, turns to the side and folds the islands again. It needs no saved camera frames or head trajectory. For multiple gaps, choose **Next gap** to inspect the others.

[The brass gauge](../src/gauge.js) takes the distance between the two copies of the track center in 3D. One long division equals the length of the original engine from bumper to pilot, 3.697 world units. Each shorter tick is a quarter or half of that distance. Each mark is projected separately, so perspective can give them different widths on screen. The number is a comparison inside the model, never a physical measurement of the player.

## Check the claim

```sh
node --test tests/geometry.test.cjs tests/projection.test.cjs
npm run test:journey
```

The first command checks projections of several points on each seam across open and closed combinations, a real Three.js camera, the engine’s measured bounds, the scale markings and the replay. The second feeds synthetic signals through the SDK message codec and sensor logic to complete the entire journey twice. Neither uses a real camera.
