// ==UserScript==
// @name           Arc-style toolbar colour from the page
// @description    Paints the top toolbar with the colour of the top edge of the current page, like Arc. Reads the page's rendered pixels, so image and gradient headers (Gmail themes) work too.
// @include        main
// ==/UserScript==

(function () {
  "use strict";

  const colors = new WeakMap(); // browser -> [r, g, b] | null
  const busy = new WeakSet();   // browsers with a capture in flight
  const again = new WeakSet();  // browsers that asked for another capture meanwhile
  const STRIP = 3;              // CSS px of the page's top edge to read
  const SCALE = 0.5;

  function luminance([r, g, b]) {
    const lin = c => {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  function paint() {
    const wrapper = document.getElementById("zen-appcontent-navbar-wrapper");
    if (!wrapper) {
      return;
    }
    const rgb = colors.get(gBrowser.selectedBrowser);
    if (!rgb) {
      wrapper.style.removeProperty("--arc-toolbar-bg");
      wrapper.style.removeProperty("--arc-toolbar-scheme");
      return;
    }
    wrapper.style.setProperty("--arc-toolbar-bg", `rgb(${rgb.join(",")})`);
    wrapper.style.setProperty("--arc-toolbar-scheme", luminance(rgb) > 0.179 ? "light" : "dark");
  }

  // Most common colour of the pixels (bucketed to 4 bits a channel, averaged within the bucket).
  function dominant(data) {
    const buckets = new Map();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 250) {
        continue;
      }
      const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
      let b = buckets.get(key);
      if (!b) {
        b = [0, 0, 0, 0];
        buckets.set(key, b);
      }
      b[0] += data[i];
      b[1] += data[i + 1];
      b[2] += data[i + 2];
      b[3]++;
    }
    let best = null;
    for (const b of buckets.values()) {
      if (!best || b[3] > best[3]) {
        best = b;
      }
    }
    return best && [0, 1, 2].map(c => Math.round(best[c] / best[3]));
  }

  function sampleable(browser) {
    return /^(https?|file):/.test(browser.currentURI?.spec || "");
  }

  async function sample(browser) {
    if (!browser) {
      return;
    }
    // Only the tab on screen needs a colour; background tabs are read when they are selected.
    if (browser !== gBrowser.selectedBrowser) {
      return;
    }
    if (!sampleable(browser)) {
      if (colors.has(browser)) {
        colors.delete(browser);
        if (browser === gBrowser.selectedBrowser) paint();
      }
      return;
    }
    if (busy.has(browser)) {
      again.add(browser);
      return;
    }
    busy.add(browser);
    try {
      const wg = browser.browsingContext?.currentWindowGlobal;
      const width = browser.getBoundingClientRect().width;
      if (!wg || !width) {
        return;
      }
      // Rect in the page's CSS pixels from the visible top-left.
      const bitmap = await wg.drawSnapshot(new DOMRect(0, 0, width, STRIP), SCALE, "white");
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const rgb = dominant(ctx.getImageData(0, 0, canvas.width, 1).data);
      const old = colors.get(browser);
      if (rgb && !(old && rgb.every((c, i) => Math.abs(c - old[i]) < 2))) {
        colors.set(browser, rgb);
        if (browser === gBrowser.selectedBrowser) {
          paint();
        }
      }
    } catch (e) {
      // The page went away mid-capture; the next event samples again.
    } finally {
      busy.delete(browser);
      if (again.has(browser)) {
        again.delete(browser);
        setTimeout(() => sample(browser), 100);
      }
    }
  }

  // Pages like YouTube and Gmail recolour after they load: look again a few times.
  // A new request replaces the ones still waiting, so loads and tab switches never pile up.
  const pending = new WeakMap(); // browser -> timer ids
  function sampleSoon(browser) {
    if (!browser) {
      return;
    }
    for (const id of pending.get(browser) || []) {
      clearTimeout(id);
    }
    pending.set(
      browser,
      [0, 500, 1500, 3000].map(ms => setTimeout(() => sample(browser), ms))
    );
  }

  // Zen's page actor reports on every scroll and resize step: read at most 4 times a second.
  const last = new WeakMap();    // browser -> time of the last scroll-driven read
  const trailing = new WeakSet();
  function sampleThrottled(browser) {
    const now = performance.now();
    if (now - (last.get(browser) || 0) >= 250) {
      last.set(browser, now);
      sample(browser);
    } else if (!trailing.has(browser)) {
      trailing.add(browser);
      setTimeout(() => {
        trailing.delete(browser);
        last.set(browser, performance.now());
        sample(browser);
      }, 250);
    }
  }

  function observe(browser) {
    try {
      browser.browsingContext?.currentWindowGlobal
        ?.getActor("ZenBrowserToolbar")
        ?.sendAsyncMessage("ZenBrowserToolbar:Observe");
    } catch (e) {}
  }

  function install() {
    const tb = window.gZenBrowserToolbar;
    if (!tb || tb.__arcPageColor) {
      if (!tb) console.warn("[arc-page-color] gZenBrowserToolbar missing; Zen may have changed.");
      return;
    }
    tb.__arcPageColor = true;
    // Zen's page actor reports on load, scroll and resize: take each report as the
    // signal to read the pixels (its own colour skips image backgrounds).
    const isSampled = tb.isSampled.bind(tb);
    tb.isSampled = browser => true || isSampled(browser);
    const setColor = tb.setColor.bind(tb);
    tb.setColor = (browser, rgb) => {
      sampleThrottled(browser);
      return setColor(browser, rgb);
    };
    gBrowser.tabContainer.addEventListener("TabSelect", () => {
      paint();
      observe(gBrowser.selectedBrowser);
      sampleSoon(gBrowser.selectedBrowser);
    });
    gBrowser.addTabsProgressListener({
      onLocationChange(browser, webProgress) {
        if (webProgress?.isTopLevel) {
          observe(browser);
          sampleSoon(browser);
        }
      },
      onStateChange(browser, webProgress, request, flags) {
        if (webProgress?.isTopLevel && flags & Ci.nsIWebProgressListener.STATE_STOP) {
          sampleSoon(browser);
        }
      },
    });
    for (const tab of gBrowser.tabs) {
      observe(tab.linkedBrowser);
    }
    sampleSoon(gBrowser.selectedBrowser);
    paint();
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
