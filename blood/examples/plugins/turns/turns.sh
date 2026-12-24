#!/bin/sh
# One script for the whole plugin; the manifest gives it a verb.
# aimux makes the state directory before it runs a hook or a readout.
set -eu
turns="$AIMUX_PLUGIN_STATE_DIR/turns"

case "$1" in
note)
  # A hook: the event comes on stdin, as one line of JSON.
  tab=$(sed -n 's/.*"tabId":"\([^"]*\)".*/\1/p')
  echo "$(date '+%Y-%m-%d %H:%M') $tab" >>"$turns"
  ;;
today)
  # A readout: its first line goes into the status bar.
  n=$(grep -c "^$(date '+%Y-%m-%d') " "$turns" 2>/dev/null || true)
  echo "${n:-0} turns today"
  ;;
latest)
  # The same for a panel, with all its lines. The settings are one JSON object.
  limit=$(printf '%s' "$AIMUX_PLUGIN_CONFIG" | sed -n 's/.*"limit":\([0-9]*\).*/\1/p')
  tail -n "${limit:-10}" "$turns" 2>/dev/null || echo "none yet"
  ;;
clear)
  rm -f "$turns"
  ;;
esac
