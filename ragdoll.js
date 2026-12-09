import {createPhysicsEffects} from './physics-effects.js';
import * as C from 'cannon-es';
import {AnimationMixer,LoopOnce,Vector3,Quaternion,VectorKeyframeTrack,QuaternionKeyframeTrack} from 'three';
import {sceneBindings,portableClip,targetOf} from './animation-tools.js';
import {humanoidRoles} from './skeleton-profiles.js';
const cv=v=>new C.Vec3(v.x,v.y,v.z);
const rolesWanted=['hips','spine','chest','upperChest','neck','head','upperArm_l','lowerArm_l','hand_l','upperArm_r','lowerArm_r','hand_r','upperLeg_l','lowerLeg_l','foot_l','upperLeg_r','lowerLeg_r','foot_r'];

// Approximate rigid-body rig. Original mesh/skeleton is never changed.
export function bakeRagdoll(clip,root,{weight=1,push=1,seconds=3,selfCollision=false,effects={}}={}){
 if(!Number.isFinite(weight)||weight<0||weight>1||!Number.isFinite(push)||Math.abs(push)>5||!Number.isFinite(seconds)||seconds<.1||seconds>10)throw Error('Simulación: duración 0,1–10 s, influencia 0–100 % e impulso entre -5 y 5.');
 if(typeof selfCollision!=='boolean')throw Error('Autocolisión inválida.');
 const copy=root.clone(true),bindings=sceneBindings(copy),source=portableClip(clip,bindings),{roles}=humanoidRoles(bindings);
 for(const role of ['hips','head','upperLeg_l','lowerLeg_l','foot_l','upperLeg_r','lowerLeg_r','foot_r','upperArm_l','lowerArm_l','hand_l','upperArm_r','lowerArm_r','hand_r'])if(!roles[role])throw Error('Muñeco de trapo requiere el hueso reconocido: '+role);
 const mixer=new AnimationMixer(copy),action=mixer.clipAction(source);action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();mixer.setTime(0);copy.updateMatrixWorld(true);
 const nodes=new Map(rolesWanted.filter(r=>roles[r]).map(r=>[bindings.nodes.get(roles[r]),r]));
 const entries=[];copy.traverse(n=>{if(nodes.has(n))entries.push({node:n,role:nodes.get(n)})});
 const feet=['foot_l','foot_r'].map(r=>bindings.nodes.get(roles[r]).getWorldPosition(new Vector3()));
 const top=bindings.nodes.get(roles.head).getWorldPosition(new Vector3()),bottom=Math.min(...feet.map(p=>p.y)),height=top.y-bottom;
 if(!Number.isFinite(height)||height<=1e-5)throw Error('El personaje debe estar erguido, con Y vertical, al comenzar el clip.');
 const unit=height/1.65,radius=unit*.065,world=new C.World({gravity:new C.Vec3(0,-9.81*unit,0)});world.solver.iterations=60;world.solver.tolerance=1e-8;
 world.defaultContactMaterial.friction=.65;world.defaultContactMaterial.restitution=.05;
 const floorY=bottom-radius,ground=new C.Body({mass:0,shape:new C.Plane(),collisionFilterGroup:1,collisionFilterMask:-1});ground.quaternion.setFromEuler(-Math.PI/2,0,0);ground.position.y=floorY;world.addBody(ground);
 const byNode=new Map();
 for(const entry of entries){const {node,role}=entry,scale=node.getWorldScale(new Vector3());if(Math.min(scale.x,scale.y,scale.z)<=0||Math.max(scale.x,scale.y,scale.z)-Math.min(scale.x,scale.y,scale.z)>1e-4*Math.max(scale.x,scale.y,scale.z))throw Error('La simulación requiere escalas uniformes positivas.');
 const p=node.getWorldPosition(new Vector3()),q=node.getWorldQuaternion(new Quaternion()),body=new C.Body({mass:role==='hips'?6:role==='head'?2:1,position:cv(p),quaternion:new C.Quaternion(q.x,q.y,q.z,q.w),linearDamping:.15,angularDamping:.3,collisionFilterGroup:1 << (entries.indexOf(entry)+1),collisionFilterMask:1});
 body.addShape(new C.Sphere(role==='head'?radius*1.7:radius));world.addBody(body);entry.body=body;entry.positions=[];entry.rotations=[];byNode.set(node,entry);
 }
 for(const entry of entries){if(entry.role==='hips')continue;let parent=entry.node.parent;while(parent&&!byNode.has(parent))parent=parent.parent;if(!parent)throw Error('Esqueleto desconectado: '+entry.role);const a=byNode.get(parent).body,b=entry.body,delta=b.position.vsub(a.position),length=delta.length();if(length<unit*.001)throw Error('Articulaciones coincidentes: '+entry.role);
 const pivot=a.quaternion.conjugate().vmult(delta),axis=delta.scale(1/length),axisA=a.quaternion.conjugate().vmult(axis),axisB=b.quaternion.conjugate().vmult(axis);
 const narrow=/^(lowerArm|lowerLeg)/.test(entry.role);world.addConstraint(new C.ConeTwistConstraint(a,b,{pivotA:pivot,pivotB:new C.Vec3(),axisA,axisB,angle:narrow?Math.PI/3:Math.PI/4,twistAngle:narrow?Math.PI/12:Math.PI/6,maxForce:1e7,collideConnected:false}));
 // A row of spheres follows each segment, approximating its collision volume.
 for(let i=1;i<=3;i++)a.addShape(new C.Sphere(radius*.8),pivot.scale(i/4));
 }
 // Ignore neighboring joints (graph distance <=2); distant segments may collide.
 if(selfCollision){const neighbors=new Map(entries.map(e=>[e.body,new Set()]));for(const joint of world.constraints){neighbors.get(joint.bodyA).add(joint.bodyB);neighbors.get(joint.bodyB).add(joint.bodyA)}for(const a of entries)for(const b of entries){if(a===b||neighbors.get(a.body).has(b.body)||[...neighbors.get(a.body)].some(n=>neighbors.get(n).has(b.body)))continue;a.body.collisionFilterMask|=b.body.collisionFilterGroup}}
 const pelvis=byNode.get(bindings.nodes.get(roles.hips)).body;pelvis.velocity.z=push*unit;
 const duration=Math.min(seconds,source.duration),steps=Math.ceil(duration*30),times=[];let maxJointError=0,minClearance=Infinity,selfContacts=0;
 const external=createPhysicsEffects(world,entries,unit,pelvis.position.clone(),floorY,effects,duration);
 try{for(let i=0;i<=steps;i++){const time=Math.min(i/30,duration),prev=Math.min(Math.max(0,i-1)/30,duration);if(i)for(let j=0;j<8;j++){external.step(prev+j*(time-prev)/8);world.step((time-prev)/8);external.afterStep()}
 for(const [name,node] of bindings.nodes){if(!node)continue;for(const property of ['position','quaternion','scale'])node[property].fromArray(bindings.rest.get(name+'.'+property))}for(const track of source.tracks){const key=targetOf(track.name);bindings.nodes.get(key.nodeName)[key.propertyName].fromArray(track.createInterpolant().evaluate(time))}copy.updateMatrixWorld(true);const animated=new Map(entries.map(e=>[e.node,{p:e.node.position.clone(),q:e.node.quaternion.clone()}]));times.push(time);
 for(const e of entries){const {node,body}=e,p=new Vector3(body.position.x,body.position.y,body.position.z),q=new Quaternion(body.quaternion.x,body.quaternion.y,body.quaternion.z,body.quaternion.w);if(node.parent){node.parent.updateWorldMatrix(true,false);node.parent.worldToLocal(p);q.premultiply(node.parent.getWorldQuaternion(new Quaternion()).invert())}node.position.copy(p);node.quaternion.copy(q);node.updateWorldMatrix(false,false);e.positions.push(...p.toArray());e.rotations.push(...q.toArray());}
 // Blend local transforms only after extracting the full physical pose.
 for(const e of entries){const base=animated.get(e.node),p=new Vector3().fromArray(e.positions,e.positions.length-3).lerp(base.p,1-weight),q=new Quaternion().fromArray(e.rotations,e.rotations.length-4).slerp(base.q,1-weight);e.positions.splice(-3,3,...p.toArray());e.rotations.splice(-4,4,...q.toArray());}
 for(const contact of world.contacts)if(contact.bi.mass>0&&contact.bj.mass>0)selfContacts++;
 for(const constraint of world.constraints){const a=constraint.bodyA.pointToWorldFrame(constraint.pivotA),b=constraint.bodyB.pointToWorldFrame(constraint.pivotB);maxJointError=Math.max(maxJointError,a.distanceTo(b)/unit)}
 for(const e of entries)for(let s=0;s<e.body.shapes.length;s++){const center=e.body.pointToWorldFrame(e.body.shapeOffsets[s]);minClearance=Math.min(minClearance,(center.y-e.body.shapes[s].radius-floorY)/unit)}
 }
 const result=source.clone();result.duration=duration;result.name=source.name+' · muñeco de trapo';const replaced=new Set(entries.map(e=>e.node.name));result.tracks=result.tracks.filter(t=>{const p=targetOf(t.name);return !replaced.has(p.nodeName)||p.propertyName==='scale'});
 for(const e of entries){result.tracks.push(new VectorKeyframeTrack(e.node.name+'.position',times,e.positions),new QuaternionKeyframeTrack(e.node.name+'.quaternion',times,e.rotations))}
 result.trim();result.ragdollReport={bodies:entries.length,joints:world.constraints.length,maxJointError,minClearance,floorY,unit,selfCollision,selfContacts,effects:external.report};portableClip(result,bindings);return result;
 }finally{mixer.stopAllAction();mixer.uncacheRoot(copy)}
}




