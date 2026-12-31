/* Hover-reveal, auto-hide controls drawer for the full-width simulation stage. */
(function (root) {
  "use strict";
  var app = document.getElementById("app");
  var panel = document.getElementById("controlsPanel");
  var toggle = document.getElementById("panelToggle");
  if (!app || !panel || !toggle) return;

  var hoverMedia = root.matchMedia
    ? root.matchMedia("(hover: hover) and (pointer: fine)")
    : null;
  var hoverRevealEnabled = !!(hoverMedia && hoverMedia.matches);
  var pinnedOpen = false;
  var closeTimer = null;
  var lastPointerDownAt = 0;
  var EDGE_REVEAL_WIDTH = 24;
  var AUTO_HIDE_DELAY_MS = 240;

  function setVisible(visible) {
    app.classList.toggle("panel-collapsed", !visible);
    panel.setAttribute("aria-hidden", String(!visible));
    panel.inert = !visible;
    toggle.setAttribute("aria-expanded", String(visible));
    toggle.setAttribute("aria-label", visible ? "Hide controls panel" : "Show controls panel");
    toggle.title = visible ? "Hide controls panel" : "Show controls panel";
    toggle.textContent = visible ? "›" : "‹";
  }

  function cancelAutoHide() {
    if (closeTimer !== null) {
      root.clearTimeout(closeTimer);
      closeTimer = null;
    }
  }

  function containsPoint(element, x, y) {
    var rect = element.getBoundingClientRect();
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  function scheduleAutoHide() {
    if (pinnedOpen || closeTimer !== null) return;
    closeTimer = root.setTimeout(function () {
      closeTimer = null;
      if (pinnedOpen) return;
      if (panel.contains(document.activeElement)) toggle.focus();
      setVisible(false);
    }, AUTO_HIDE_DELAY_MS);
  }

  toggle.addEventListener("click", function () {
    var visible = !app.classList.contains("panel-collapsed");
    cancelAutoHide();
    if (!visible) {
      pinnedOpen = true;
      setVisible(true);
    } else if (pinnedOpen) {
      pinnedOpen = false;
      setVisible(false);
    } else {
      pinnedOpen = true;
    }
  });

  // Track pointer interaction so mouse-driven focus does not disable auto-hide.
  document.addEventListener("pointerdown", function (event) {
    lastPointerDownAt = Date.now();
    if (hoverRevealEnabled && event.pointerType !== "touch" &&
        !app.classList.contains("panel-collapsed") &&
        event.clientX >= root.innerWidth - EDGE_REVEAL_WIDTH) {
      pinnedOpen = true;
      cancelAutoHide();
    }
  }, { passive: true });

  // Keyboard focus inside the panel pins it until Escape or the arrow is used.
  panel.addEventListener("focusin", function () {
    if (Date.now() - lastPointerDownAt > 800) {
      pinnedOpen = true;
      cancelAutoHide();
    }
  });

  // Moving to the very edge reveals the drawer. It retracts when the pointer
  // leaves the drawer/tab unless the user explicitly pinned it with the arrow.
  if (hoverRevealEnabled) {
    document.addEventListener("pointermove", function (event) {
      if (event.pointerType === "touch" || root.innerWidth <= 760) return;

      var x = event.clientX;
      var y = event.clientY;
      var collapsed = app.classList.contains("panel-collapsed");

      if (collapsed) {
        if (x >= root.innerWidth - EDGE_REVEAL_WIDTH) {
          cancelAutoHide();
          setVisible(true);
        }
        return;
      }

      if (containsPoint(panel, x, y) || containsPoint(toggle, x, y)) {
        cancelAutoHide();
      } else {
        scheduleAutoHide();
      }
    }, { passive: true });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !app.classList.contains("panel-collapsed")) {
      pinnedOpen = false;
      cancelAutoHide();
      setVisible(false);
      toggle.focus();
    }
  });

  setVisible(false);
})(window);
