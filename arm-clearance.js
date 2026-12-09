import {segmentContact} from './arm-contact.js';
import {Object3D,Vector3,QuaternionKeyframeTrack} from 'three';
import {humanoidRoles,humanoidIKChains} from './skeleton-profiles.js';
import {targetOf,validateClip} from './animation-tools.js';
import {solveTwoBone} from './ik.js';

// An adjustable torso capsule, not triangle/cloth collision detection.
export function capsulePush(point,start,end,radius,fallback){
 const axis=end.clone().sub(start),length=axis.lengthSq();
 const center=start.clone().addScaledVector(axis,length?Math.max(0,Math.min(1,point.clone().sub(start).dot(axis)/length)):0);
 const normal=point.clone().sub(center),distance=normal.length();
 if(distance>=radius)return new Vector3();
 if(distance<1e-8)normal.copy(fallback).normalize();else normal.divideScalar(distance);
 return normal.multiplyScalar(radius-distance);
}
export function correctArmClearance(clip,bindings,{radiusRatio=.42,strength=1,betweenArms=true,againstTorso=true}={}){
 if(!Number.isFinite(radiusRatio)||radiusRatio<.15||radiusRatio>.8||!Number.isFinite(strength)||strength<0||strength>1)throw Error('Volumen o intensidad fuera de rango.');
 if(!Number.isFinite(clip.duration)||clip.duration<=0||clip.duration>120)throw Error('Corrección de brazos: clips de hasta 120 segundos.');
 validateClip(clip,bindings);
 const {roles}=humanoidRoles(bindings),chains=humanoidIKChains(bindings);
 const top=roles.upperChest||roles.chest;
 if(!roles.hips||!top||!chains.arm_l||!chains.arm_r)throw Error('Se necesitan cadera, pecho y ambas cadenas de brazos reconocidas.');
 const nodes=new Map(),rest=[];
 function copy(node){const out=new Object3D();out.name=node.name;
  for(const property of ['position','quaternion','scale'])out[property].fromArray(bindings.rest.get(node.name+'.'+property)||node[property].toArray());
  if(node.name)nodes.set(node.name,out);rest.push([out,out.position.clone(),out.quaternion.clone(),out.scale.clone()]);
  for(const child of node.children)out.add(copy(child));return out;
 }
 const root=copy(bindings.root),position=name=>nodes.get(name).getWorldPosition(new Vector3());
 root.updateMatrixWorld(true);
 const width=position(chains.arm_l[0]).distanceTo(position(chains.arm_r[0]));
 if(width<1e-6)throw Error('No se pudo estimar el ancho de hombros.');
 const radius=width*radiusRatio,margin=width*.06;
 const times=[...new Set([0,clip.duration,...Array.from({length:Math.ceil(clip.duration*30)},(_,i)=>i/30),...clip.tracks.flatMap(t=>Array.from(t.times).filter(t=>t<=clip.duration))].map(Math.fround))].sort((a,b)=>a-b);
 const channels=clip.tracks.map(track=>({target:targetOf(track.name),sample:track.createInterpolant()}));
 const handSegments=new Map();
 for(const id of ['arm_l','arm_r']){
  const hand=bindings.nodes.get(chains[id][2]),segments=[];
  hand.traverse(node=>{if(node!==hand&&node.isBone&&node.parent?.isBone&&nodes.has(node.name)&&nodes.has(node.parent.name))segments.push([nodes.get(node.parent.name),nodes.get(node.name),[.25,.5,.75,1]]);});
  handSegments.set(nodes.get(hand.name),segments);
 }
 const values=new Map([...chains.arm_l,...chains.arm_r].map(name=>[name,[]]));
 const armPairSamples=[];
 let armPairCorrected=0,armPairResidual=0,armPairBeforeMax=0,armPairAfterMax=0;
 let correctedSamples=0,residualSamples=0,beforeMax=0,afterMax=0;
 const penetration=(chain,start,end,fallback)=>{
  let deepest=new Vector3();
  // Exclude the shoulder itself: it naturally borders the torso.
  for(const [a,b,steps] of [[chain[0],chain[1],[.5,.75,1]],[chain[1],chain[2],[0,.25,.5,.75,1]],...handSegments.get(chain[2])]){
   const p=a.getWorldPosition(new Vector3()),q=b.getWorldPosition(new Vector3());
   for(const u of steps){const push=capsulePush(p.clone().lerp(q,u),start,end,radius+margin,fallback);if(push.lengthSq()>deepest.lengthSq())deepest=push;}
  }return deepest;
 };
 for(const time of times){
  for(const [n,p,q,s] of rest){n.position.copy(p);n.quaternion.copy(q);n.scale.copy(s);}
  for(const {target,sample} of channels)nodes.get(target.nodeName)[target.propertyName].fromArray(sample.evaluate(time));
  root.updateMatrixWorld(true);
  const start=position(roles.hips),end=position(top),side=position(chains.arm_l[0]).sub(position(chains.arm_r[0])).normalize();
  if(againstTorso)for(const [id,sign] of [['arm_l',1],['arm_r',-1]]){
   const chain=chains[id].map(name=>nodes.get(name)),fallback=side.clone().multiplyScalar(sign);
   const original=chain.map(n=>n.quaternion.clone());
   const initial=penetration(chain,start,end,fallback).length();beforeMax=Math.max(beforeMax,initial);
   if(initial>width*1e-5&&strength>0){
    let best=initial,bestPose=original.map(q=>q.clone());
    for(let iteration=0;iteration<12;iteration++){
     const push=penetration(chain,start,end,fallback);if(push.length()<width*1e-5)break;
     const shoulder=chain[0].getWorldPosition(new Vector3()),elbow=chain[1].getWorldPosition(new Vector3()),hand=chain[2].getWorldPosition(new Vector3());
     const pole=elbow.sub(shoulder).addScaledVector(push,2);if(pole.lengthSq()<1e-10)pole.copy(fallback);
     solveTwoBone(...chain,hand.addScaledVector(push,1.15),pole);
     const remaining=penetration(chain,start,end,fallback).length();
     if(remaining<best){best=remaining;bestPose=chain.map(n=>n.quaternion.clone());}
    }
    for(let i=0;i<3;i++)chain[i].quaternion.copy(original[i]).slerp(bestPose[i],strength);
    root.updateMatrixWorld(true);
    if(best<initial-width*1e-5)correctedSamples++;
   }
   const remaining=penetration(chain,start,end,fallback).length();afterMax=Math.max(afterMax,remaining);if(remaining>width*.005)residualSamples++;
  }
  // Solve inter-arm contacts after torso clearance. Accept only poses that do
  // not increase either arm's torso penetration at the requested intensity.
  if(betweenArms){
   const arms=[chains.arm_l,chains.arm_r].map(names=>names.map(name=>nodes.get(name)));
   const segments=chain=>[[chain[0],chain[1],width*.10],[chain[1],chain[2],width*.085],...handSegments.get(chain[2]).map(([a,b])=>[a,b,width*.035])];
   const forward=new Vector3().crossVectors(side,end.clone().sub(start)).normalize();
   const contact=()=>{let deepest=new Vector3();for(const [a,b,r] of segments(arms[0]))for(const [c,d,q] of segments(arms[1])){
    const push=segmentContact(a.getWorldPosition(new Vector3()),b.getWorldPosition(new Vector3()),c.getWorldPosition(new Vector3()),d.getWorldPosition(new Vector3()),r+q,forward);
    if(push.lengthSq()>deepest.lengthSq())deepest=push;
   }return deepest;};
   const initial=contact().length(),base=arms.flat().map(n=>n.quaternion.clone());
   const limits=arms.map((chain,i)=>penetration(chain,start,end,side.clone().multiplyScalar(i?-1:1)).length());
   armPairBeforeMax=Math.max(armPairBeforeMax,initial);
   let best=initial,bestPose=base;
   if(initial>width*1e-5&&strength>0)for(let iteration=0;iteration<20;iteration++){
    const push=contact();if(push.length()<width*1e-5)break;
    for(let i=0;i<2;i++){
     const chain=arms[i],shift=push.clone().multiplyScalar(i?-.65:.65);
     const shoulder=chain[0].getWorldPosition(new Vector3()),elbow=chain[1].getWorldPosition(new Vector3()),hand=chain[2].getWorldPosition(new Vector3());
     const pole=elbow.sub(shoulder).addScaledVector(shift,2);if(pole.lengthSq()<1e-10)pole.copy(side);
     solveTwoBone(...chain,hand.add(shift),pole);
     // Reproject against the torso before considering this candidate.
     for(let j=0;j<4;j++){
      const out=penetration(chain,start,end,side.clone().multiplyScalar(i?-1:1));if(out.length()<=limits[i]+width*1e-5)break;
      const p=chain[1].getWorldPosition(new Vector3()).sub(chain[0].getWorldPosition(new Vector3())).addScaledVector(out,2);
      solveTwoBone(...chain,chain[2].getWorldPosition(new Vector3()).addScaledVector(out,1.15),p);
     }
    }
    const candidate=arms.flat().map(n=>n.quaternion.clone());
    arms.flat().forEach((n,i)=>n.quaternion.copy(base[i]).slerp(candidate[i],strength));root.updateMatrixWorld(true);
    const remaining=contact().length();
    if(remaining<best&&arms.every((chain,i)=>penetration(chain,start,end,side.clone().multiplyScalar(i?-1:1)).length()<=limits[i]+width*1e-5)){
     best=remaining;bestPose=arms.flat().map(n=>n.quaternion.clone());
    }
    arms.flat().forEach((n,i)=>n.quaternion.copy(candidate[i]));root.updateMatrixWorld(true);
   }
   // When crossed upper arms trap the local solver, try bounded elbow planes.
   if(best>width*.005&&strength>0){
    const up=end.clone().sub(start).normalize();
    for(const direction of [forward,forward.clone().negate(),up,up.clone().negate()])for(const amount of [.25,.5,.75]){
     arms.flat().forEach((n,i)=>n.quaternion.copy(base[i]));root.updateMatrixWorld(true);
     for(let i=0;i<2;i++){
      const chain=arms[i],shift=direction.clone().multiplyScalar(width*amount*(i?-1:1));
      const pole=chain[1].getWorldPosition(new Vector3()).sub(chain[0].getWorldPosition(new Vector3())).addScaledVector(shift,2);
      solveTwoBone(...chain,chain[2].getWorldPosition(new Vector3()).add(shift),pole);
      for(let j=0;j<8;j++){
       const push=penetration(chain,start,end,side.clone().multiplyScalar(i?-1:1));if(push.length()<=limits[i]+width*1e-5)break;
       const pole=chain[1].getWorldPosition(new Vector3()).sub(chain[0].getWorldPosition(new Vector3())).addScaledVector(push,2);
       solveTwoBone(...chain,chain[2].getWorldPosition(new Vector3()).addScaledVector(push,1.15),pole);
      }
     }
     arms.flat().forEach((n,i)=>n.quaternion.copy(base[i].clone().slerp(n.quaternion,strength)));root.updateMatrixWorld(true);
     const remaining=contact().length();
     if(remaining<best&&arms.every((chain,i)=>penetration(chain,start,end,side.clone().multiplyScalar(i?-1:1)).length()<=limits[i]+width*1e-5)){
      best=remaining;bestPose=arms.flat().map(n=>n.quaternion.clone());
     }
    }
   }
   arms.flat().forEach((n,i)=>n.quaternion.copy(bestPose[i]));root.updateMatrixWorld(true);
   if(best<initial-width*1e-5)armPairCorrected++;
   if(best>width*.005)armPairResidual++;
   armPairAfterMax=Math.max(armPairAfterMax,best);
   armPairSamples.push({time,before:initial,after:best});
  }
  for(const [name,data] of values)data.push(...nodes.get(name).quaternion.toArray());
 }
 const result=clip.clone();
 for(const [name,data] of values){const index=result.tracks.findIndex(t=>{const p=targetOf(t.name);return p.nodeName===name&&p.propertyName==='quaternion';});const track=new QuaternionKeyframeTrack(name+'.quaternion',times,data);if(index<0)result.tracks.push(track);else result.tracks[index]=track;}
 result.name=clip.name+(againstTorso?(betweenArms?' · cuerpo y brazos':' · separación del cuerpo'):' · separación entre brazos');
 result.clearanceReport={correctedSamples,residualSamples,beforeMax,afterMax,radius,armPairSamples,armPairCorrected,armPairResidual,armPairBeforeMax,armPairAfterMax,handSegments:[...handSegments.values()].reduce((n,s)=>n+s.length,0)};validateClip(result,bindings);return result;
}
