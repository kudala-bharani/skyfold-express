# How the window follows you

Skyfold Express turns a webcam into a moving viewpoint. Lean a little to line up the rails, then blink naturally. The game decides whether the rails line up. The sensor only reports movement, blink events and camera status.

For setup and supported computers, see [Playing on a desktop](DESKTOP.md). Manual play needs no camera, account or network connection.

## A good first run

1. Put the camera at eye level. Sit alone in frame with soft light in front of you and your eyes visible.
2. The illustrated controls on the setup page use no camera input. Read the consent notice. Start only if you are 18 or older and agree. The camera belongs to the computer running the game server. You can [choose a device](DESKTOP.md#choose-a-camera) before starting.
3. Sit comfortably and face forward while the game learns your center. This usually takes a little over half a second of steady readings once tracking is available. There is no need to hold your eyes open.
4. Once tracking is ready, Pip follows your movement for 5.6 seconds. A blink here only triggers a greeting. The first stop then starts automatically. Follow the arrow with a small sideways lean, keeping your face toward the camera. The second stop adds vertical movement. Press **R** or use **Recenter** if you change your sitting position. If the dot moves in the opposite horizontal direction, choose **Reverse camera direction** in Settings.
5. Blink naturally when the check mark appears. If blinking is difficult or unreliable, use **Hold to join** for hands-free play. **Easy alignment** widens the targets, and higher sensitivity needs less head movement. You can switch to manual controls at any time.

The sensor has no physical ruler. It scales movement by the distance between your eyes in the image. Position, lighting, glasses, camera angle and frame rate can all affect tracking.

## Choose a target without steering

Choose **One switch** on the camera setup screen or in Settings. Pick a two- or four-second window. Pip handles the motion. The game visits the star and each open rail in turn. Blink on a green prompt to select. A spontaneous blink can also choose a target. Press Space or tap the sky to use a manual switch. During live play the next station opens automatically.

The [scanner](../src/scan.js) moves the virtual viewpoint to an actual puzzle target. During travel, it cannot spend a blink even when it passes over a different target. A selectable frame must be inside the advertised window **and** reach the intended ring through the ordinary geometry check. Blink events still go through the displayed-frame history, including the no-match frames. A late event from an eligible frame can select that frame’s target. Pausing, losing tracking or changing timing clears the window and its history.

The game continues to check live pose freshness in this mode. The movement dot still shows the control input, while the scan drives the puzzle. Saved dwell and sideways preferences are inactive. A match without a selection expires. **Reduce motion** replaces the sweep with discrete changes. A player who finds blink timing unreliable can turn One switch off and use **Hold to join**.

## Fit the reach of each direction

From **Play with camera** on the title screen, choose **Fit my reach with Pip** to add a brief setup before the greeting. Move gently in the direction shown for just under three seconds. Stop at a comfortable position. Choose **Skip setup** at any point.

[The fit](../src/reach.js) ignores the first 240 ms of each cue, then takes the largest movement supported by three consecutive pose callbacks. An isolated spike cannot set the range. The game scales the two sides separately, with a maximum gain of 5.4 before any sensitivity adjustment. Unreliable horizontal input leaves that direction at its default scale. If either vertical direction has too little movement, the route switches to **Sideways only**. Choosing that mode in advance skips the vertical cues.

A tracking interruption restarts just the current cue. **Clear fit** removes the gains. Stopping the camera clears them too. The sideways setting, like other game settings, stays until changed or reloaded.

At an arrival, the next stop starts after seven seconds of reliable tracking. After briefly returning to center, lean left to replay the solution or right to depart early. In the replay, use a gentle sideways lean to unfold the scene. Hold right at the end for two seconds to return. The head-controlled replay also ends after 26 seconds of good tracking. Manual controls are available throughout.

## From camera to game

[The native adapter](../server/sensor.cjs) uses the [SmartSpectra Node SDK](https://github.com/Presage-Security/SmartSpectra/blob/main/nodejs/README.md) 3.5.0 with `CameraSelection.default` or a locally chosen `CameraSelection.byId` and a 30 fps target. It requests just [face landmarks and blink detection](https://presagetech.com/docs/smartspectra-sdk/nodejs/metrics) in one session. There is no microphone input, gaze estimate, expression classifier, heart-rate measurement or health assessment.

The adapter decodes the SDK’s [protobuf metrics](https://presagetech.com/docs/smartspectra-sdk/data-types) with `@smartspectra/node-sdk/messages`. The [local server](../server.cjs) relays three kinds of event to the game.

| Event | Values | Meaning |
| --- | --- | --- |
| `status` | `state`, `message`, optional `cleanupFailed` | The player can see when to settle, when the camera is ready and how to recover tracking. A failed release requires quitting the local server. |
| `pose` | `x`, `y` | Both axes span −1 to +1. Positive means player’s right and up for a standard unmirrored camera. |
| `blink` | `source`, `ageMs` | `blink` means an SDK detection edge. `eyes` means a short closure and reopening measured from the SDK landmarks. Age estimates time since the SDK detection or the first measured lid closure, up to 300 ms. |

### Position and calibration

The midpoint of each pair of eye corners tracks the head. Unlike the moving lids, the corners stay relatively still when you blink. The adapter uses indices 33, 133, 362 and 263 from the [landmark map referenced by Presage](https://presagetech.com/docs/smartspectra-sdk/model-cards-and-limitations).

Calibration needs at least ten valid samples covering 550 ms or more. It checks how much the position and scale vary across that window and uses the median as the origin. At constant distance, full travel is 63% of the eye separation horizontally and 47% vertically. An adaptive filter responds quickly to larger motions while smoothing smaller ones. A narrow dead zone quiets movement at the center.

Recenter collects a fresh reference. A detector reset, another face, a missing face, a large change in image scale or a long interruption also clears the reference. Short interruptions can reuse the previous center. Each interruption disarms blink detection. During calibration only, a single short framing or lighting warning can preserve earlier good samples if they are separated by 130 ms or less. Losing the face or detecting a second face always clears them.

### Blink timing

- The native path looks for the first stable positive reading after two stable negative readings. A sustained positive produces a single edge.
- The second path compares two lid gaps per eye with each eye’s calibrated opening. It checks both eyes together, requires a recent open baseline, and waits for reopening within 275 ms. The second path can work when the binary signal misses a brief blink. Missing lid measurements do not count as a closure.
- The adapter merges samples in timestamp order and discards repeated observations. A 350 ms cooldown on both sample time and arrival time keeps either path from counting the same blink twice. Very close blinks can merge. No double blink is required.
- A validation warning or unstable head measurement pauses input. Delayed samples from before a return to valid tracking cannot trigger a new action. The adapter pauses after about 450 ms without fresh head data. A fresh blink signal cannot make an old head position usable. The adapter stops capture after 30 seconds without reliable tracking. The server limits each session to eight minutes.
- The browser waits for both a ready status and a valid pose. A gap over 175 ms invalidates the displayed match and pauses controls, including automatic departures and replay holds. If the head stream remains quiet, the separate [transport check](../src/live.js) reports an interruption after 650 ms. Actions resume only with new data. The browser never starts a new camera session on its own.

The game looks back at the displayed alignment at the estimated SDK detection time, or the first measured closure for the lid fallback. [See timing and replay](TECHNIQUE.md#a-blink-can-arrive-late). A latch freezes the target and uses a wider release radius to resist jitter. **Hold to join** ignores blinks for puzzle actions and needs 1.15 seconds in alignment. Loss of tracking cancels the hold. A return to manual play after a camera stop requires fresh movement before automatic dwell can work.

These thresholds are input design choices. The age estimate uses sample timestamps and relative queue delay. It does not measure the camera’s complete end-to-end latency.

## Consent and data handling

- Capture starts only after the local consent flow. The game never opens the camera in manual mode. Stopping or closing the local event stream requests shutdown. During shutdown, late readings are ignored while the SDK drains and releases its native workers. If the game cannot confirm release, quit the local server and check the camera indicator before restarting.
- The SDK processes camera frames on your computer. The game never writes camera footage, raw landmarks or API keys to disk. The optional gameplay clip described below can include a visual history of your actions. The adapter uses a brief in-memory calibration window and keeps its center and movement state during play. The browser holds a short alignment buffer, a blink counter, the latest control position and optional per-direction gains. It clears live control state on stop. Solved track geometry and the activation method remain for the stop’s replay. Stamps, settings, stars and the latest illustrated photo per station remain in tab memory until reload. A photo stores only rendered game art and the progress needed for its postmark. The local event stream contains no raw face mesh, video, key or provider error text.
- The SDK needs internet access to [authenticate and report usage](https://presagetech.com/docs/smartspectra-sdk/nodejs/migration-guide), including short sessions. Check your plan, credits and access to both requested metrics before starting. The game never purchases credits.
- Optional SDK telemetry and accumulated output are disabled. The game does not call an AI insights endpoint or send frames to a generative model. Presage describes [automatic snapshots for certain vital signs](https://github.com/Presage-Security/SmartSpectra/blob/main/docs/llm-insights/index.md). This game requests no pulse, breathing or heart-rate variability measurements. Presage controls its own account and service logs under its [privacy policy](https://api.physiology.presagetech.com/privacypolicy). See the [SDK telemetry guide](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy).
- **Stop camera** ends capture. Hiding the tab, ending the connection, returning to the title or arriving at the final stop also initiates shutdown. A pause or clip review can still use credits until you stop.
- [Gameplay recording](RECORDING.md) is a separate opt-in. A clip can show the movement dot, blink activity, status and actions with optional game sound. It excludes your face, microphone, key and desktop. The review controls retain only the first time of each labeled milestone in addition to the clip. Discard or reload to remove the in-memory clip and these bookmarks. Postcards and travel passes show the game artwork and progress. Delete downloaded copies on your device and manage any uploads separately. To manage provider-side records, use the contact details in Presage’s privacy policy, including support@presagetech.com. The game cannot erase records held by Presage.

The separate [Bellflower replay](REPLAY.md) runs from whole-pixel game cursor positions visible in the public film. These positions and the published demo remain public until the publisher removes them. Other copies may persist. The comparison uses no camera and stores no visitor input.

## Verification

Run `node --test tests/sensor.test.cjs` from the project directory. With dependencies installed, the [extended regression test](../tests/sensor.test.cjs) uses the actual Presage protobuf library to encode and decode 14,400 synthetic 478-point frames. It varies timing, adds landmark noise and repeats 4,800 packets. Each of the 150 programmed blinks must fire exactly once on the expected frame, alternating between the binary signal and lid geometry. These checks never open a camera. They cannot verify physical tracking, device permissions, account access or available credits.

[Timing checks](../tests/gesture-timing.test.cjs) also exercise a simulated 25 Hz sensor with jitter and dropped readings at 12, 15, 24, 30, 60, 120 and 240 display frames per second. A stall or a very low frame rate can still cause missed blinks. Try a smaller game window or **Hold to join**.

For three full simulated journeys through the SDK’s message format, run `npm run test:journey`. See the [wire-format tests](../tests/journey-wire.test.cjs).

For a live check, confirm horizontal and vertical movement separately. Try one ordinary blink with aligned rails, then another away from alignment. Watch for a single response per blink. Move out of frame, verify that tracking pauses, and return to a comfortable position for recalibration. Stop and verify that the camera indicator turns off. See [Presage’s measurement guide](https://presagetech.com/docs/smartspectra-sdk/measurement-quality) for framing and lighting advice.
