#!/bin/zsh
# Removes the Arc-style layout and undoes its settings. Quit Zen first.
set -euo pipefail
HERE=${0:A:h}
source "$HERE/common.sh"
find_profile
CHROME="$PROFILE/chrome"
BK="$PROFILE/arc-layout-backup"
[[ -d "$BK" ]] || die "No install found in this profile."

for f in $(our_files); do
  rm -f "$CHROME/$f"
  if [[ -f "$BK/chrome/$f" ]]; then cp -p "$BK/chrome/$f" "$CHROME/$f"; fi
done
rmdir "$CHROME/JS" "$CHROME/utils" "$CHROME" 2>/dev/null || true
/usr/bin/python3 -I "$HERE/prefs.py" revert "$PROFILE/prefs.js" "$BK/prefs-state.json"

# The loader in Zen.app is left alone if it is not ours.
for f in config.js defaults/pref/config-prefs.js; do
  if cmp -s "$RES/$f" "$LOADER/program/$f"; then rm -f "$RES/$f"; fi
done
rm -rf "$CACHE"
mv "$BK" "$BK-removed-$(date +%Y%m%d-%H%M%S)"
echo "Removed."
