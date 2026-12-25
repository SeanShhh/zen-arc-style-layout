#!/bin/zsh
# Installs the Arc-style layout. Quit Zen first. Safe to run again to update.
set -euo pipefail
HERE=${0:A:h}
source "$HERE/common.sh"
find_profile
CHROME="$PROFILE/chrome"
BK="$PROFILE/arc-layout-backup"

install_loader

# First install only: keep any file of yours that is about to be replaced.
if [[ ! -d "$BK" ]]; then
  mkdir -p "$BK/chrome"
  cp -p "$PROFILE/prefs.js" "$BK/prefs.js"
  for f in $(our_files); do
    if [[ -f "$CHROME/$f" ]]; then
      mkdir -p "$BK/chrome/${f:h}"
      cp -p "$CHROME/$f" "$BK/chrome/$f"
      echo "Replacing your $f (saved in $BK)"
    fi
  done
fi

for f in $(our_files); do
  mkdir -p "$CHROME/${f:h}"
  cp "$(source_of $f)" "$CHROME/$f"
done
/usr/bin/python3 -I "$HERE/prefs.py" apply "$PROFILE/prefs.js" "$BK/prefs-state.json"
rm -rf "$CACHE"
echo "Done. Open Zen."
