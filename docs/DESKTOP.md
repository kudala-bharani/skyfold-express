# Playing Skyfold Express on a desktop

Open `dist/index.html` directly for manual play. The file is self-contained. Camera controls use a small server on your own computer and require a [Presage key](https://physiology.presagetech.com/) with access to face landmarks and blinking. Check your credits before starting. The game does not purchase credits.

## On an Apple silicon Mac

1. Keep the full project folder together and double-click **Play on Mac.command**. The launcher uses an existing compatible Node.js installation or downloads a checksum-verified copy of Node.js 24.14.0 into `.runtime/`. Missing dependencies install locally from npm. The first launch may take a minute and requires internet access for these downloads.
2. The game opens in Safari. For Chrome, start with **Play in Chrome.command** instead. Keep the Terminal window open. The launcher prints a local address if you need to open the page yourself.
3. Choose **Play with camera** to see an illustrated practice example. It runs before any device opens. Start only if you are 18 or older, agree to the notice and are alone in the frame. Enter a key in the local prompt if needed. macOS might ask for camera access for the terminal running Node. Review the permission request before allowing capture.
4. Stop the camera in the game. Press Control+C in the terminal to shut down the server completely.

To check the installed SDK without opening a browser or starting a sensor, run `./Play\ on\ Mac.command --check` in the project folder.

## Other supported desktops

See the [official SmartSpectra Node guide](https://github.com/Presage-Security/SmartSpectra/blob/main/nodejs/README.md) for platform and camera support. The native packages support Apple silicon macOS, Windows x64, and Linux x64 or arm64 with glibc 2.35 or newer. Use a current Node.js 22 or 24 installation with npm. Node 24 is the tested version. Allow a few hundred megabytes for the platform packages. Run the following in a fresh project folder.

```sh
npm ci
npm run build
npm start
```

Open the printed address, normally http://127.0.0.1:4549. The Mac launcher uses an available port instead. Keep this server local and never forward the port or use a public tunnel.

### Choose a camera

In **Play with camera**, choose **Check camera** before entering a key. The server asks SmartSpectra for its list of devices. It sends the page a short availability result without device names or identifiers. The check uses no credits and opens no video stream. If a camera is missing, it retries for up to a minute while this panel stays visible.

For [iPhone Continuity Camera](https://support.apple.com/en-us/102546), lock the iPhone and position it sideways with its rear cameras facing you. If it is missing, connect it to the Mac by USB, tap **Trust** if prompted and lock it again. Check camera permissions for the terminal running the game.

The default startup uses the system’s default camera. To select a particular device, stop any existing game server with Control+C, then start with `npm run choose-camera` instead of `npm start`. On Apple silicon you can also run `./Play\ on\ Mac.command --choose-camera`. The terminal lists numbered names. Hardware identifiers stay in the local process. Enter the number or press Return to cancel. The game asks for consent separately before capture. If the selected device cannot be opened, reconnect it or restart and choose another device. The game never silently switches cameras.

### Enter a key locally

The local key prompt works without a configuration file. Alternatively, in zsh you can keep the key out of the browser and your command history by starting the server with a temporary environment variable.

```zsh
(
  read -rs 'PRESAGE_API_KEY?Presage key: '
  print
  export PRESAGE_API_KEY
  node server.cjs
)
```

Avoid recording keys, the terminal, notifications or private browser windows in a demo. Record only the game. Keep the signal indicator visible so viewers can connect an actual head movement or blink to the result.

## How the local bridge works

The only page served is `dist/index.html`. Browser camera and microphone access are disabled. The native SmartSpectra SDK opens the default or explicitly selected camera on the server computer after consent. Provider authentication and usage accounting still require a connection to Presage. The adapter disables optional SDK telemetry and accumulated output. Read the [Presage privacy guide](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy) and [terms](https://physiology.presagetech.com/tos).

The local bridge does not save video or sensor events. You can separately choose to [record gameplay](RECORDING.md) in the browser. It delivers short status messages, normalized horizontal and vertical movement, and blink events with their source and age. No raw camera frames, full face mesh or developer key go to the event stream. A key entered in the local page is used for that camera session. Hiding the tab before starting clears the key field and unchecks consent. Return to the game and confirm the choices again if you still want to proceed. An environment key remains configured until the server exits.

Only one camera session can be active. Stopping, hiding the tab, returning to the title, arriving at Northlight Beacon or closing the event connection requests shutdown. Pausing leaves the camera running. To avoid spending credits while reviewing a clip, use **Stop camera** before playback. The server limits a session to eight minutes. The sensor also stops after 30 seconds without reliable tracking. A stop request cancels a start still being read by the server and waits for any native cleanup.

**If shutdown cannot be confirmed**, quit the local game server with Control+C in its terminal and check the camera indicator. Check other camera applications if the light remains on. The tab blocks further capture after an unconfirmed stop. A native cleanup failure also blocks new camera sessions on that server, even after a page reload. Start a fresh server and open its printed address to use the camera again. Manual play remains available.

### First-run checks

| Symptom | What to try |
| --- | --- |
| I see “Open the desktop game” | A downloaded HTML file is in manual mode. Open the loopback address printed by the launcher. |
| The Mac launcher cannot run from Finder | Open Terminal in the extracted folder. Inspect the script, then use `zsh "Play on Mac.command"` if you trust it. |
| The SDK cannot open a camera | Close other camera applications, check the selected camera, and review the operating system permission for the terminal running Node. |
| No response after startup | Confirm that the key has credits and both metrics. Check your connection and face the camera with one person in frame. |
| Leaning does too little or goes the wrong way | Try **Fit my reach with Pip**, increase camera sensitivity or choose **Reverse camera direction**. |
| My browser cannot record | Play normally or try a current desktop browser that supports canvas capture and MediaRecorder. The game still works without a recorder. |

### Local endpoints

All writes use same-origin JSON POST requests with `X-Skyfold: 1`. The server verifies the origin, the loopback host and the body size. The client opens the event stream first and waits for it to connect before requesting capture.

| Route | Purpose |
| --- | --- |
| GET `/api/status` | Checks for the SDK and a key without starting capture. If `cleanupFailed` is true, camera use is unavailable until server restart. |
| POST `/api/camera-check` | Takes an empty JSON object. Reports device availability before a session without starting video or sending a key. |
| GET `/api/events` | EventSource channel for status, pose and blink events. |
| POST `/api/start` | Requires `consent: true` and a session key or server key. The response accepts the request. Wait for the ready event before playing. |
| POST `/api/recenter` | Send `{}` when tracking is ready. Returns 409 while unavailable or calibrating. |
| POST `/api/stop` | Send `{}` to stop. Calling stop again is safe. A native release failure returns 503 with `cleanupFailed: true` even on a later stop request. |

Run `node --test tests/server.test.cjs` for synthetic loopback tests. These tests do not establish live camera performance.
