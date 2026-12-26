#!/bin/zsh
set -eu
cd "${0:A:h}"

print "Skyfold Express  ·  SmartSpectra edition"
print "Your camera stays off until you choose camera controls and consent."
if [[ "$(/usr/bin/uname -m)" != arm64 ]]; then
  print "The Mac camera SDK needs Apple silicon. Open dist/index.html for manual play."
  exit 1
fi
if [[ ! -f package-lock.json || ! -f server.cjs ]]; then
  print "Open the launcher inside the complete Skyfold Express folder."
  exit 1
fi

# Only the local game process needs the key. Do not expose it to installers.
skyfold_session_key="${PRESAGE_API_KEY:-}"
unset PRESAGE_API_KEY
runtime="$PWD/.runtime"
export PATH="$runtime/node/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export npm_config_cache="$runtime/npm-cache" npm_config_update_notifier=false
if ! (command -v npm >/dev/null && node -e 'process.exit(process.arch==="arm64" && Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)') 2>/dev/null; then
  print "Preparing local Node.js 24.14.0 from nodejs.org. Nothing is installed system-wide."
  mkdir -p "$runtime"
  archive="$(/usr/bin/mktemp "$runtime/node.XXXXXXXX")"
  trap '/bin/rm -f "$archive"' EXIT
  /usr/bin/curl -fsSL --proto '=https' --proto-redir '=https' --retry 2 https://nodejs.org/dist/v24.14.0/node-v24.14.0-darwin-arm64.tar.gz -o "$archive"
  expected=a1a54f46a750d2523d628d924aab61758a51c9dad3e0238beb14141be9615dd3
  if [[ "$(/usr/bin/shasum -a 256 "$archive" | /usr/bin/cut -f1 -d' ')" != "$expected" ]]; then
    print "The Node.js download failed its integrity check. Stopping."
    exit 1
  fi
  mkdir -p "$runtime/node"
  /usr/bin/tar -xzf "$archive" --strip-components=1 -C "$runtime/node" --exclude='*/include/*'
  /bin/rm -f "$archive"
  trap - EXIT
  rehash
fi

skyfold_check_sdk() {
  node -e '
    const installed = require("./node_modules/@smartspectra/node-sdk/package.json").version;
    const pinned = require("./package.json").dependencies["@smartspectra/node-sdk"];
    if (installed !== pinned) throw new Error("Unexpected SmartSpectra version.");
    const api = require("@smartspectra/node-sdk");
    if (!api.MetricType.FACE_LANDMARKS || !api.MetricType.BLINKING) throw new Error("Missing camera metrics.");
  '
}
skyfold_check_build_tools() {
  [[ -s dist/index.html || "${1:-}" == --check ]] || node -e 'require("esbuild");require.resolve("three")'
}
if ! skyfold_check_sdk 2>/dev/null || ! skyfold_check_build_tools "${1:-}" 2>/dev/null; then
  print "Installing the pinned Skyfold Express packages in this folder."
  if [[ -d node_modules ]]; then
    npm install --no-save --package-lock=true --include=dev --no-audit --no-fund
  else
    npm ci --include=dev --no-audit --no-fund
  fi
  skyfold_check_sdk
fi
if [[ "${1:-}" == --check ]]; then
  print "SmartSpectra is available. No camera was opened."
  exit 0
fi
if [[ ! -s dist/index.html ]]; then
  print "Building the game for the first launch."
  npm run build
fi
print "Keep this window open to play. Press Control+C here to quit."
if [[ -n "$skyfold_session_key" ]]; then export PRESAGE_API_KEY="$skyfold_session_key"; fi
export SKYFOLD_OPEN=1 PORT=0
if [[ "${1:-}" == --choose-camera ]]; then exec node server.cjs --choose-camera; fi
exec node server.cjs
