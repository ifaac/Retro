/* Click-to-open controls drawer for the full-width simulation stage. */
(function (root) {
  "use strict";
  var app = document.getElementById("app");
  var panel = document.getElementById("controlsPanel");
  var toggle = document.getElementById("panelToggle");
  if (!app || !panel || !toggle) return;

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

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !app.classList.contains("panel-collapsed")) {
      setVisible(false);
      toggle.focus();
    }
  });

  setVisible(false);
})(window);
