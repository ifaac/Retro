(function(root){
"use strict";
var models=root.GravityCollisionModels||(root.GravityCollisionModels=Object.create(null));
function inverseMass(body){return Number.isFinite(body.m)&&body.m>0?1/body.m:0}
function read(q){
 var bodies=q.bodies||[],scale=q.massRadiusScale;
 if(!Number.isFinite(scale)||scale<0)throw new Error("Elastic collision mass-radius scale must be non-negative.");
 var restitution=q.restitution==null?1:q.restitution;
 if(!Number.isFinite(restitution)||restitution<0||restitution>1)throw new Error("Coefficient of restitution must be between zero and one.");
 var radii=bodies.map(function(body){
  var radius=body.solidRadius!=null?body.solidRadius:scale*Math.cbrt(body.m);
  if(!Number.isFinite(radius)||radius<0)throw new Error("Elastic collision radii must be finite and non-negative.");
  return radius;
 });
 return{bodies:bodies,radii:radii,restitution:restitution};
}
function normal(a,b,dx,dy,dz,distance){
 if(distance>1e-14)return[dx/distance,dy/distance,dz/distance];
 var vx=b.vx-a.vx,vy=b.vy-a.vy,vz=b.vz-a.vz,speed=Math.hypot(vx,vy,vz);
 if(speed>1e-14)return[-vx/speed,-vy/speed,-vz/speed];
 return[1,0,0];
}
function impulse(a,b,n,restitution){
 var ia=inverseMass(a),ib=inverseMass(b),sum=ia+ib;
 if(!(sum>0))return false;
 var rvx=b.vx-a.vx,rvy=b.vy-a.vy,rvz=b.vz-a.vz;
 var vn=rvx*n[0]+rvy*n[1]+rvz*n[2];
 if(!(vn<0))return false;
 var magnitude=-(1+restitution)*vn/sum;
 a.vx-=magnitude*ia*n[0];a.vy-=magnitude*ia*n[1];a.vz-=magnitude*ia*n[2];
 b.vx+=magnitude*ib*n[0];b.vy+=magnitude*ib*n[1];b.vz+=magnitude*ib*n[2];
 return true;
}
function separate(a,b,n,penetration,radiusSum){
 var ia=inverseMass(a),ib=inverseMass(b),sum=ia+ib;
 if(!(sum>0))return false;
 var slop=Math.max(1e-12,radiusSum*1e-10),distance=Math.max(0,penetration)+slop;
 var moveA=distance*ia/sum,moveB=distance*ib/sum;
 a.x-=moveA*n[0];a.y-=moveA*n[1];a.z-=moveA*n[2];
 b.x+=moveB*n[0];b.y+=moveB*n[1];b.z+=moveB*n[2];
 return true;
}
function resolveOverlaps(q){
 var state=read(q),bodies=state.bodies,radii=state.radii,changed=false,impacts=0;
 var passes=Math.max(4,Math.min(64,bodies.length*4));
 for(var pass=0;pass<passes;pass++){
  var moved=false;
  for(var i=0;i<bodies.length;i++)for(var j=i+1;j<bodies.length;j++){
   var a=bodies[i],b=bodies[j],radiusSum=radii[i]+radii[j];
   if(!(radiusSum>0))continue;
   var dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,distance=Math.hypot(dx,dy,dz);
   var tolerance=Math.max(1e-12,radiusSum*1e-12),penetration=radiusSum-distance;
   if(penetration < -tolerance)continue;
   var n=normal(a,b,dx,dy,dz,distance);
   if(impulse(a,b,n,state.restitution))impacts++;
   if(penetration>0&&separate(a,b,n,penetration,radiusSum))moved=true;
   if(penetration>0||distance<=radiusSum+tolerance)changed=true;
  }
  if(!moved)break;
 }
 return{bodies:bodies,changed:changed,impacts:impacts};
}
function advanceAll(bodies,duration){
 if(duration===0)return;
 for(var i=0;i<bodies.length;i++){
  var body=bodies[i];
  body.x+=body.vx*duration;body.y+=body.vy*duration;body.z+=body.vz*duration;
 }
}
function drift(q){
 var state=read(q),bodies=state.bodies,radii=state.radii,dt=q.timeStep;
 if(!Number.isFinite(dt)||dt<0)throw new Error("Elastic collision drift needs a finite, non-negative timestep.");
 if(dt===0)return resolveOverlaps(q);
 var initial=resolveOverlaps(q);
 var remaining=dt,events=initial.impacts,n=bodies.length;
 var maxEvents=Math.max(256,Math.min(8192,n*n*64));
 var timeTolerance=Math.max(1e-13,dt*1e-12);
 while(remaining>timeTolerance){
  var bestTime=Infinity,bestI=-1,bestJ=-1;
  for(var i=0;i<n;i++)for(var j=i+1;j<n;j++){
   var radiusSum=radii[i]+radii[j];
   if(!(radiusSum>0))continue;
   var a=bodies[i],b=bodies[j];
   var rx=b.x-a.x,ry=b.y-a.y,rz=b.z-a.z;
   var vx=b.vx-a.vx,vy=b.vy-a.vy,vz=b.vz-a.vz;
   var vv=vx*vx+vy*vy+vz*vz,rv=rx*vx+ry*vy+rz*vz;
   if(!(vv>0)||!(rv<0))continue;
   var c=rx*rx+ry*ry+rz*rz-radiusSum*radiusSum,tau;
   var contactTolerance=Math.max(1e-14,radiusSum*radiusSum*1e-12);
   if(c<=contactTolerance){
    tau=0;
   }else{
    var discriminant=rv*rv-vv*c;
    if(discriminant<0)continue;
    tau=(-rv-Math.sqrt(Math.max(0,discriminant)))/vv;
    if(tau< -timeTolerance||tau>remaining+timeTolerance)continue;
    tau=Math.max(0,tau);
   }
   if(tau<bestTime){bestTime=tau;bestI=i;bestJ=j;}
  }
  if(bestI<0){advanceAll(bodies,remaining);remaining=0;break;}
  if(bestTime>0){advanceAll(bodies,bestTime);remaining-=bestTime;}
  var first=bodies[bestI],second=bodies[bestJ];
  var nx=second.x-first.x,ny=second.y-first.y,nz=second.z-first.z;
  var distance=Math.hypot(nx,ny,nz),radiusTotal=radii[bestI]+radii[bestJ];
  var direction=normal(first,second,nx,ny,nz,distance);
  var impacted=impulse(first,second,direction,state.restitution);
  if(impacted)events++;
  if(distance<radiusTotal)separate(first,second,direction,radiusTotal-distance,radiusTotal);
  if(events>maxEvents)throw new Error("Elastic collision event limit exceeded; reduce the timestep or body speeds.");
  /* A zero-time candidate that cannot produce an impulse is a numerical grazing contact. */
  if(bestTime===0&&!impacted&&remaining>0){
   var nudge=Math.min(remaining,timeTolerance*2);
   advanceAll(bodies,nudge);remaining-=nudge;
  }
 }
 if(remaining>0)advanceAll(bodies,remaining);
 return{bodies:bodies,changed:initial.changed||events>0,impacts:events};
}
models.elasticSpheres={resolveOverlaps:resolveOverlaps,drift:drift};
})(window);
