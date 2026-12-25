// ==UserScript==
// @name           Arc-style layout toggle (Cmd+Shift+D)
// @description    Cmd+Shift+D switches between the top toolbar and the everything-in-the-sidebar layout, like Arc's "Show/Hide Toolbar".
// @include        main
// ==/UserScript==

(function () {
  "use strict";

  const SINGLE_TOOLBAR = "zen.view.use-single-toolbar";
  const SIDEBAR_EXPANDED = "zen.view.sidebar-expanded";

  const accel = event =>
    AppConstants.platform === "macosx" ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;

  // Cmd+S: hide/show the sidebar, as in Arc (replaces "Save Page As", still in the File menu).
  window.addEventListener(
    "keydown",
    event => {
      if (event.code !== "KeyS" || event.shiftKey || event.altKey || !accel(event)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      document.getElementById("cmd_zenCompactModeToggle")?.doCommand();
    },
    true
  );

  window.addEventListener(
    "keydown",
    event => {
      const isToggle =
        event.code === "KeyD" &&
        event.shiftKey &&
        (AppConstants.platform === "macosx" ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) &&
        !event.altKey;
      if (!isToggle) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      // Same pair of prefs Zen's own Settings → Appearance → Layout writes.
      const single = Services.prefs.getBoolPref(SINGLE_TOOLBAR, true);
      Services.prefs.setBoolPref(SIDEBAR_EXPANDED, true);
      Services.prefs.setBoolPref(SINGLE_TOOLBAR, !single);
    },
    true
  );
})();
