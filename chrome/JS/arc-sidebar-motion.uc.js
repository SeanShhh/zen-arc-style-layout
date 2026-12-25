// ==UserScript==
// @name           Arc-style sidebar show/hide motion
// @description    Retimes Zen's Cmd+S sidebar animation to Arc's measured motion, and lets it run on a blank tab too.
// @include        main
// ==/UserScript==

(function () {
  "use strict";

  // Measured from Arc screen recordings, 2026-12-19.
  const HIDE = { duration: 0.095, ease: [0.2, 1, 0.45, 0.95] }; // fast start, ~18ms time constant
  const SHOW = { duration: 0.08, ease: [0.55, 1, 0.95, 1] };    // ease-out
  // The page card's left edge with the sidebar hidden: --arc-frame (10pt windowed, 0 in full screen; arc-toolbar.css).
  const cardInset = () =>
    parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--arc-frame")) || 0;


  function install() {
    const cm = window.gZenCompactModeManager;
    const ui = window.gZenUIManager;
    if (!cm || !ui?.motion || typeof cm.animateCompactMode !== "function") {
      console.warn("arc-sidebar-motion: Zen's compact mode API changed; leaving Zen's animation alone");
      return;
    }
    const origAnimateCompact = cm.animateCompactMode;
    cm.animateCompactMode = function (isCompactMode) {
      const motion = ui.motion;
      const origAnimate = motion.animate;
      const origPotentiallyOpen = this.isSidebarPotentiallyOpen;
      // Arc animates on a blank tab too; Zen counts [zen-has-empty-tab] as "already open" and skips it.
      this.isSidebarPotentiallyOpen = function () {
        return this.sidebar.hasAttribute("zen-user-show") || this.sidebar.hasAttribute("zen-has-hover");
      };
      motion.animate = function (el, keyframes, options) {
        if (el === cm.sidebar && options) {
          const { type, bounce, ...rest } = options;
          options = { ...rest, ...(isCompactMode ? HIDE : SHOW) };
          // Zen's margin endpoints leave the card 14pt off on show and 2pt past on hide, then snap.
          // Slide exactly between the open card (sidebar width) and the hidden one (cardInset).
          if (keyframes?.marginLeft && !cm.sidebarIsOnRight) {
            const hidden = `-${el.getBoundingClientRect().width - cardInset()}px`;
            keyframes = { ...keyframes, marginLeft: isCompactMode ? ["0px", hidden] : [hidden, "0px"] };
            if (!isCompactMode) {
              el.style.marginLeft = hidden;
            }
          }
        }
        return origAnimate.call(this, el, keyframes, options);
      };
      const sidebar = this.sidebar;
      sidebar.setAttribute("arc-settling", "true");
      const settle = () =>
        requestAnimationFrame(() => requestAnimationFrame(() => sidebar.removeAttribute("arc-settling")));
      try {
        // The animate call happens synchronously inside the returned promise's executor.
        const done = origAnimateCompact.call(this, isCompactMode);
        Promise.resolve(done).then(settle, settle);
        return done;
      } catch (e) {
        settle();
        throw e;
      } finally {
        motion.animate = origAnimate;
        this.isSidebarPotentiallyOpen = origPotentiallyOpen;
      }
    };
  }

  if (window.gZenCompactModeManager) {
    install();
  } else {
    window.addEventListener("load", install, { once: true });
  }
})();
