"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
global.window=global;
const load=file=>(0,eval)(fs.readFileSync(path.join(__dirname,"..",file),"utf8"));
load("presets/solar-system-ephemeris.js");
load("physics/newtonian.js");
load("physics/elastic-collisions.js");
load("integrators/leapfrog-kdk.js");

const ep=window.SOLAR_SYSTEM_EPHEMERIS;
const sourceSun=ep.bodies.find(body=>body.name==="Sun");
const sourceMercury=ep.bodies.find(body=>body.name==="Mercury");
assert.ok(sourceSun&&sourceMercury,"The real Solar System ephemeris must contain the Sun and Mercury.");
const G=1,outerStep=0.01,duration=4.5,restitution=1,sunMassFactor=100;

function makeBodies(includeCollision=true){
 return [sourceSun,sourceMercury].map((source,index)=>({
  name:source.name,star:source.kind==="star",
  m:source.massUnits*(index===0?sunMassFactor:1),
  x:source.x,y:source.y,z:source.z,
  vx:source.vx,vy:source.vy,vz:source.vz,
  ax:0,ay:0,az:0,
  solidRadius:includeCollision?(source.visualRadius/(ep.visualRadiusFactor||20)*(index===0?Math.cbrt(sunMassFactor):1)):0
 }));
}
function specificEnergy(bodies){
 const a=bodies[0],b=bodies[1];
 const r=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
 const vx=b.vx-a.vx,vy=b.vy-a.vy,vz=b.vz-a.vz;
 return 0.5*(vx*vx+vy*vy+vz*vz)-G*(a.m+b.m)/r;
}
function run(substeps,adaptive,eta=0.02,includeCollision=true){
 const bodies=makeBodies(includeCollision),initialEnergy=specificEnergy(bodies);
 const collisions=window.GravityCollisionModels.elasticSpheres;
 let accelerationValid=false,impactCount=0,usedSubsteps=0;
 function computeAccelerations(){
  window.GravityPhysicsModels.newtonian.computeAccelerations({
   bodies:bodies,G:G,settings:{zonalHarmonics:false}
  });
  accelerationValid=true;
 }
 function collide(){
  const result=collisions.resolveOverlaps({bodies:bodies,massRadiusScale:1.2,restitution:restitution});
  impactCount+=result.impacts;
  if(result.changed)accelerationValid=false;
 }
 function driftWithCollisions(dt){
  const result=collisions.drift({
   bodies:bodies,massRadiusScale:1.2,restitution:restitution,timeStep:dt
  });
  impactCount+=result.impacts;
 }
 const wholeSteps=Math.round(duration/outerStep);
 for(let outer=0;outer<wholeSteps;outer++){
  const result=window.GravityIntegrators.leapfrogKDK.advance({
   bodies:bodies,timeStep:outerStep,substeps:substeps,
   adaptiveTimeStep:adaptive,adaptiveEta:eta,adaptiveProximityFactor:4,
   adaptiveCollisionRadiusScale:1.2,adaptiveStarEncountersOnly:true,maxAdaptiveSubsteps:16384,
   accelerationIsValid:()=>accelerationValid,
   computeAccelerations:computeAccelerations,
   collide:collide,
   driftWithCollisions:driftWithCollisions
  });
  usedSubsteps+=result.substepsUsed;
  collide();
 }
 if(includeCollision)assert.ok(impactCount>0,"The mass-jump encounter must produce a physical Sun-Mercury collision.");
 else assert.equal(impactCount,0,"The no-collision control must remain collision-free.");
 const finalEnergy=specificEnergy(bodies);
 return {
  initialEnergy:initialEnergy,finalEnergy:finalEnergy,
  absoluteEnergyError:Math.abs(finalEnergy-initialEnergy),
  relativeEnergyError:Math.abs((finalEnergy-initialEnergy)/initialEnergy),
  impacts:impactCount,usedSubsteps:usedSubsteps,
  finalDistance:Math.hypot(bodies[1].x-bodies[0].x,bodies[1].y-bodies[0].y,bodies[1].z-bodies[0].z)
 };
}

const fixed={};
for(const n of [4,16,32,64])fixed[n]=run(n,false);
const adaptive=run(4,true,0.00015);
const reference=run(4096,false,0.02,true);
const noCollisionReference=run(4096,false,0.02,false);

console.log("Sun mass jump test: solar ephemeris velocities unchanged; Sun mass x100; Sun radius scaled by cbrt(100) as in the UI; star-only proximity gating; e=1.");
for(const n of [4,16,32,64])console.log("fixed "+n+": "+JSON.stringify(fixed[n]));
console.log("adaptive: "+JSON.stringify(adaptive));
console.log("reference 4096 with collision: "+JSON.stringify(reference));
console.log("reference 4096 without collision: "+JSON.stringify(noCollisionReference));
assert.ok(adaptive.usedSubsteps>4*duration/outerStep,"Adaptive KDK must actually refine steps during the close approach.");
assert.ok(adaptive.relativeEnergyError<fixed[4].relativeEnergyError,
 "Adaptive KDK must improve on the production four-substep energy error.");
assert.ok(adaptive.relativeEnergyError<fixed[64].relativeEnergyError,
 "Adaptive KDK must improve on fixed 64-substep energy error.");
assert.ok(adaptive.relativeEnergyError<1e-3,
 "Adaptive KDK relative two-body energy error must remain below 0.1%.");
assert.ok(noCollisionReference.relativeEnergyError<1e-5,
 "The collision-free 4096-substep control must demonstrate KDK convergence.");
console.log("PASS: adaptive KDK converges the physical Sun-impact encounter without changing normal base steps.");
