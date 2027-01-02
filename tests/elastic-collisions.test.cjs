"use strict";
const assert=require("node:assert/strict");
global.window=global;
require("../physics/elastic-collisions.js");
const model=GravityCollisionModels.elasticSpheres;
function body(id,m,x,vx,y=0,vy=0,z=0,vz=0,radius=0.5){
 return{id,m,x,y,z,vx,vy,vz,ax:0,ay:0,az:0,solidRadius:radius};
}
function total(bodies){
 return{
  px:bodies.reduce((s,b)=>s+b.m*b.vx,0),
  py:bodies.reduce((s,b)=>s+b.m*b.vy,0),
  pz:bodies.reduce((s,b)=>s+b.m*b.vz,0),
  energy:bodies.reduce((s,b)=>s+0.5*b.m*(b.vx*b.vx+b.vy*b.vy+b.vz*b.vz),0)
 };
}
function close(a,b,tol=1e-10){assert.ok(Math.abs(a-b)<=tol, `${a} differs from ${b}`)}
function resolve(bodies,restitution=1){return model.resolveOverlaps({bodies,massRadiusScale:1.2,restitution})}

// Equal-mass head-on impact: billiard-ball velocity exchange.
{
 const bodies=[body(1,1,-0.5,1),body(2,1,0.5,-1)];
 const before=total(bodies),result=resolve(bodies,1);
 close(bodies[0].vx,-1);close(bodies[1].vx,1);
 close(total(bodies).px,before.px);close(total(bodies).energy,before.energy);
 assert.equal(result.impacts,1);
 assert.ok(bodies[1].x-bodies[0].x>=1);
}

// Unequal masses conserve total momentum and kinetic energy at e=1.
{
 const bodies=[body(1,2,-0.5,3),body(2,1,0.5,-1)];
 const before=total(bodies);resolve(bodies,1);
 const after=total(bodies);
 close(after.px,before.px);close(after.energy,before.energy);
 close(bodies[0].vx,1/3);close(bodies[1].vx,13/3);
}

// A zero-restitution impact removes relative normal speed but does not merge bodies.
{
 const bodies=[body(1,1,-0.5,2),body(2,1,0.5,-2)];
 resolve(bodies,0);close(bodies[0].vx,bodies[1].vx);
 assert.equal(bodies.length,2);
}

// A genuinely oblique 3D impact changes only the normal component and preserves tangential motion.
{
 const bodies=[
  body(1,1,-0.3,1,-0.24,0,-0.32,0),
  body(2,1,0.3,-1,0.24,0,0.32,0)
 ];
 const before=total(bodies),result=resolve(bodies,1);
 close(bodies[0].vx,0.28);close(bodies[0].vy,-0.576);close(bodies[0].vz,-0.768);
 close(bodies[1].vx,-0.28);close(bodies[1].vy,0.576);close(bodies[1].vz,0.768);
 close(total(bodies).px,before.px);close(total(bodies).py,before.py);close(total(bodies).pz,before.pz);
 close(total(bodies).energy,before.energy);
 assert.equal(result.impacts,1);
}

// Swept-sphere drift detects a fast head-on collision that would tunnel through in one frame.
{
 const bodies=[body(1,1,-2,10),body(2,1,2,-10)];
 const result=model.drift({bodies,massRadiusScale:1.2,restitution:1,timeStep:0.2});
 close(bodies[0].vx,-10);close(bodies[1].vx,10);
 close(bodies[0].x,-1);close(bodies[1].x,1);assert.equal(result.impacts,1);
}

// Exact coordinate overlap remains finite and separates along the relative-motion direction.
{
 const bodies=[body(1,1,0,1),body(2,1,0,-1)],result=resolve(bodies,1);
 assert.equal(result.impacts,1);
 assert.ok(bodies.every(b=>[b.x,b.y,b.z,b.vx,b.vy,b.vz].every(Number.isFinite)));
 assert.ok(Math.hypot(bodies[1].x-bodies[0].x,bodies[1].y-bodies[0].y,bodies[1].z-bodies[0].z)>=1);
 close(bodies[0].vx,-1);close(bodies[1].vx,1);
}

// Bodies already moving apart are only depenetrated, not struck a second time.
{
 const bodies=[body(1,1,-0.4,-1),body(2,1,0.4,1)],result=resolve(bodies,1);
 assert.equal(result.impacts,0);close(bodies[0].vx,-1);close(bodies[1].vx,1);
 assert.ok(bodies[1].x-bodies[0].x>=1);
}

// The Newtonian KDK integrator routes its drift through the continuous collision solver.
{
 require("../integrators/leapfrog-kdk.js");
 const bodies=[body(1,1,-2,10),body(2,1,2,-10)];
 GravityIntegrators.leapfrogKDK.advance({
  bodies,timeStep:0.2,substeps:1,
  accelerationIsValid:()=>true,
  computeAccelerations:()=>{bodies.forEach(b=>{b.ax=0;b.ay=0;b.az=0})},
  collide:()=>model.resolveOverlaps({bodies,massRadiusScale:1.2,restitution:1}),
  driftWithCollisions:dt=>model.drift({bodies,massRadiusScale:1.2,restitution:1,timeStep:dt})
 });
 close(bodies[0].vx,-10);close(bodies[1].vx,10);
 close(bodies[0].x,-1);close(bodies[1].x,1);
}
// A fast planet rebounds from a 3D table wall instead of crossing it.
const arena={center:[0,0,0],axes:[[1,0,0],[0,1,0],[0,0,1]],halfSize:[5,5,5]};
{
 const bodies=[body(1,1,4,10)];
 const result=model.drift({bodies,massRadiusScale:1.2,restitution:1,timeStep:0.2,arena});
 close(bodies[0].vx,-10);close(bodies[0].x,3);
 assert.equal(result.impacts,1);
 assert.ok(Math.abs(bodies[0].x)<=arena.halfSize[0]-0.5);
}

// A full KDK step must route a Studio-table wall impact through swept collision drift.
{
 const bodies=[body(1,1,4,10)];
 GravityIntegrators.leapfrogKDK.advance({
  bodies,timeStep:0.2,substeps:1,
  accelerationIsValid:()=>true,
  computeAccelerations:()=>{bodies.forEach(b=>{b.ax=0;b.ay=0;b.az=0})},
  collide:()=>model.resolveOverlaps({bodies,massRadiusScale:1.2,restitution:1}),
  driftWithCollisions:dt=>model.drift({bodies,massRadiusScale:1.2,restitution:1,timeStep:dt,arena})
 });
 close(bodies[0].vx,-10);close(bodies[0].x,3);
}

// Multiple wall rebounds inside one drift interval are all resolved.
{
 const bodies=[body(1,1,0,20)];
 const result=model.drift({bodies,massRadiusScale:1.2,restitution:1,timeStep:1,arena});
 close(bodies[0].x,2);close(bodies[0].vx,20);
 assert.equal(result.impacts,2);
}

// The arena uses its own orthogonal world-space axes, independent of global XYZ.
{
 const q=Math.SQRT1_2;
 const rotated={
  center:[0,0,0],
  axes:[[q,q,0],[-q,q,0],[0,0,1]],
  halfSize:[5,5,5]
 };
 const bodies=[body(1,1,4*q,10*q,4*q,10*q)];
 const result=model.drift({bodies,massRadiusScale:1.2,restitution:1,timeStep:0.2,arena:rotated});
 close(bodies[0].vx,-10*q);close(bodies[0].vy,-10*q);
 assert.equal(result.impacts,1);
}

console.log("Elastic sphere collision and continuous-drift regressions passed.");
