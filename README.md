# Arc-style layout for Zen

Makes the [Zen browser](https://zen-browser.app) look and behave more like Arc.
This is an unofficial project, not affiliated with Zen or with the makers of Arc.

Made for **macOS** and tested on **Zen 1.27.1b**. A Zen update can break parts of it.

## What you get

- A slim top toolbar that takes its colour from the page, showing only the domain
- A centered command bar with your recently used tabs
- Arc-like sidebar sizing, spacing and animation, and tab name cards on hover
- A Settings window with tabs across the top
- Shortcuts: Cmd+S hides the sidebar (replaces "Save Page As"), Cmd+Shift+D switches
  layouts, Cmd+L twice closes the command bar
- In Settings > Shortcuts, pressing a shortcut in the search box finds it

## Before you install

This adds a script loader ([fx-autoconfig](https://github.com/MrOtherGuy/fx-autoconfig))
inside Zen.app. Scripts loaded this way have **full access to your browser**, including
your pages and saved data, and that applies to any script later added to your profile's
`chrome/JS` folder. Read the code first and only install it if you trust it.

The installer also changes some Zen settings (listed in `prefs.py`) and replaces
`userChrome.css` if you have one. Your old file is saved and restored on uninstall.

You need Python 3 at `/usr/bin/python3` (run `xcode-select --install` if it is missing).

## Install

1. Download this folder and keep it (you need it to update or uninstall).
2. Quit Zen (Cmd+Q).
3. In Terminal, from the folder: `./install.sh`
4. Open Zen.

If macOS blocks the change to Zen.app, allow your terminal under
System Settings > Privacy & Security > App Management.

If the installer cannot tell which profile you use, open `about:profiles` in Zen and run
`ZEN_PROFILE="/path/to/profile" ./install.sh`. Use `ZEN_APP` if Zen is not in Applications.

## After a Zen update

If the shortcuts or command bar stop working, quit Zen and run `./reinstall-loader.sh`.

## Uninstall

Quit Zen and run `./uninstall.sh`. It removes the files it added, and puts back the
settings it changed unless you have changed them yourself since.

## Credits

`vendor/fx-autoconfig` is by MrOtherGuy, under the Mozilla Public License 2.0.

## License

Mozilla Public License 2.0, see `LICENSE`.
