(function(root){
"use strict";
var integrators=root.GravityIntegrators||(root.GravityIntegrators=Object.create(null));

function pairLimitedStep(a,b,limit,eta,proximity,radiusScale){
 var dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
 var distance=Math.hypot(dx,dy,dz);
 if(!(distance>0))return limit;
 var radiusA=a.solidRadius!=null?a.solidRadius:radiusScale*Math.cbrt(Math.max(0,a.m));
 var radiusB=b.solidRadius!=null?b.solidRadius:radiusScale*Math.cbrt(Math.max(0,b.m));
 var contactRadius=radiusA+radiusB;
 if(!(contactRadius>0)||distance>contactRadius*proximity)return limit;
 /* Relative acceleration captures the local pair dynamical timescale:
    omega^2 ~= |a_b-a_a| / r, so dt*omega stays below eta. */
 var ax=b.ax-a.ax,ay=b.ay-a.ay,az=b.az-a.az;
 var relativeAcceleration=Math.hypot(ax,ay,az);
 if(!(relativeAcceleration>0)||!Number.isFinite(relativeAcceleration))return limit;
 return Math.min(limit,eta*Math.sqrt(distance/relativeAcceleration));
}
function stabilityLimitedStep(bodies,maximum,eta,proximity,radiusScale,starOnly){
 var limit=maximum,n=bodies.length,i,j,a,b;
 if(starOnly!==false){
  /* The Solar System has one star: inspect its encounters in O(N), not O(N²).
     Other pairs do not trigger this star-impact safety refinement. */
  for(i=0;i<n;i++){
   a=bodies[i];
   if(a.star!==true)continue;
   for(j=0;j<n;j++){
    if(i===j)continue;
    b=bodies[j];
    if(b.star===true&&j<i)continue;
    limit=pairLimitedStep(a,b,limit,eta,proximity,radiusScale);
   }
  }
  return limit;
 }
 for(i=0;i<n;i++){
  a=bodies[i];
  for(j=i+1;j<n;j++){
   b=bodies[j];
   limit=pairLimitedStep(a,b,limit,eta,proximity,radiusScale);
  }
 }
 return limit;
}

function kick(bodies,h){
 for(var i=0;i<bodies.length;i++){
  var body=bodies[i];
  body.vx+=body.ax*h;body.vy+=body.ay*h;body.vz+=body.az*h;
 }
}
function drift(bodies,dt){
 for(var i=0;i<bodies.length;i++){
  var body=bodies[i];
  body.x+=body.vx*dt;body.y+=body.vy*dt;body.z+=body.vz*dt;
 }
}
function prepare(q){
 if(q.collide)q.collide();
 if(q.resolveArena)q.resolveArena();
 if(!q.accelerationIsValid())q.computeAccelerations();
}

integrators.leapfrogKDK={advance:function(q){
 var b=q.bodies,sub=q.substeps,step=q.timeStep;
 if(!Number.isInteger(sub)||sub<1||!Number.isFinite(step)||step<=0)throw new Error("Leapfrog KDK needs a positive timestep and integer substep count.");

 if(q.adaptiveTimeStep===true){
  var eta=q.adaptiveEta==null?0.02:q.adaptiveEta;
  var maximum=q.maxAdaptiveSubsteps==null?16384:q.maxAdaptiveSubsteps;
  var proximity=q.adaptiveProximityFactor==null?4:q.adaptiveProximityFactor;
  var radiusScale=q.adaptiveCollisionRadiusScale==null?1.2:q.adaptiveCollisionRadiusScale;
  var starOnly=q.adaptiveStarEncountersOnly!==false;
  if(!Number.isFinite(eta)||eta<=0||eta>1)throw new Error("Adaptive KDK accuracy factor must be in (0, 1].");
  if(!Number.isInteger(maximum)||maximum<sub)throw new Error("Adaptive KDK maximum substeps must be an integer no smaller than the base substep count.");
  if(!Number.isFinite(proximity)||proximity<=1)throw new Error("Adaptive KDK proximity factor must be greater than one.");
  if(!Number.isFinite(radiusScale)||radiusScale<0)throw new Error("Adaptive KDK collision-radius scale must be non-negative.");
  var baseDt=step/sub,remaining=step,used=0;
  while(remaining>0){
   if(used>=maximum)throw new Error("Adaptive KDK exceeded its maximum substep count; reduce the outer timestep or increase the adaptive limit.");
   prepare(q);
   var dt=stabilityLimitedStep(b,Math.min(baseDt,remaining),eta,proximity,radiusScale,starOnly);
   if(!(dt>0)||!Number.isFinite(dt))throw new Error("Adaptive KDK could not select a positive finite timestep.");
   if(dt<step*1e-14)throw new Error("Adaptive KDK timestep became too small to advance safely.");
   var h=dt/2;
   kick(b,h);
   if(typeof q.driftWithCollisions==="function")q.driftWithCollisions(dt);
   else drift(b,dt);
   if(q.resolveArena)q.resolveArena();
   q.computeAccelerations();
   kick(b,h);
   remaining-=dt;
   if(remaining<step*1e-13)remaining=0;
   used++;
  }
  return {substepsUsed:used,adaptive:true};
 }

 var dt=step/sub,h=dt/2,i,k,x;
 for(k=0;k<sub;k++){
  prepare(q);
  for(i=0;i<b.length;i++){x=b[i];x.vx+=x.ax*h;x.vy+=x.ay*h;x.vz+=x.az*h}
  if(typeof q.driftWithCollisions==="function")q.driftWithCollisions(dt);
  else for(i=0;i<b.length;i++){x=b[i];x.x+=x.vx*dt;x.y+=x.vy*dt;x.z+=x.vz*dt}
  if(q.resolveArena)q.resolveArena();
  q.computeAccelerations();
  for(i=0;i<b.length;i++){x=b[i];x.vx+=x.ax*h;x.vy+=x.ay*h;x.vz+=x.az*h}
 }
 return {substepsUsed:sub,adaptive:false};
}};
})(window);
