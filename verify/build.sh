#!/bin/sh
# Builds the circuit check. On a Mac without the full Xcode app, see no-metal/xcrun.
set -e
cd "$(dirname "$0")"
if [ "$(uname)" = Darwin ] && ! /usr/bin/xcrun -f metal >/dev/null 2>&1; then
  PATH="$PWD/no-metal:$PATH"
fi
exec cargo build --release --locked "$@"
