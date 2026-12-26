#!/bin/zsh
set -eu
cd "${0:A:h}"
export SKYFOLD_BROWSER=chrome
exec "./Play on Mac.command" "$@"
