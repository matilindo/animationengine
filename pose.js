import {Euler,Quaternion,QuaternionKeyframeTrack} from 'three';
import {targetOf} from './animation-tools.js';
export function validatePose(pose,bindings){
  if(pose===undefined)return;
  if(!pose||typeof pose!=='object'||Array.isArray(pose)||Object.keys(pose).length>256)throw Error('Ajustes de pose inválidos.');
  for(const [name,angles] of Object.entries(pose)){
    if(!bindings.nodes.get(name)?.isBone)throw Error('Hueso de pose ausente o ambiguo: '+name);
    if(!Array.isArray(angles)||angles.length!==3||!angles.every(v=>Number.isFinite(v)&&Math.abs(v)<=180))throw Error('La rotación debe estar entre -180 y 180 grados.');
  }
}
export function applyPose(clip,pose,bindings){
  validatePose(pose,bindings);
  const entries=Object.entries(pose||{}).filter(([,a])=>a.some(v=>v!==0));if(!entries.length)return clip;
  const result=clip.clone();
  for(const [name,angles] of entries){
    const delta=new Quaternion().setFromEuler(new Euler(...angles.map(v=>v*Math.PI/180),'XYZ'));
    const index=result.tracks.findIndex(t=>{const target=targetOf(t.name);return target.nodeName===name&&target.propertyName==='quaternion'});
    const source=index>=0?result.tracks[index]:null;
    const cubic=source?.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline;
    const count=Math.ceil(clip.duration*30);if(count>100000)throw Error('Clip demasiado largo para ajustar pose.');
    const times=source&&!cubic?Array.from(source.times):source?Array.from({length:count+1},(_,i)=>Math.min(i/30,clip.duration)):[0,clip.duration];
    const interpolator=source?.createInterpolant(),rest=bindings.rest.get(name+'.quaternion'),values=[];
    for(const time of times){const q=interpolator?interpolator.evaluate(time):rest;values.push(...new Quaternion().fromArray(q).multiply(delta).normalize().toArray())}
    const track=new QuaternionKeyframeTrack(source?.name||name+'.quaternion',times,values,source&&!cubic?source.getInterpolation():undefined);
    if(index>=0)result.tracks[index]=track;else result.tracks.push(track);
  }
  result.name=clip.name+' · pose';return result;
}
