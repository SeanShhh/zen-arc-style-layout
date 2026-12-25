#!/bin/zsh
# Zen updates remove the script loader from Zen.app. Quit Zen and run this to put it back.
set -euo pipefail
HERE=${0:A:h}
source "$HERE/common.sh"
find_profile
install_loader
rm -rf "$CACHE"
echo "Loader installed. Open Zen."
