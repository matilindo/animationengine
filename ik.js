import {humanoidIKChains} from './skeleton-profiles.js';
import {Vector3,Quaternion,QuaternionKeyframeTrack,Object3D} from 'three';
import {targetOf} from './animation-tools.js';
export const IK_CHAINS={arm_l:['upperarm_l','lowerarm_l','hand_l'],arm_r:['upperarm_r','lowerarm_r','hand_r'],leg_l:['thigh_l','calf_l','foot_l'],leg_r:['thigh_r','calf_r','foot_r']};
export function validateIK(records,bindings){
  if(records===undefined)return;
  if(!records||typeof records!=='object'||Array.isArray(records)||Object.keys(records).length>4)throw Error('Objetivos IK inválidos.');
  for(const [id,c] of Object.entries(records)){
    const names=IK_CHAINS[id];if(!names||!c||typeof c.enabled!=='boolean'||![c.target,c.pole].every(v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000))||new Vector3().fromArray(c.pole).length()<1e-6)throw Error('Objetivo o dirección IK inválidos.');
    if(c.weight!==undefined&&(!Number.isFinite(c.weight)||c.weight<0||c.weight>1))throw Error('Influencia IK debe estar entre 0 y 100 %.');
    if(c.keys!==undefined){
      if(!Array.isArray(c.keys)||c.keys.length>500)throw Error('Hasta 500 claves IK por extremidad.');
      for(const key of c.keys)if(key?.rotation!==undefined)validateIKRotation(key.rotation);
      let previous=-1;
      for(const k of c.keys){if(!k||(k.pole!==undefined&&(!Array.isArray(k.pole)||k.pole.length!==3||!k.pole.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000)||new Vector3().fromArray(k.pole).length()<1e-6))||(k.weight!==undefined&&(!Number.isFinite(k.weight)||k.weight<0||k.weight>1))||!Number.isFinite(k.time)||k.time<0||Math.fround(k.time)<=previous||!Array.isArray(k.target)||k.target.length!==3||!k.target.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000)||!['linear','smooth'].includes(k.mode??'linear'))throw Error('Claves IK inválidas o tiempos repetidos.');previous=Math.fround(k.time)}
    }
    if(c.enabled){const [a,b,e]=(humanoidIKChains(bindings)[id]||[]).map(n=>bindings.nodes.get(n));if(!a?.isBone||!b?.isBone||!e?.isBone||b.parent!==a||e.parent!==b)throw Error('Se requiere una cadena nativa de tres huesos: '+names.join(' → '));}
  }
}
export function ikTargetAt(config,time){
  const keys=config.keys;if(!keys?.length)return [...config.target];
  if(time<=keys[0].time)return [...keys[0].target];
  for(let i=1;i<keys.length;i++){const b=keys[i],a=keys[i-1];if(time<=b.time){let u=(time-a.time)/(b.time-a.time);if(a.mode==='smooth')u=u*u*(3-2*u);return a.target.map((v,j)=>v+(b.target[j]-v)*u)}}
  return [...keys.at(-1).target];
}
export function ikWeightAt(config,time){
 const base=config.weight??1,keys=config.keys;
 if(!keys?.length)return base;
 if(time<=keys[0].time)return keys[0].weight??base;
 for(let i=1;i<keys.length;i++){const b=keys[i],a=keys[i-1];if(time<=b.time){let u=(time-a.time)/(b.time-a.time);if(a.mode==='smooth')u=u*u*(3-2*u);const start=a.weight??base;return start+((b.weight??base)-start)*u}}
 return keys.at(-1).weight??base;
}
export function ikPoleAt(config,time){
 const normalized=v=>new Vector3().fromArray(v).normalize(),keys=config.keys;
 if(!keys?.length)return normalized(config.pole).toArray();
 if(time<=keys[0].time)return normalized(keys[0].pole??config.pole).toArray();
 for(let i=1;i<keys.length;i++){const b=keys[i],a=keys[i-1];if(time<=b.time){let u=(time-a.time)/(b.time-a.time);if(a.mode==='smooth')u=u*u*(3-2*u);const from=normalized(a.pole??config.pole),to=normalized(b.pole??config.pole),rotation=new Quaternion().setFromUnitVectors(from,to);return from.applyQuaternion(new Quaternion().slerp(rotation,u)).normalize().toArray()}}
 return normalized(keys.at(-1).pole??config.pole).toArray();
}
function worldPosition(node){return node.getWorldPosition(new Vector3())}
function aim(node,from,to){const delta=new Quaternion().setFromUnitVectors(from.normalize(),to.normalize()),world=node.getWorldQuaternion(new Quaternion()),parent=node.parent?.getWorldQuaternion(new Quaternion())||new Quaternion();node.quaternion.copy(parent.invert().multiply(delta).multiply(world)).normalize();node.updateWorldMatrix(false,true)}
export function solveTwoBone(a,b,end,target,pole){
  a.updateWorldMatrix(true,true);
  for(let n=end;n;n=n.parent){const scale=n.getWorldScale(new Vector3());if(Math.min(scale.x,scale.y,scale.z)<=0||Math.max(Math.abs(scale.x-scale.y),Math.abs(scale.y-scale.z))>1e-4*Math.max(scale.x,scale.y,scale.z))throw Error('IK requiere escalas uniformes positivas.');}
  const p=worldPosition(a),m=worldPosition(b),e=worldPosition(end),endRotation=end.getWorldQuaternion(new Quaternion()),l1=p.distanceTo(m),l2=m.distanceTo(e);
  if(l1<1e-6||l2<1e-6)throw Error('Cadena IK de longitud cero.');
  const axis=target.clone().sub(p),requested=axis.length();if(requested<1e-8)axis.copy(e).sub(p);if(axis.length()<1e-8)axis.set(0,1,0);axis.normalize();
  const epsilon=Math.min(l1,l2)*1e-6,d=Math.max(Math.abs(l1-l2)+epsilon,Math.min(l1+l2-epsilon,requested));
  const bend=pole.clone().addScaledVector(axis,-pole.dot(axis));if(bend.length()<1e-7){bend.set(Math.abs(axis.x)<.8?1:0,Math.abs(axis.x)<.8?0:1,0);bend.addScaledVector(axis,-bend.dot(axis))}bend.normalize();
  const along=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along));
  const desiredMid=p.clone().addScaledVector(axis,along).addScaledVector(bend,height),desiredEnd=p.clone().addScaledVector(axis,d);
  aim(a,m.clone().sub(p),desiredMid.clone().sub(p));const newMid=worldPosition(b),newEnd=worldPosition(end);aim(b,newEnd.sub(newMid),desiredEnd.clone().sub(newMid));
  end.quaternion.copy(end.parent.getWorldQuaternion(new Quaternion()).invert().multiply(endRotation)).normalize();end.updateWorldMatrix(false,true);
  return {error:worldPosition(end).distanceTo(target),clamped:requested<Math.abs(l1-l2)+epsilon||requested>l1+l2-epsilon};
}
export function bakeIK(clip,records,bindings){
  validateIK(records,bindings);const active=Object.entries(records||{}).filter(([,c])=>c.enabled&&(c.keys?.length?c.keys.some(k=>(k.weight??c.weight??1)>0):(c.weight??1)>0));if(!active.length)return clip;
  const nodes=new Map(),rest=[];
  function copy(node){const out=new Object3D();out.name=node.name;const r=bindings.rest;out.position.fromArray(r.get(node.name+'.position')||node.position.toArray());out.quaternion.fromArray(r.get(node.name+'.quaternion')||node.quaternion.toArray());out.scale.fromArray(r.get(node.name+'.scale')||node.scale.toArray());if(node.name)nodes.set(node.name,out);rest.push([out,out.position.clone(),out.quaternion.clone(),out.scale.clone()]);for(const child of node.children)out.add(copy(child));return out}
  const root=copy(bindings.root),count=Math.ceil(clip.duration*30);if(count>18000)throw Error('IK admite hasta 10 minutos por clip.');
  const times=[...new Set([...Array.from({length:count+1},(_,i)=>Math.min(i/30,clip.duration)),...clip.tracks.flatMap(t=>Array.from(t.times)).filter(t=>t<=clip.duration),...active.flatMap(([,c])=>(c.keys||[]).map(k=>k.time).filter(t=>t<=clip.duration))].map(Math.fround))].sort((a,b)=>a-b);
  const channels=clip.tracks.map(track=>({target:targetOf(track.name),interpolator:track.createInterpolant()}));const values=new Map(active.flatMap(([id])=>humanoidIKChains(bindings)[id].map(name=>[name,[]])));let maxError=0,clampedSamples=0;
  for(const time of times){
    for(const [node,p,q,s] of rest){node.position.copy(p);node.quaternion.copy(q);node.scale.copy(s)}
    for(const {target,interpolator} of channels){const node=nodes.get(target.nodeName);if(!node)throw Error('Nodo de animación ausente para IK.');node[target.propertyName].fromArray(interpolator.evaluate(time))}
    root.updateMatrixWorld(true);
    for(const [id,c] of active){
      const chain=humanoidIKChains(bindings)[id].map(name=>nodes.get(name)),target=new Vector3().fromArray(ikTargetAt(c,time)),weight=ikWeightAt(c,time);
      if(weight===0){maxError=Math.max(maxError,worldPosition(chain[2]).distanceTo(target));continue}
      const original=chain.slice(0,2).map(node=>node.quaternion.clone()),endRotation=chain[2].getWorldQuaternion(new Quaternion()).normalize();
      const result=solveTwoBone(...chain,target,new Vector3().fromArray(ikPoleAt(c,time)));
      if(weight<1){for(let i=0;i<2;i++)chain[i].quaternion.copy(original[i].slerp(chain[i].quaternion,weight));chain[0].updateWorldMatrix(true,true);chain[2].quaternion.copy(chain[2].parent.getWorldQuaternion(new Quaternion()).invert().multiply(endRotation)).normalize();chain[2].updateWorldMatrix(false,true)}
      const rotation=ikRotationAt(c,time);if(rotation){const desired=endRotation.clone().slerp(new Quaternion().fromArray(rotation),weight);chain[2].quaternion.copy(chain[2].parent.getWorldQuaternion(new Quaternion()).invert().multiply(desired)).normalize();chain[2].updateWorldMatrix(false,true)}
      maxError=Math.max(maxError,worldPosition(chain[2]).distanceTo(target));if(result.clamped)clampedSamples++;
    }
    for(const [name,array] of values)array.push(...nodes.get(name).quaternion.toArray());
  }
  const result=clip.clone();for(const [name,array] of values){const index=result.tracks.findIndex(t=>{const p=targetOf(t.name);return p.nodeName===name&&p.propertyName==='quaternion'});const track=new QuaternionKeyframeTrack(index>=0?result.tracks[index].name:name+'.quaternion',times,array);if(index>=0)result.tracks[index]=track;else result.tracks.push(track)}
  result.name=clip.name+' · IK';result.ikReport={maxError,clampedSamples};return result;
}

export function validateIKRotation(rotation){if(!Array.isArray(rotation)||rotation.length!==4||!rotation.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000)||Math.hypot(...rotation)<1e-6)throw Error('Orientación IK inválida.');}
export function ikRotationAt(config,time){
 const keys=config.keys;if(!keys?.length)return null;
 const read=k=>k.rotation?new Quaternion().fromArray(k.rotation).normalize():null;
 if(time<=keys[0].time)return read(keys[0])?.toArray()??null;
 for(let i=1;i<keys.length;i++){const b=keys[i],a=keys[i-1];if(time<=b.time){const first=read(a),last=read(b);if(time===b.time)return last?.toArray()??null;if(!first||!last)return null;let u=(time-a.time)/(b.time-a.time);if(a.mode==='smooth')u=u*u*(3-2*u);return first.slerp(last,u).normalize().toArray()}}
 return read(keys.at(-1))?.toArray()??null;
}
