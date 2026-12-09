import {Euler,Quaternion,QuaternionKeyframeTrack,InterpolateDiscrete} from 'three';
import {targetOf} from './animation-tools.js';
const rotation=a=>new Quaternion().setFromEuler(new Euler(...a.map(v=>v*Math.PI/180),'XYZ'));
export function validatePoseKeys(records,bindings){
  if(records===undefined)return;
  if(!records||typeof records!=='object'||Array.isArray(records)||Object.keys(records).length>256)throw Error('Claves de pose inválidas.');
  let total=0;
  for(const [name,keys] of Object.entries(records)){
    if(!bindings.nodes.get(name)?.isBone||!Array.isArray(keys)||!keys.length)throw Error('Hueso o claves de pose inválidos.');
    total+=keys.length;if(total>2000)throw Error('Máximo 2000 claves de pose.');
    keys.forEach((k,i)=>{if(!k||!Number.isFinite(k.time)||k.time<0||k.time>3600||(i&&Math.fround(k.time)<=Math.fround(keys[i-1].time))||![undefined,'linear','smooth','step'].includes(k.mode)||!Array.isArray(k.angles)||k.angles.length!==3||!k.angles.every(v=>Number.isFinite(v)&&Math.abs(v)<=180))throw Error('Tiempo o rotación de clave inválidos.');});
  }
}
export function poseKeyRotation(keys,time){
  if(time<=keys[0].time)return rotation(keys[0].angles);
  for(let i=1;i<keys.length;i++)if(time<=keys[i].time){const a=keys[i-1],b=keys[i];const u=(time-a.time)/(b.time-a.time),weight=a.mode==='step'?(u<1?0:1):a.mode==='smooth'?u*u*(3-2*u):u;return rotation(a.angles).slerp(rotation(b.angles),weight)}
  return rotation(keys.at(-1).angles);
}
export function beforeFloat32(time){
  const floats=new Float32Array([time]),bits=new Uint32Array(floats.buffer);if(floats[0]<=0)return 0;bits[0]-=1;return floats[0];
}
export function applyPoseKeys(clip,records,bindings){
  validatePoseKeys(records,bindings);if(!Object.keys(records||{}).length)return clip;
  const result=clip.clone(),count=Math.ceil(clip.duration*30);if(count>100000)throw Error('Clip demasiado largo para claves de pose.');
  for(const [name,keys] of Object.entries(records)){
    const index=result.tracks.findIndex(t=>{const p=targetOf(t.name);return p.nodeName===name&&p.propertyName==='quaternion'}),source=result.tracks[index],interpolator=source?.createInterpolant();
    const sampleKeys=keys.map(k=>({...k,time:Math.fround(k.time)}));
    const jumps=sampleKeys.filter((k,i)=>i&&sampleKeys[i-1].mode==='step').map(k=>k.time);if(source?.getInterpolation()===InterpolateDiscrete)jumps.push(...source.times);
    const times=[...new Set([...jumps.filter(t=>t>0&&t<=clip.duration).map(beforeFloat32),...Array.from({length:count+1},(_,i)=>Math.min(i/30,clip.duration)),...keys.map(k=>k.time).filter(t=>t<=clip.duration),...Array.from(source?.times||[]).filter(t=>t<=clip.duration)].map(Math.fround))].sort((a,b)=>a-b),values=[];
    for(const time of times){const q=interpolator?interpolator.evaluate(time):bindings.rest.get(name+'.quaternion');values.push(...new Quaternion().fromArray(q).multiply(poseKeyRotation(sampleKeys,time)).normalize().toArray())}
    const track=new QuaternionKeyframeTrack(source?.name||name+'.quaternion',times,values);if(index>=0)result.tracks[index]=track;else result.tracks.push(track);
  }
  result.name=clip.name+' · claves';return result;
}
