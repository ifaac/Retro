(function (root, factory) {
  "use strict";
  var createBridge = factory();
  if (typeof module === "object" && module.exports) module.exports = createBridge;
  else root.createGravityWasmBridge = createBridge;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /*
   * Single-threaded C++ force bridge for the billiards simulator.
   * JavaScript retains integration scheduling, contact events, elastic
   * collisions, arena walls, bodies, trails and all presentation.
   */
  return function createGravityWasmBridge(Module) {
    if (!Module || typeof Module._malloc !== "function" ||
        typeof Module._free !== "function" ||
        typeof Module._gravity_newtonian_zonal !== "function" ||
        typeof Module._gravity_eih1pn_zonal !== "function" ||
        !Module.HEAPF64) {
      throw new Error("A compiled single-threaded C++ gravity module is required.");
    }

    var capacity = 0;
    var buffers = Object.create(null);
    var disposed = false;
    var names = [
      "masses", "positions", "velocities", "accelerations",
      "radii", "j2", "j4", "j6", "axes"
    ];

    function ensureCapacity(n) {
      if (n <= capacity) return;
      var nextCapacity = Math.max(n, Math.max(8, capacity * 2));
      var lengths = {
        masses:nextCapacity,
        positions:nextCapacity * 3,
        velocities:nextCapacity * 3,
        accelerations:nextCapacity * 3,
        radii:nextCapacity,
        j2:nextCapacity,
        j4:nextCapacity,
        j6:nextCapacity,
        axes:nextCapacity * 3
      };
      var next = Object.create(null);
      var allocated = [];
      try {
        names.forEach(function (name) {
          var ptr = Module._malloc(lengths[name] * Float64Array.BYTES_PER_ELEMENT);
          if (!ptr) throw new Error("Unable to allocate WebAssembly memory for " + name + ".");
          next[name] = {ptr:ptr,length:lengths[name]};
          allocated.push(ptr);
        });
      } catch (error) {
        allocated.forEach(function (ptr) { Module._free(ptr); });
        throw error;
      }
      names.forEach(function (name) {
        if (buffers[name]) Module._free(buffers[name].ptr);
      });
      buffers = next;
      capacity = nextCapacity;
    }

    function view(name, length) {
      var buffer = buffers[name];
      if (!buffer || length > buffer.length) {
        throw new Error("WebAssembly buffer capacity is insufficient for " + name + ".");
      }
      var start = buffer.ptr / Float64Array.BYTES_PER_ELEMENT;
      return Module.HEAPF64.subarray(start, start + length);
    }

    function prepare(q, needsVelocity) {
      if (disposed) throw new Error("The C++ gravity bridge has been disposed.");
      q = q || {};
      var bodies = q.bodies;
      var n = bodies && bodies.length;
      var G = q.G;
      var includeZonal = !!(q.settings && q.settings.zonalHarmonics === true);
      if (!Array.isArray(bodies) || !Number.isInteger(n) || n < 0 ||
          !Number.isFinite(G) || G < 0) {
        throw new Error("Invalid C++ gravity input: bodies and a finite non-negative G are required.");
      }
      if (n === 0) return {bodies:bodies,n:0,includeZonal:includeZonal};

      ensureCapacity(n);
      var masses = view("masses", n);
      var positions = view("positions", n * 3);
      var velocities = view("velocities", n * 3);
      var radii = view("radii", n);
      var j2 = view("j2", n);
      var j4 = view("j4", n);
      var j6 = view("j6", n);
      var axes = view("axes", n * 3);

      for (var i = 0; i < n; i++) {
        var body = bodies[i];
        if (!body) throw new Error("Missing body at index " + i + ".");
        masses[i] = body.m;
        positions[3 * i] = body.x;
        positions[3 * i + 1] = body.y;
        positions[3 * i + 2] = body.z;
        if (needsVelocity) {
          velocities[3 * i] = body.vx;
          velocities[3 * i + 1] = body.vy;
          velocities[3 * i + 2] = body.vz;
        }
        var field = includeZonal ? body.zonalGravity : null;
        if (field) {
          var axis = field.spinAxis;
          if (!Number.isFinite(field.referenceRadius) || field.referenceRadius <= 0 ||
              !Array.isArray(axis) || axis.length !== 3 || !axis.every(Number.isFinite)) {
            throw new Error("Invalid zonal-gravity metadata for " + (body.name || ("body " + i)) + ".");
          }
          radii[i] = field.referenceRadius;
          j2[i] = field.J2 == null ? 0 : field.J2;
          j4[i] = field.J4 == null ? 0 : field.J4;
          j6[i] = field.J6 == null ? 0 : field.J6;
          axes[3 * i] = axis[0];
          axes[3 * i + 1] = axis[1];
          axes[3 * i + 2] = axis[2];
        } else {
          radii[i] = 0;
          j2[i] = 0;
          j4[i] = 0;
          j6[i] = 0;
          axes[3 * i] = 0;
          axes[3 * i + 1] = 0;
          axes[3 * i + 2] = 0;
        }
      }
      return {bodies:bodies,n:n,G:G,includeZonal:includeZonal};
    }

    function checkStatus(status) {
      if (status === 0) return;
      var messages = {
        1:"Invalid argument passed to the C++ gravity engine.",
        2:"Invalid body or zonal-gravity metadata passed to the C++ engine.",
        3:"The C++ gravity engine rejected unsupported softening.",
        4:"The C++ gravity engine encountered an internal failure."
      };
      throw new Error(messages[status] || ("Unknown C++ gravity status: " + status));
    }

    function commitAccelerations(state) {
      var out = view("accelerations", state.n * 3);
      for (var i = 0; i < state.n; i++) {
        var body = state.bodies[i];
        body.ax = out[3 * i];
        body.ay = out[3 * i + 1];
        body.az = out[3 * i + 2];
      }
    }

    function computeNewtonian(q) {
      var state = prepare(q, false);
      if (state.n === 0) return;
      var status = Module._gravity_newtonian_zonal(
        state.n, state.G, 0,
        buffers.masses.ptr, buffers.positions.ptr,
        buffers.radii.ptr, buffers.j2.ptr, buffers.j4.ptr, buffers.j6.ptr,
        buffers.axes.ptr, buffers.accelerations.ptr,
        state.includeZonal ? 1 : 0, 0, 0
      );
      checkStatus(status);
      commitAccelerations(state);
    }

    function computeEih(q) {
      var state = prepare(q, true);
      if (state.n === 0) return;
      if (!Number.isFinite(q.speedOfLight) || q.speedOfLight <= 0) {
        throw new Error("EIH 1PN requires a finite, positive speed of light.");
      }
      var status = Module._gravity_eih1pn_zonal(
        state.n, state.G, q.speedOfLight, 0,
        buffers.masses.ptr, buffers.positions.ptr, buffers.velocities.ptr,
        buffers.radii.ptr, buffers.j2.ptr, buffers.j4.ptr, buffers.j6.ptr,
        buffers.axes.ptr, buffers.accelerations.ptr,
        state.includeZonal ? 1 : 0
      );
      checkStatus(status);
      commitAccelerations(state);
    }

    function dispose() {
      if (disposed) return;
      names.forEach(function (name) {
        if (buffers[name]) Module._free(buffers[name].ptr);
      });
      buffers = Object.create(null);
      capacity = 0;
      disposed = true;
    }

    return {
      computeNewtonian:computeNewtonian,
      computeEih:computeEih,
      dispose:dispose,
      getCapacity:function () { return capacity; }
    };
  };
});
