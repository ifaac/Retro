# Gravity Simulator 3D — JavaScript Retro Build

This repository preserves the last verified JavaScript-runtime snapshot from the production simulator before the later production switch to implicit EIH KDK and the subsequent 64-substep KDK configuration.

**A note about intent:** I made this as a fun project for exploration and play. It is not intended to be taken seriously as a scientific tool or used to draw scientific conclusions.

**Source snapshot:** `ifaac/Gravity-Simulator-3D` commit `594a9d353d2e73bfd9caa5d9a99373cae6a2158c`  
**Date:** 2026-12-28  
**Historical commit:** https://github.com/ifaac/Gravity-Simulator-3D/commit/594a9d353d2e73bfd9caa5d9a99373cae6a2158c

## What this version runs

- The browser application computes physics in JavaScript. The entry point is `bootstrap.js`, which loads the JavaScript physics, integrator, preset, UI and engine modules.
- Newtonian gravity is unsoftened in every built-in preset and uses the original JavaScript leapfrog KDK integrator with each preset's own step settings. At every non-zero separation the monopole force follows the inverse-square point-mass law. At exact coordinate overlap, the undefined zero-separation pair force is skipped; it is not regularized. **Merge on collision is off by default:** overlapping bodies instead undergo hard-sphere elastic impacts, so you can play billiards with planets. The default coefficient of restitution is 1.00 (perfectly elastic), and the control can be reduced for less-bouncy impacts. Turn **Merge on collision** on to use the simplified overlap-merging model. Newtonian KDK uses swept-sphere collision checks during each drift substep to prevent fast bodies tunnelling through one another. The collision response is translational: bodies do not yet have spin or friction. For example, the Solar System preset uses 4 substeps and Sun–Earth–Moon uses 1.
- EIH 1PN uses the JavaScript fourth-order Runge–Kutta (RK4) integrator.
- This snapshot has no WebAssembly physics Worker and no selectable 64-substep KDK mode.

The C++/WebAssembly prototype that existed separately in the source repository at that time is deliberately not included here. This Retro repository is intended to keep the runnable JavaScript simulator distinct from the later Wasm/KDK work.

## Full-screen controls

The controls panel is hidden on first load so the simulation can use the full viewport. On desktop, move the pointer to the far-right edge to reveal it. Once open, it stays open while users select bodies, edit controls or move across the canvas; it closes only when the arrow tab is clicked or Escape is pressed. The slim arrow tab can also be clicked to close an open panel. After a manual close, the pointer must leave the right-edge reveal zone before edge hover can open it again, preventing an immediate reopen. On touch screens and narrow screens, tap the handle to open or close the bottom drawer.

## Run locally

Serve this directory over HTTP (rather than opening `index.html` as a `file://` URL). For example:

```bash
python -m http.server 8000
```

Then open http://localhost:8000/ in a browser.

This is a historical snapshot; changes here do not affect the production simulator repository.
