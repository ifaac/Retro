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
  var closeTimer = null;
  var EDGE_REVEAL_WIDTH = 40;
  var AUTO_HIDE_DELAY_MS = 220;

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
    if (closeTimer !== null) return;
    closeTimer = root.setTimeout(function () {
      closeTimer = null;
      if (panel.contains(document.activeElement)) toggle.focus();
      setVisible(false);
    }, AUTO_HIDE_DELAY_MS);
  }

  toggle.addEventListener("click", function () {
    cancelAutoHide();
    setVisible(app.classList.contains("panel-collapsed"));
  });

  // Moving near the right edge reveals the controls. Keep them visible while
  // the pointer remains over the drawer or its arrow tab; hide on pointer exit.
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
      cancelAutoHide();
      setVisible(false);
      toggle.focus();
    }
  });

  setVisible(false);
})(window);
