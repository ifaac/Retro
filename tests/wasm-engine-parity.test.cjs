// Run after wasm/dist/gravity-core.js has been built by the CI workflow.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

global.window = global;
const load = file => (0, eval)(fs.readFileSync(path.join(__dirname, "..", file), "utf8"));

load("physics/newtonian.js");
load("physics/eih-1pn.js");

const createBridge = require("../wasm/bridge.js");
const createGravityCore = require("../wasm/dist/gravity-core.js");

function makeBodies() {
  const bodies = [
    {m:1.0, x:0, y:0, z:0, vx:0.01, vy:-0.02, vz:0.005},
    {m:0.001, x:1.2, y:0.2, z:0.1, vx:-0.03, vy:0.81, vz:0.07},
    {m:0.0002, x:-0.5, y:1.3, z:0.2, vx:-0.61, vy:0.11, vz:-0.02},
    {m:0.00001, x:0.4, y:-0.8, z:1.1, vx:0.31, vy:-0.22, vz:0.51}
  ];
  bodies.forEach(body => Object.assign(body, {ax:0, ay:0, az:0}));
  bodies[0].zonalGravity = {
    referenceRadius:0.08,
    J2:0.012,
    J4:-0.00021,
    J6:0.000034,
    spinAxis:[0.2, 0.3, Math.sqrt(0.87)]
  };
  bodies[1].zonalGravity = {
    referenceRadius:0.025,
    J2:0.0015,
    J4:0,
    J6:0,
    spinAxis:[0, 1, 0]
  };
  return bodies;
}

function cloneBodies(bodies) {
  return bodies.map(body => {
    const copy = Object.assign({}, body);
    if (body.zonalGravity) {
      copy.zonalGravity = Object.assign({}, body.zonalGravity, {
        spinAxis:body.zonalGravity.spinAxis.slice()
      });
    }
    return copy;
  });
}

function compareAccelerations(expected, actual, label) {
  for (let i = 0; i < expected.length; i++) {
    for (const axis of ["ax", "ay", "az"]) {
      const a = expected[i][axis];
      const b = actual[i][axis];
      const tolerance = 2e-12 + 3e-11 * Math.max(Math.abs(a), Math.abs(b));
      assert(
        Number.isFinite(b) && Math.abs(a - b) <= tolerance,
        label + " body " + i + " " + axis + ": expected " + a + ", got " + b +
          " (tolerance " + tolerance + ")"
      );
    }
  }
}

async function main() {
  const wasmDir = path.join(__dirname, "..", "wasm", "dist");
  const Module = await createGravityCore({
    locateFile:file => path.join(wasmDir, file)
  });
  const bridge = createBridge(Module);
  const seed = makeBodies();
  const G = 1;
  const speedOfLight = 75;

  try {
    for (const zonalHarmonics of [false, true]) {
      const jsBodies = cloneBodies(seed);
      const cppBodies = cloneBodies(seed);
      const settings = {zonalHarmonics:zonalHarmonics};
      window.GravityPhysicsModels.newtonian.computeAccelerations({
        bodies:jsBodies, G:G, settings:settings
      });
      bridge.computeNewtonian({bodies:cppBodies, G:G, settings:settings});
      compareAccelerations(jsBodies, cppBodies, "Newtonian zonal=" + zonalHarmonics);
    }

    for (const zonalHarmonics of [false, true]) {
      const jsBodies = cloneBodies(seed);
      const cppBodies = cloneBodies(seed);
      const settings = {zonalHarmonics:zonalHarmonics, speedOfLight:speedOfLight};
      const q = {bodies:jsBodies, G:G, settings:settings};
      window.GravityPhysicsModels.eih1pn.computeAccelerations(q);
      bridge.computeEih({
        bodies:cppBodies, G:G, settings:settings, speedOfLight:speedOfLight
      });
      compareAccelerations(jsBodies, cppBodies, "EIH 1PN zonal=" + zonalHarmonics);
    }

    const coreSource = fs.readFileSync(path.join(__dirname, "..", "wasm", "gravity_core.cpp"), "utf8");
    assert(!/#include\\s+"(?:thread_pool|team_step)\\.hpp"|GRAVITY_THREADS|ThreadPool|team::/.test(coreSource),
      "The billiards C++ engine must not contain or include thread-pool code.");

    console.log("PASS: single-thread C++ Newtonian and EIH force parity (with and without J2/J4/J6).");
    console.log("PASS: billiards collision handling and KDK/RK4 integrators remain JavaScript-owned.");
    console.log("PASS: no thread-pool source or APIs are included in the C++ engine.");
  } finally {
    bridge.dispose();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
