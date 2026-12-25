// ==UserScript==
// @name           Arc-style shortcut search
// @description    In Settings > Shortcuts, pressing a shortcut while the search box is focused searches for it (shows "⌘T" and the rows bound to it) instead of running it, like Arc.
// @include        chrome://browser/content/zen-components/windows/zen-settings-window.xhtml
// ==/UserScript==

(function () {
  "use strict";

  const lazy = {};
  ChromeUtils.defineESModuleGetters(lazy, {
    BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
    ZenKeyboardShortcuts: "resource:///modules/zen/kbs/ZenKeyboardShortcuts.sys.mjs",
  });

  const SEARCH_ID = "zen-settings-shortcuts-search";
  const MODIFIER_KEYS = new Set(["Alt", "Control", "Meta", "Shift", "CapsLock", "Fn"]);

  // Keys that keep editing the text in the box: Cmd+A/C/V/X/Z, Shift+Cmd+Z,
  // and Cmd/Option with the arrows, Backspace or Delete. Everything else that
  // holds Cmd, Control or Option is treated as a shortcut to search for.
  function isTextEditing(e) {
    const onlyCmd = e.metaKey && !e.ctrlKey && !e.altKey;
    const k = e.key.length == 1 ? e.key.toLowerCase() : e.key;
    if (onlyCmd && !e.shiftKey && "acvx".includes(k) && k.length == 1) return true;
    if (onlyCmd && k == "z") return true;
    if (!e.ctrlKey && (e.metaKey != e.altKey) &&
        /^(Arrow(Left|Right|Up|Down)|Backspace|Delete)$/.test(e.key)) return true;
    return false;
  }

  // Zen's own filter matches text anywhere, so "⌘T" also shows "⇧⌘T". When a
  // pressed shortcut has exact matches, show only those.
  function keepExact(shortcut) {
    const list = document.getElementById("zen-settings-shortcuts-list");
    if (!list) return;
    const rows = [...list.querySelectorAll(".zen-settings-shortcut")];
    if (!rows.some(r => r.dataset.shortcut === shortcut)) return;
    for (const section of list.children) {
      let any = false;
      for (const row of section.querySelectorAll(".zen-settings-shortcut")) {
        row.hidden = row.dataset.shortcut !== shortcut;
        any ||= !row.hidden;
      }
      section.hidden = !any;
    }
  }

  window.addEventListener("keydown", e => {
    const box = e.target;
    if (box?.id !== SEARCH_ID || e.isComposing) return;
    if (!(e.metaKey || e.ctrlKey || e.altKey)) return;
    if (MODIFIER_KEYS.has(e.key) || isTextEditing(e)) return;
    const win = lazy.BrowserWindowTracker.getTopWindow();
    if (!win) return;
    let data = null;
    try {
      // Same code Zen uses to record a shortcut; it also stops the key from
      // reaching the window's menus, so the shortcut doesn't run.
      data = lazy.ZenKeyboardShortcuts.describeKeyEvent(win, e);
    } catch (err) {
      console.warn("[arc-shortcut-search]", err);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (!data?.isValid || !data.shortcut) return;
    box.value = data.shortcut;
    box.dispatchEvent(new Event("input", { bubbles: true }));
    keepExact(data.shortcut);
    box.select();
  }, true);
})();
