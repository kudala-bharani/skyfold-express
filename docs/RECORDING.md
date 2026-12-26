# Record a live crossing

The optional recorder makes a video of the 3D railway. It's silent by default. You can include the game's own music and effects. A ticket below the scene shows how your movements affect the track. The clip includes your head movement and blink activity. Review it before sharing.

A wide game window, close to 16:9, gives the train more room in the video. A tall window leaves space at the sides. Set the window size before starting a take. The game always preserves the full view.

## A short first take

1. Follow the [desktop setup](DESKTOP.md), read the [sensor notes](SENSING.md) and choose **Play with camera** on the title screen. Check the key’s available credits. Both capture and recording are optional.
2. Open **Record a crossing from the start**. Select **Start recording after setup, as soon as Pip is ready**. You can include game audio. Leave **Hold to join** unchecked for a blink demonstration. If you agree to the camera notice, select the consent box and **Start camera & record**. The key screen, calibration and optional reach setup stay out of the video. **REC pending** can be canceled. Recording begins on the first ready gameplay frame.
3. During the greeting, lean a little each way and blink to greet Pip. When the first puzzle appears, try a blink while centered. The count can rise with no change to the track. Then lean gently to the left. The movement dot follows your controls as the two brass arcs slide together.
4. Find the position where the arcs make a ring with a check mark. Blink naturally on the green check in the game. The recording adds its own ticket for viewers. Let the viewer see the flash, the fold and the train crossing in one take.
5. At the arrival, return to center, then lean left to enter **See the trick**. Centering here shows the gap and the scale. Lean right to close the gap. Keep the **Replay** label in view so viewers can distinguish inspection from play.
6. Choose **Stop camera** to end both capture and recording. During recording this control shows a crossed-out camera. The red square ends just the recording. A camera still on during review continues to use credits. Allow a few seconds for encoding. In **Review your crossing**, check the audio label, play it back and choose **Save MP4** or **Save WEBM** to keep a local copy.

When playback is ready, choose a milestone such as **Blink join**, **Hold join** or **Crossing** to pause around that moment. The buttons depend on what happened during the take and what the browser can seek to. Play the surrounding seconds to judge timing. At 90 seconds recording ends automatically. If your camera is active, the journey continues. Select **Review recording** when you’re ready. The camera stays on until you stop it or a shutdown condition applies.

If you prefer to start later, leave the recording option off during setup. With tracking active, choose **Record a crossing**, optionally check **Include game music and sound effects**, then choose **Start recording**.

If the game uses dwell or a key, the ticket names that action. A blink elsewhere in the scene can increment the count without joining the rails. For a demo of blink controls, look for **Blink joined rail** in the saved clip. To make another take, save any clip you want to keep, then choose **Discard clip** to clear the copy in this tab.

For another take of the first bridge, save the original, discard the in-tab copy and return to the title screen. Choose **Play with camera**, expand **Record a crossing from the start** and check **Start recording after setup**. On an unfinished route, **Retake Bramble Mill** takes you back to the first bridge without removing stamps or stars. Arriving updates that station’s photo. Save any favorite picture first. The original route starts at the mill when all six stops are complete. If you already shuffled the route, stop the camera and open the printed local address in a fresh tab for the original puzzle.

For a second take at **Bellflower Pier**, try aligning the two gold star halves before you join the rail. Look for **Star aligned** and follow the ticket prompt. The star flies to the cab, leaving the rail puzzle in view. This shows both axes of movement and two different actions in one crossing.

## Show a blink without steering

In **Play with camera**, select **One switch → 4 seconds**. Choose **Record a crossing from the start** and the recording checkbox. Review the consent notice before starting. Stay centered and let Pip steer.

After the greeting, the ticket reads **SCANNING**. A blink between choices can register without selecting anything. Wait for the green prompt, then blink once to catch the star. The next green prompt offers a rail. Blink to join it, let the train cross and choose **Stop camera**. Natural blinks can select too. If a target passes, wait for it to come around again.

The ticket reads **One switch · blinks**. The dot continues to show head position. A shrinking bar shows the remaining opportunity to blink. Check for **Blink joined rail** with **SDK BLINK** or **LID MOVEMENT** as the source. A manual press is labeled separately.

## Reading the ticket

- The dot shows how your head movement maps to horizontal and vertical controls. The lines cross at the center. The game does not estimate where you're looking.
- The count covers the sensor session, so it can start above zero. The eye icon flashes on each new event. **SDK blink** means the SDK's blink signal fired. **Lid movement** means the game detected a closure and reopening from the SDK's eye landmarks. When a blink triggers a join, look on the right for **SDK BLINK** or **LID MOVEMENT** above **Blink joined rail**. Those labels stay paired while the count continues to update.
- During the greeting, **Pip blinked back** means your blink triggered Pip’s response. **Blink off target** means the game did not find an eligible match for the blink. When the view swings around, **Original gap** gives the distance in train lengths before the islands meet.
- **Replay** marks an inspection of a solved track. **Photo replay** marks the postcard studio. Neither represents a new solution.
- An interruption replaces the position dot with a cross and holds the last count. The ticket shows a brief recovery notice when input returns.
- The right edge names the game action. **Star aligned** marks a bonus opportunity. **Star caught** confirms collection. **Key caught star** and **Key joined rail** indicate a manual button or key press, even if an unrelated blink also occurred.

## What's in the file

The recorder draws the railway and ticket before it starts the video. It recreates the brass arcs, dashes, stars and check marks from their positions in the game while you're aligning a target. These marks disappear during a fold, a pause or a tracking interruption.

The clip excludes the camera image, microphone, desktop audio, browser controls, key prompt and other windows. Only approved station names and game labels appear. The recorder keeps encoded chunks in memory and never uploads them. It also saves the first timestamp for each kind of milestone for the in-tab review controls. It ignores action labels carried over from before a take, and omits markers too close to the end. These bookmarks are not embedded in the downloaded video. Discarding or reloading releases the local clip and its markers. The SDK's normal connection for authentication and usage accounting remains separate.

The optional audio track comes directly from the game's [Web Audio output](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/createMediaStreamDestination). The sound choice is available when game audio is on and the browser supports this output. The recording follows the game's volume, including mute. If a browser cannot start encoding game audio, the recorder tries silent video. Review shows **Game audio included** when an audio track was attached, or **Silent video** otherwise. Each new recording starts with sound unchecked.

Clips are 1280 × 720, target 30 frames per second and stop automatically after 90 seconds or when the sensor ends. The image fits without cropping. Actual frame rate and file size depend on the browser and computer. The recorder tries MP4 first, then WebM. A browser can support playback of a format without supporting capture.

If recording is unavailable, check the browser's [canvas capture](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/captureStream) and [MediaRecorder format support](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static). A shorter clip or a smaller game window can reduce resource use.

## Verification

Run `node --test tests/recorder.test.cjs tests/screening.test.cjs tests/last-mile.test.cjs` for a synthetic check of the first frame, marker positions, input labels, audio opt-in, encoder fallback, cleanup and time limit. These tests use a simulated canvas, audio graph and encoder. To verify a live take, play back the saved file from the beginning. Check the opening image, moving dot, blink source, alignment marks, action label and ending. If you included game audio, listen for the chime at alignment and the departure cue. Keep the key, camera image and actual desktop out of any additional screen recording.
