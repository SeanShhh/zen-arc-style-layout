// ==UserScript==
// @name           Arc-style command bar
// @description    Arc's command bar on top of Zen's floating URL bar: site icon on the left, info button on the right, full address selected, "Search or Enter URL..." when empty, recently used tabs as the first suggestions, and real tab icons on "Switch to Tab" rows. Styling is in arc-command-bar.css.
// @include        main
// ==/UserScript==

(function () {
  "use strict";

  function install() {
    const container = gURLBar.querySelector(".urlbar-input-container");
    if (!container) {
      console.warn("[arc-command-bar] URL bar layout not found; Zen may have changed. Script did nothing.");
      return;
    }

    // Info button: opens Zen's site info panel (Arc's "i" button).
    if (!document.getElementById("arc-cmd-info")) {
      const info = document.createXULElement("hbox");
      info.id = "arc-cmd-info";
      info.setAttribute("tooltiptext", "Site info");
      info.appendChild(document.createXULElement("image"));
      info.addEventListener("mousedown", e => {
        e.preventDefault();
        e.stopPropagation();
      });
      info.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        gURLBar.view.close();
        gURLBar.blur();
        setTimeout(() => document.getElementById("zen-site-data-icon-button")?.click(), 50);
      });
      container.appendChild(info);
    }

    // When the panel opens: copy the tab's favicon into a CSS variable, and show the
    // whole address (https:// and path) selected, as Arc does.
    let wasOpen = false;
    const update = () => {
      const open = gURLBar.getAttribute("zen-floating-urlbar") === "true" && gURLBar.hasAttribute("open");
      const justOpened = open && !wasOpen;
      const justClosed = !open && wasOpen;
      wasOpen = open;
      if (justClosed) {
        // Closed (Esc or click away) with the page's address still in it: the field keeps
        // the full address written above. Arc shows the domain again, so redraw it.
        const uri = gBrowser.selectedBrowser.currentURI;
        if (/^https?$/.test(uri.scheme) && gURLBar.untrimmedValue === uri.displaySpec && !gURLBar.hasAttribute("breakout-extend")) {
          try {
            gURLBar.setURI();
          } catch (e) {}
        }
        return;
      }
      if (!justOpened) {
        return;
      }
      // Only when the bar still holds the page's own address (nothing typed yet).
      const uri = gBrowser.selectedBrowser.currentURI;
      if (/^https?$/.test(uri.scheme) && gURLBar.untrimmedValue === uri.displaySpec) {
        let full = uri.displaySpec;
        try {
          full = decodeURI(full);
        } catch (e) {}
        if (gURLBar.inputField.value !== full) {
          gURLBar.inputField.value = full;
        }
        gURLBar.inputField.select();
      }
      setIcon();
    };
    const setIcon = () => {
      const uri = gBrowser.selectedBrowser.currentURI;
      const pageShown = /^https?$/.test(uri.scheme) && gURLBar.untrimmedValue === uri.displaySpec;
      if (!pageShown || !gURLBar.inputField.value) {
        // Empty bar or typed text: Arc shows a magnifying glass.
        gURLBar.style.removeProperty("--arc-site-icon");
        return;
      }
      const icon = gBrowser.selectedTab?.getAttribute("image");
      gURLBar.style.setProperty(
        "--arc-site-icon",
        icon ? `url("${icon.replace(/"/g, '\\"')}")` : 'url("chrome://global/skin/icons/defaultFavicon.svg")'
      );
    };
    gURLBar.inputField.addEventListener("input", setIcon);

    // Arc's wording for the empty bar, only while the command bar is open.
    let zenPlaceholder = null;
    const placeholder = () => {
      const open = gURLBar.getAttribute("zen-floating-urlbar") === "true" && gURLBar.hasAttribute("open");
      const input = gURLBar.inputField;
      if (open && zenPlaceholder === null) {
        zenPlaceholder = input.placeholder;
        input.placeholder = "Search or Enter URL...";
      } else if (!open && zenPlaceholder !== null) {
        input.placeholder = zenPlaceholder;
        zenPlaceholder = null;
      }
    };
    new MutationObserver(placeholder).observe(gURLBar, { attributeFilter: ["zen-floating-urlbar", "open"] });

    // "Switch to Tab" rows: use the open tab's own icon and sidebar name (Zen's icon
    // store often has none, and Arc shows the tab as the sidebar names it).
    const results = gURLBar.view?.panel?.querySelector(".urlbarView-results");
    if (results) {
      const fixRows = () => {
        for (const row of results.querySelectorAll('.urlbarView-row[type="switchtab"]')) {
          const url = row.result?.payload?.url;
          if (!url) {
            continue;
          }
          const tab = gBrowser.tabs.find(t => t.linkedBrowser.currentURI.spec === url);
          const fav = row.querySelector(".urlbarView-favicon");
          const icon = tab?.getAttribute("image");
          if (fav && icon && fav.getAttribute("src") !== icon) {
            fav.setAttribute("src", icon);
          }
        }
      };
      new MutationObserver(fixRows).observe(results, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "type"] });
    }

    new MutationObserver(update).observe(gURLBar, { attributeFilter: ["zen-floating-urlbar", "open"] });

    registerRecentTabs();
    instantOpen();
    toolbarGhost();
    cmdLToggle();
  }

  // Cmd+T closes Zen's bar when pressed again (handleNewTab checks "zen-newtab"), but
  // Cmd+L (openLocation) always reopens it. Make a second Cmd+L close the bar like Esc.
  // A bar opened by Cmd+T keeps Zen's own handling.
  function cmdLToggle() {
    const orig = window.openLocation;
    if (typeof orig !== "function" || orig.arcToggle) {
      return;
    }
    const wrapped = function (...args) {
      const floating = gURLBar.getAttribute("zen-floating-urlbar") === "true";
      if (floating && (gURLBar.hasAttribute("open") || gURLBar.focused) && !gURLBar.hasAttribute("zen-newtab")) {
        try {
          gURLBar.handleRevert();
          gURLBar.view.close();
          gBrowser.selectedBrowser.focus();
          return;
        } catch (e) {
          console.warn("[arc-command-bar] Cmd+L close failed; opening instead", e);
        }
      }
      return orig.apply(this, args);
    };
    wrapped.arcToggle = true;
    window.openLocation = wrapped;
  }

  // Zen's command bar is the toolbar's own URL field moved into the middle of the page,
  // so while it's open the toolbar loses its link icon and domain. Arc keeps them, so a
  // copy stands in for them until the bar closes. While the bar is closed we record the
  // real URL's font and where its text and link icon sit (relative to the toolbar's
  // centre, which holds for any domain and sidebar state), so the copy lands on the
  // same pixels. Base styling is in arc-toolbar.css.
  function toolbarGhost() {
    const slot = document.getElementById("urlbar-container");
    if (!slot || document.getElementById("arc-url-ghost")) {
      return;
    }
    const ghost = document.createElement("div");
    ghost.id = "arc-url-ghost";
    const text = document.createElement("span");
    text.className = "arc-url-ghost-text";
    const label = document.createElement("span");
    const icon = document.createXULElement("image");
    icon.className = "arc-url-ghost-icon";
    text.append(icon, label);
    ghost.append(text);
    slot.appendChild(ghost);

    const isOpen = () => gURLBar.getAttribute("zen-floating-urlbar") === "true" && gURLBar.hasAttribute("open");
    const FONT = ["font-family", "font-size", "font-weight", "font-style", "letter-spacing", "-moz-osx-font-smoothing", "padding-top", "padding-bottom", "padding-left", "padding-right"];

    // Record the closed URL's look and position. Only when it shows a page's domain.
    const measure = () => {
      if (isOpen() || gURLBar.hasAttribute("breakout-extend") || gURLBar.focused || !gURLBar.inputField.value) {
        return false;
      }
      const input = gURLBar.inputField;
      const r = input.getBoundingClientRect();
      const c = slot.getBoundingClientRect();
      if (!r.width || !c.width) {
        return false;
      }
      const cs = getComputedStyle(input);
      for (const prop of FONT) {
        text.style.setProperty(prop, cs.getPropertyValue(prop));
      }
      text.style.height = `${r.height}px`;
      ghost.style.setProperty("--ghost-dx", `${r.left + r.width / 2 - (c.left + c.width / 2)}px`);
      ghost.style.setProperty("--ghost-top", `${r.top - c.top}px`);
      const img = document.querySelector("#zen-copy-url-button image") || document.getElementById("zen-copy-url-button");
      const ir = img?.getBoundingClientRect();
      if (ir?.width) {
        icon.style.left = `${ir.left - r.left}px`;
        icon.style.top = `${ir.top - r.top}px`;
        icon.style.width = `${ir.width}px`;
        icon.style.height = `${ir.height}px`;
      }
      ghost.setAttribute("measured", "");
      return true;
    };
    // Measure once the toolbar has settled; if the URL bar is busy (focused, open, a blank
    // tab), try again shortly, a few times.
    let retry = null;
    const remeasure = (tries = 10) => {
      clearTimeout(retry);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!measure() && tries > 1) {
            retry = setTimeout(() => remeasure(tries - 1), 500);
          }
        })
      );
    };

    const sync = () => {
      const open = isOpen();
      let domain = "";
      if (open) {
        try {
          const u = new URL(gBrowser.selectedBrowser.currentURI.spec);
          if (/^https?:$/.test(u.protocol)) {
            domain = u.host.replace(/^www\./, "");
          }
        } catch (e) {}
      } else {
        // Closed again: refresh the record once the toolbar has settled.
        remeasure();
      }
      if (domain) {
        label.textContent = domain;
      }
      ghost.toggleAttribute("shown", !!domain);
    };
    new MutationObserver(sync).observe(gURLBar, { attributeFilter: ["zen-floating-urlbar", "open"] });
    gBrowser.tabContainer.addEventListener("TabSelect", () => remeasure());
    gURLBar.inputField.addEventListener("blur", () => remeasure());
    window.addEventListener("resize", () => remeasure());
    remeasure();
  }

  // Arc shows its command bar the moment you click or press Cmd+T. Zen opens the
  // floating bar only once the search results come back (~60 ms), and shows the bare
  // focused address field until then. Firefox skips that wait by replaying its cached
  // top-sites list, but we replaced top sites with recent tabs, so that cache stays
  // empty. Here we keep the last empty-search results ourselves and replay them on
  // focus. The real query then refreshes the rows in place.
  function instantOpen() {
    const view = gURLBar.view;
    if (!view || typeof view.onQueryResults !== "function") {
      console.warn("[arc-command-bar] URL bar view API not found; Zen may have changed. Instant open is off.");
      return;
    }
    let cached = null;
    // Cmd+L or a click on the domain: the bar holds the current page's address, nothing typed.
    const holdsPage = () => {
      const uri = gBrowser.selectedBrowser.currentURI;
      return /^https?$/.test(uri.scheme) && gURLBar.untrimmedValue === uri.displaySpec;
    };
    // Zen always selects the first row, so with the page's address showing, Enter would
    // switch to the first recent tab. Arc keeps Enter on the current page: leave the rows
    // unselected (arrow keys still select them), so Enter loads what the bar says.
    const keepEnterOnPage = queryContext => {
      if (!queryContext?.searchString && view.isOpen && view.selectedRowIndex === 0 && holdsPage()) {
        view.selectedRowIndex = -1;
      }
    };
    const origResults = view.onQueryResults;
    view.onQueryResults = function (queryContext) {
      if (queryContext && !queryContext.searchString && !queryContext.searchMode && queryContext.results?.length) {
        cached = queryContext;
      }
      const ret = origResults.apply(this, arguments);
      keepEnterOnPage(queryContext);
      return ret;
    };
    // Zen selects the first row again when the query finishes.
    const origFinished = view.onQueryFinished;
    if (typeof origFinished === "function") {
      view.onQueryFinished = function (queryContext) {
        const ret = origFinished.apply(this, arguments);
        keepEnterOnPage(queryContext);
        return ret;
      };
    }

    const replay = () => {
      if (!cached || view.isOpen || gURLBar.searchMode || gURLBar.readOnly) {
        return;
      }
      if (gURLBar.zenUrlbarBehavior !== "float") {
        return;
      }
      const empty = !gURLBar.value || gURLBar.getAttribute("pageproxystate") === "valid";
      if (!empty) {
        return;
      }
      // Don't list the tab you're on, or tabs closed since the list was cached.
      const open = new Set(gBrowser.tabs.filter(t => !t.selected && !t.closing).map(t => t.linkedBrowser?.currentURI?.spec));
      const results = cached.results.filter(r => !r.payload?.url || open.has(r.payload.url));
      if (!results.length) {
        return;
      }
      const ctx = Object.assign(Object.create(Object.getPrototypeOf(cached)), cached, { results });
      try {
        origResults.call(view, ctx);
      } catch (e) {
        console.warn("[arc-command-bar] instant open failed:", e);
        return;
      }
      keepEnterOnPage(ctx);
      // With the view already open, Zen's click handler skips its own query, so the
      // replayed list would stay stale. Start a fresh one unless Zen already did.
      // A microtask, not a timer: Zen marks the address as edited in a setTimeout(0)
      // when the bar opens, and after that an empty query searches for the address
      // itself (Cmd+L then showed the recent tabs, swapped to the page, and shrank).
      const before = queries;
      queueMicrotask(() => {
        if (queries === before && view.isOpen) {
          gURLBar.startQuery({ allowAutofill: false, searchString: "" });
        }
      });
    };
    let queries = 0;
    gURLBar.controller.addListener({ onQueryStarted: () => queries++ });

    // Emptying the bar while it's open (Cmd+T clears it right after we open it, or you
    // delete what you typed): Firefox closes the list unless top sites are on. Arc keeps
    // the bar open on its recent tabs, so here the empty search runs again instead.
    const origOnInput = gURLBar._on_input;
    if (typeof origOnInput === "function") {
      gURLBar._on_input = function (event) {
        if (this.value || !this.view.isOpen || this.zenUrlbarBehavior !== "float") {
          return origOnInput.call(this, event);
        }
        // Also keep the rows (Firefox clears them first), so nothing flashes empty.
        let skipped = false;
        this.view.close = () => {
          skipped = true;
        };
        this.view.clear = () => {};
        try {
          origOnInput.call(this, event);
        } finally {
          // They live on the prototype; removing the stubs restores them.
          delete this.view.close;
          delete this.view.clear;
        }
        if (skipped) {
          this.startQuery({ searchString: "", allowAutofill: false, resetSearchState: false, event });
        }
      };
    }
    // Capture phase, so this runs before the URL bar's own focus handling paints.
    gURLBar.inputField.addEventListener("focus", replay, true);
  }

  // Arc lists the tabs you used last before anything is typed. Zen lists top sites.
  // This provider fills that empty-query list with recently used tabs instead.
  function registerRecentTabs() {
    const { ProvidersManager } = ChromeUtils.importESModule("moz-src:///browser/components/urlbar/UrlbarProvidersManager.sys.mjs");
    const manager = ProvidersManager.getInstanceForSap("urlbar");
    if (manager.getProvider("ArcRecentTabs")) {
      return;
    }
    const { UrlbarProvider, UrlbarUtils } = ChromeUtils.importESModule("moz-src:///browser/components/urlbar/UrlbarUtils.sys.mjs");
    const { UrlbarShared } = ChromeUtils.importESModule("chrome://browser/content/urlbar/UrlbarShared.mjs");
    const { UrlbarResult } = ChromeUtils.importESModule("chrome://browser/content/urlbar/UrlbarResult.mjs");
    const { BrowserWindowTracker } = ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs");
    const MAX = 5;

    class ArcRecentTabs extends UrlbarProvider {
      get name() {
        return "ArcRecentTabs";
      }
      get type() {
        return UrlbarShared.PROVIDER_TYPE.PROFILE;
      }
      // Above Zen's own empty-query lists, so only the tabs show (as in Arc).
      getPriority() {
        return 10;
      }
      async isActive(queryContext) {
        return !queryContext.isPrivate && !queryContext.searchString?.trim() && !queryContext.searchMode;
      }
      async startQuery(queryContext, addCallback) {
        const win = BrowserWindowTracker.getTopWindow();
        if (!win?.gBrowser) {
          return;
        }
        const space = win.gZenWorkspaces?.activeWorkspace;
        const seen = new Set();
        const tabs = win.gBrowser.tabs
          .filter(t => !t.selected && !t.closing)
          .filter(t => !space || t.hasAttribute("zen-essential") || t.getAttribute("zen-workspace-id") === space)
          .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
        let added = 0;
        for (const tab of tabs) {
          const url = tab.linkedBrowser?.currentURI?.spec;
          if (!url || url.startsWith("about:") || seen.has(url)) {
            continue;
          }
          seen.add(url);
          const userContextId = tab.userContextId || 0;
          addCallback(
            this,
            new UrlbarResult({
              type: UrlbarShared.RESULT_TYPE.TAB_SWITCH,
              source: UrlbarShared.RESULT_SOURCE.TABS,
              payload: {
                url,
                title: tab.label,
                icon: tab.getAttribute("image") || UrlbarShared.getIconForUrl(url),
                ...(userContextId ? { userContext: UrlbarUtils.getUserContextData?.(userContextId) } : {}),
              },
            })
          );
          if (++added >= MAX) {
            return;
          }
        }
      }
    }
    try {
      manager.registerProvider(new ArcRecentTabs());
    } catch (e) {
      console.warn("[arc-command-bar] could not add the recent-tabs list:", e);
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
