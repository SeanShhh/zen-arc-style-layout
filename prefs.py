"""Applies or reverts the layout's Zen settings. Zen must be quit.

usage: prefs.py apply|revert prefs.js state.json
"""
import json
import os
import re
import sys

PREFS = {
    "toolkit.legacyUserProfileCustomizations.stylesheets": True,
    "zen.view.use-single-toolbar": False,  # start in Arc's top-toolbar layout
    "zen.view.sidebar-expanded": True,
    "browser.ctrlTab.sortByRecentlyUsed": True,
    "browser.urlbar.formatting.enabled": False,  # plain gray domain, like Arc
    "zen.urlbar.behavior": "float",  # clicking the URL opens the centered command bar, like Arc
    "browser.urlbar.clipboard.featureGate": False,  # Arc does not suggest the clipboard link
    "browser.urlbar.maxRichResults": 6,  # Arc lists about five suggestions
    "browser.urlbar.suggest.topsites": False,  # Arc lists recently used tabs instead (arc-command-bar.uc.js)
    "browser.urlbar.delay": 0,  # Arc's command bar fills in at once; Firefox waits 50 ms before searching
    "zen.tabs.show-newtab-vertical": True,  # Arc's "+ New Tab" row at the top of the unpinned tabs
    "zen.workspaces.continue-where-left-off": True,  # Arc reopens on the tab you were on, not a blank one
    "zen.workspaces.switch-animation-duration": 320,  # Arc's space switch takes ~300-320 ms (Zen: 250)
    "zen.view.compact.sidebar-keep-hover.duration": 0,  # Arc hides the peeked sidebar as soon as the mouse leaves (Zen: 150ms)
}


def pattern(name):
    return re.compile(r"^user_pref\(" + re.escape(json.dumps(name)) + r", (.*)\);\n?", re.M)


def get(text, name):
    match = pattern(name).search(text)
    return match.group(1) if match else None


def put(text, name, raw):
    """Sets a pref to a raw JS value, or removes it when raw is None."""
    text = pattern(name).sub("", text)
    if raw is None:
        return text
    return text.rstrip("\n") + f"\nuser_pref({json.dumps(name)}, {raw});\n"


mode, path, state_path = sys.argv[1:4]
with open(path, encoding="utf-8") as f:
    text = f.read()

if mode == "apply":
    # Settings are written on the first install only, so later changes of yours stay.
    if os.path.exists(state_path):
        sys.exit(0)
    state = {name: get(text, name) for name in PREFS}
    with open(state_path, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)
    for name, value in PREFS.items():
        text = put(text, name, json.dumps(value))
elif mode == "revert":
    with open(state_path, encoding="utf-8") as f:
        state = json.load(f)
    for name, before in state.items():
        # Leave a setting alone if you changed it after installing.
        if get(text, name) in (None, json.dumps(PREFS.get(name))):
            text = put(text, name, before)
else:
    sys.exit("mode must be apply or revert")

with open(path, "w", encoding="utf-8") as f:
    f.write(text)
