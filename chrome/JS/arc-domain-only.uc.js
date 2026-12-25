// ==UserScript==
// @name           Arc-style domain-only URL
// @description    Shows only the site's domain in the URL bar in every layout, like Arc. Click the URL bar to see the full address.
// @include        main
// ==/UserScript==

(function () {
  "use strict";

  function domainOnly(url) {
    try {
      const u = new URL(url);
      if (u.protocol === "https:" || u.protocol === "http:") {
        return u.host.replace(/^www\./, "");
      }
    } catch (e) {}
    return null;
  }

  function install() {
    const original = gURLBar._zenTrimURL;
    if (typeof original !== "function") {
      console.warn("[arc-domain-only] gURLBar._zenTrimURL not found; Zen may have changed. Script did nothing.");
      return;
    }
    if (original.__arcDomainOnly) {
      return;
    }
    const wrapped = function (url) {
      // Zen sets breakout-extend while the URL bar is open for typing:
      // show the whole address then, https:// included, like Arc's command bar.
      // In the floating layout the field can stay focused after Esc closes the bar;
      // Arc shows the domain again then, so focus alone only counts in the other layouts.
      if (gURLBar.hasAttribute("breakout-extend") || (gURLBar.focused && gURLBar.zenUrlbarBehavior !== "float")) {
        return url;
      }
      return domainOnly(url) ?? original(url);
    };
    wrapped.__arcDomainOnly = true;
    gURLBar._zenTrimURL = wrapped;
    try {
      gURLBar.setURI();
    } catch (e) {
      // The next page load or tab switch refreshes it anyway.
    }
  }

  if (window.gBrowserInit?.delayedStartupFinished) {
    install();
  } else {
    const observer = (subject, topic) => {
      if (subject === window) {
        Services.obs.removeObserver(observer, topic);
        install();
      }
    };
    Services.obs.addObserver(observer, "browser-delayed-startup-finished");
  }
})();
