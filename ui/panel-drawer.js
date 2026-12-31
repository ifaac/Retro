/* Edge-reveal controls drawer. Once open, it stays open until explicitly closed. */
(function (root) {
  "use strict";
  var app = document.getElementById("app");
  var panel = document.getElementById("controlsPanel");
  var toggle = document.getElementById("panelToggle");
  if (!app || !panel || !toggle) return;

  var EDGE_REVEAL_WIDTH = 40;

  function setVisible(visible) {
    app.classList.toggle("panel-collapsed", !visible);
    panel.setAttribute("aria-hidden", String(!visible));
    panel.inert = !visible;
    toggle.setAttribute("aria-expanded", String(visible));
    toggle.setAttribute("aria-label", visible ? "Hide controls panel" : "Show controls panel");
    toggle.title = visible ? "Hide controls panel" : "Show controls panel";
    toggle.textContent = visible ? "›" : "‹";
  }

  toggle.addEventListener("click", function () {
    setVisible(app.classList.contains("panel-collapsed"));
  });

  // Edge hover only reveals a collapsed drawer. Never auto-hide an open one:
  // users must be free to select bodies, edit controls, and move over the canvas.
  document.addEventListener("pointermove", function (event) {
    if (event.pointerType === "touch" || root.innerWidth <= 760) return;
    if (
      app.classList.contains("panel-collapsed") &&
      event.clientX >= root.innerWidth - EDGE_REVEAL_WIDTH
    ) {
      setVisible(true);
    }
  }, { passive: true });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !app.classList.contains("panel-collapsed")) {
      setVisible(false);
      toggle.focus();
    }
  });

  setVisible(false);
})(window);
