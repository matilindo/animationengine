import {retargetTranslation} from './retarget-translation.js';
import {bindWorldRotations} from './bind-reference.js';
import {AnimationClip,Quaternion,QuaternionKeyframeTrack,VectorKeyframeTrack} from 'three';
import {portableClip,targetOf,validateClip} from './animation-tools.js';
// Rest-relative world rotations, sampled into target local rotations in parent order.
export function retargetWorldClip(source,from,to,mapping,{translationBone='',scale=1}={}){
 if(source.duration>120)throw Error('Adaptación mundial: hasta 120 segundos por clip.');
 const clip=portableClip(source,from),sourceNodes=[],targetNodes=[];
 const collect=(bindings,list)=>{bindings.root.traverse(node=>{const rest=bindings.rest.get(node.name+'.quaternion')||node.quaternion.toArray(),sc=bindings.rest.get(node.name+'.scale')||node.scale.toArray();if(sc.some(v=>!Number.isFinite(v)||v<=0)||Math.max(...sc)-Math.min(...sc)>1e-4)throw Error('Adaptación mundial requiere escalas positivas y uniformes.');list.push({node,rest:new Quaternion().fromArray(rest).normalize()})})};collect(from,sourceNodes);collect(to,targetNodes);
 const globals=(list,locals)=>{const map=new Map();for(const {node,rest} of list)map.set(node,(map.get(node.parent)||new Quaternion()).clone().multiply(locals?.get(node)||rest).normalize());return map},sourceRest=globals(sourceNodes),targetRest=globals(targetNodes),reverse=new Map(Object.entries(mapping).map(([a,b])=>[to.nodes.get(b),from.nodes.get(a)]));
 // Prefer actual skin bind references over the imported display pose.
 for(const [node,q] of bindWorldRotations(from.root))sourceRest.set(node,q);
 for(const [node,q] of bindWorldRotations(to.root))targetRest.set(node,q);
 if(clip.tracks.some(track=>{const target=targetOf(track.name);if(target.propertyName!=='scale')return false;const rest=from.rest.get(target.nodeName+'.scale');return !rest||Array.from(track.values).some((value,i)=>Math.abs(value-rest[i%3])>1e-4)}))throw Error('Adaptación mundial no admite escalas animadas.');
 const rotations=clip.tracks.filter(track=>targetOf(track.name).propertyName==='quaternion').map(track=>({node:from.nodes.get(targetOf(track.name).nodeName),interpolant:track.createInterpolant()}));
 const times=[...new Set([0,source.duration,...Array.from({length:Math.ceil(source.duration*30)},(_,i)=>i/30),...clip.tracks.flatMap(t=>Array.from(t.times).filter(t=>t<=source.duration))].map(Math.fround))].sort((a,b)=>a-b),values=new Map([...reverse.keys()].map(node=>[node,[]]));if(!values.size)throw Error('Asigná al menos un hueso.');
 for(const time of times){const locals=new Map(rotations.map(({node,interpolant})=>[node,new Quaternion().fromArray(interpolant.evaluate(time)).normalize()])),sourceWorld=globals(sourceNodes,locals),world=new Map();for(const {node,rest} of targetNodes){const parent=world.get(node.parent)||new Quaternion(),origin=reverse.get(node);let local=rest;if(origin){const desired=sourceWorld.get(origin).clone().multiply(sourceRest.get(origin).clone().invert()).multiply(targetRest.get(node));local=parent.clone().invert().multiply(desired).normalize();values.get(node).push(...local.toArray())}world.set(node,parent.clone().multiply(local).normalize())}}
 const tracks=[...values].map(([node,data])=>new QuaternionKeyframeTrack(node.name+'.quaternion',times,data));
 if(translationBone){const translation=retargetTranslation(clip,from,to,mapping,translationBone,scale);if(translation)tracks.push(translation)}
 const result=new AnimationClip(source.name+' · adaptado mundial',source.duration,tracks);validateClip(result,to);return result;
}


