# Shared by install.sh, uninstall.sh and reinstall-loader.sh.
APP=${ZEN_APP:-/Applications/Zen.app}
RES="$APP/Contents/Resources"
LOADER="$HERE/vendor/fx-autoconfig"

die() { echo "$1" >&2; exit 1; }

pgrep -x zen >/dev/null && die "Zen is still running. Quit it (Cmd+Q) and run this again."
[[ -d "$RES" ]] || die "Zen not found at $APP. Set ZEN_APP to its location."

# Sets PROFILE and CACHE. ZEN_PROFILE overrides the automatic choice.
find_profile() {
  PROFILE=${ZEN_PROFILE:-$(/usr/bin/python3 -I "$HERE/find-profile.py" "$HOME/Library/Application Support/zen")}
  [[ -f "$PROFILE/prefs.js" ]] || die "No prefs.js in '$PROFILE'. Open Zen once, quit it, and try again."
  CACHE="$HOME/Library/Caches/zen/Profiles/${PROFILE:t}/startupCache"
  echo "Profile: $PROFILE"
}

# The loader goes inside Zen.app. Never overwrite someone else's.
install_loader() {
  local f
  for f in config.js defaults/pref/config-prefs.js; do
    if [[ -f "$RES/$f" ]] && ! cmp -s "$RES/$f" "$LOADER/program/$f"; then
      die "$RES/$f already exists and is different (another script loader?). Nothing was changed there."
    fi
  done
  mkdir -p "$RES/defaults/pref" || die "Cannot write to Zen.app. Allow your terminal under Privacy & Security > App Management."
  for f in config.js defaults/pref/config-prefs.js; do
    cp "$LOADER/program/$f" "$RES/$f" || die "Cannot write to Zen.app. Allow your terminal under Privacy & Security > App Management."
  done
}

# Every file this project puts in the profile, relative to its chrome folder.
our_files() {
  (cd "$HERE/chrome" && print -l *.css JS/*.uc.js)
  (cd "$LOADER/profile/chrome" && print -l utils/*)
}
source_of() {
  if [[ $1 == utils/* ]]; then echo "$LOADER/profile/chrome/$1"; else echo "$HERE/chrome/$1"; fi
}
