"""Prints the folder of the profile Zen opens by default."""
import configparser
import os
import sys

root = sys.argv[1]


def read(name):
    parser = configparser.ConfigParser(interpolation=None)
    parser.read(os.path.join(root, name), encoding="utf-8")
    return parser


installs = read("installs.ini")
paths = {installs[s]["Default"] for s in installs.sections() if "Default" in installs[s]}
if not paths:
    profiles = read("profiles.ini")
    found = [profiles[s] for s in profiles.sections() if s.startswith("Profile")]
    chosen = [p for p in found if p.get("Default") == "1"] or found
    paths = {p["Path"] for p in chosen if "Path" in p}
if len(paths) != 1:
    sys.exit("Could not pick one Zen profile. Open about:profiles in Zen, then run: "
             'ZEN_PROFILE="/path/to/profile" ./install.sh')
path = paths.pop()
print(path if os.path.isabs(path) else os.path.join(root, path))
