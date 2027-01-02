(function (root) {
  "use strict";
  var models = root.GravityPhysicsModels;
  if (!models || !models.newtonian || !models.eih1pn ||
      typeof root.createGravityWasmBridge !== "function") {
    throw new Error("The C++ gravity adapter requires the Newtonian and EIH models.");
  }

  var newtonian = models.newtonian;
  var eih = models.eih1pn;
  var javascriptNewtonian = newtonian.computeAccelerations;
  var javascriptEih = eih.computeAccelerations;
  var bridge = null;

  newtonian.computeAccelerations = function (q) {
    if (bridge) return bridge.computeNewtonian(q);
    return javascriptNewtonian.call(newtonian, q);
  };
  eih.computeAccelerations = function (q) {
    if (!bridge) return javascriptEih.call(eih, q);
    var options = Object.assign({}, q, {
      speedOfLight:eih.speedOfLightFor(q)
    });
    return bridge.computeEih(options);
  };

  /* The Wasm build is optional for local source-only runs. If it is absent,
     the unchanged JavaScript physics models remain the fallback. */
  root.GravityWasmReady = new Promise(function (resolve) {
    var script = document.createElement("script");
    script.async = true;
    script.src = new URL("wasm/dist/gravity-core.js", document.baseURI).href;
    script.onload = function () {
      if (typeof root.createGravityCore !== "function") {
        resolve(false);
        return;
      }
      Promise.resolve(root.createGravityCore({
        locateFile:function (file) {
          return new URL("wasm/dist/" + file, document.baseURI).href;
        }
      })).then(function (Module) {
        try {
          bridge = root.createGravityWasmBridge(Module);
          root.GravityWasmBackend = "C++ WebAssembly (single-threaded)";
          resolve(true);
        } catch (error) {
          bridge = null;
          root.GravityWasmBackend = "JavaScript fallback";
          resolve(false);
        }
      }, function () {
        root.GravityWasmBackend = "JavaScript fallback";
        resolve(false);
      });
    };
    script.onerror = function () {
      root.GravityWasmBackend = "JavaScript fallback";
      resolve(false);
    };
    document.head.appendChild(script);
  });
})(window);
