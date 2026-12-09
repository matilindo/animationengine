import {retargetWorldClip} from './retarget-world.js';
import {AnimationClip,Quaternion,QuaternionKeyframeTrack,VectorKeyframeTrack,Vector3} from 'three';
import {portableClip,targetOf,validateClip} from './animation-tools.js';
// Local rest-relative transfer. Requires corresponding local axes and hierarchy.
export function retargetClip(source,sourceBindings,targetBindings,mapping,{translationBone='',scale=1,rotationBasis='identity',boneBases={},rotationMode='local'}={}){
 if(!mapping||typeof mapping!=='object'||Array.isArray(mapping)||!Number.isFinite(scale)||scale<.001||scale>1000)throw Error('Correspondencias o escala inválidas.');
 retargetRotationBasis(rotationBasis);validateRetargetBoneBases(boneBases,mapping);
 if(!['local','world'].includes(rotationMode))throw Error('Modo de adaptación inválido.');
 const destinations=new Set();
 for(const [from,to] of Object.entries(mapping)){if(!sourceBindings.nodes.get(from)?.isBone||!targetBindings.nodes.get(to)?.isBone||destinations.has(to))throw Error('Huesos ausentes, ambiguos o destino repetido.');destinations.add(to)}
 if(translationBone&&!mapping[translationBone])throw Error('Asigná primero el hueso de desplazamiento.');
 if(rotationMode==='world'){if(rotationBasis!=='identity'||Object.values(boneBases).some(value=>value!=='identity'))throw Error('El modo mundial requiere ejes sin cambio.');return retargetWorldClip(source,sourceBindings,targetBindings,mapping,{translationBone,scale})}
 const clip=portableClip(source,sourceBindings),tracks=[];
 for(const track of clip.tracks){const {nodeName,propertyName}=targetOf(track.name),target=Object.hasOwn(mapping,nodeName)?mapping[nodeName]:undefined;if(!target)continue;
  if(propertyName==='quaternion'){const basis=retargetRotationBasis(Object.hasOwn(boneBases,nodeName)?boneBases[nodeName]:rotationBasis),inverseBasis=basis.clone().invert();const from=new Quaternion().fromArray(sourceBindings.rest.get(nodeName+'.quaternion')),to=new Quaternion().fromArray(targetBindings.rest.get(target+'.quaternion')),inverseRest=from.invert(),values=[];
   for(let i=0;i<track.values.length;i+=4){const delta=inverseRest.clone().multiply(new Quaternion().fromArray(track.values,i));values.push(...to.clone().multiply(basis).multiply(delta).multiply(inverseBasis).normalize().toArray())}
   tracks.push(new QuaternionKeyframeTrack(target+'.quaternion',track.times.slice(),values,track.getInterpolation()));
  }else if(propertyName==='position'&&nodeName===translationBone){const from=sourceBindings.rest.get(nodeName+'.position'),to=targetBindings.rest.get(target+'.position'),values=Array.from(track.values,(value,i)=>to[i%3]+(value-from[i%3])*scale);tracks.push(new VectorKeyframeTrack(target+'.position',track.times.slice(),values,track.getInterpolation()))}
 }
 if(!tracks.length)throw Error('No hay pistas de rotación asignadas ni desplazamiento seleccionado.');
 const result=new AnimationClip(source.name+' · adaptado',source.duration,tracks);validateClip(result,targetBindings);return result;
}

// Keep stationary bones available so one mapping can serve clips of different regions.
export function retargetBoneInventory(clips,bindings){
 const animated=new Set();
 for(const clip of clips){validateClip(clip,bindings);for(const track of clip.tracks){const {nodeName}=targetOf(track.name);if(bindings.nodes.get(nodeName)?.isBone)animated.add(nodeName)}}
 if(!animated.size)throw Error('La animación no contiene pistas de huesos para adaptar.');
 return [...bindings.nodes].filter(([,node])=>node?.isBone).map(([name])=>({name,animated:animated.has(name)}));
}

export const retargetRotationBases=['identity','x90','x-90','y90','y-90','z90','z-90'];
export function retargetRotationBasis(value='identity'){
 if(!retargetRotationBases.includes(value))throw Error('Cambio de ejes de giro no admitido.');
 if(value==='identity')return new Quaternion();
 const axis={x:new Vector3(1,0,0),y:new Vector3(0,1,0),z:new Vector3(0,0,1)}[value[0]];
 return new Quaternion().setFromAxisAngle(axis,Number(value.slice(1))*Math.PI/180);
}

export function validateRetargetBoneBases(bases={},mapping){
 if(!bases||typeof bases!=='object'||Array.isArray(bases)||Object.keys(bases).length>512)throw Error('Ajustes por hueso inválidos.');
 for(const [name,value] of Object.entries(bases)){if(!Object.hasOwn(mapping,name))throw Error('El ajuste de ejes requiere asignar el hueso: '+name);retargetRotationBasis(value)}
}

// Compare nearest mapped ancestors, allowing unmapped helper bones in between.
export function retargetDiagnostics(clips,sourceBindings,targetBindings,mapping){
 const inventory=retargetBoneInventory(clips,sourceBindings),issues=[],destinations=new Set(),sourceNames=new Map(),targetNames=new Map();
 for(const [from,to] of Object.entries(mapping)){
  const origin=sourceBindings.nodes.get(from),target=targetBindings.nodes.get(to);
  if(!origin?.isBone||!target?.isBone){issues.push('Hueso ausente o ambiguo: '+from+' → '+to);continue}
  if(destinations.has(to))issues.push('Destino repetido: '+to);
  destinations.add(to);sourceNames.set(origin,from);targetNames.set(target,to);
 }
 const nearest=(node,names)=>{for(let parent=node?.parent;parent;parent=parent.parent)if(names.has(parent))return names.get(parent);return null};
 for(const [node,from] of sourceNames){const target=targetBindings.nodes.get(mapping[from]),sourceParent=nearest(node,sourceNames),targetParent=nearest(target,targetNames),expected=sourceParent===null?null:mapping[sourceParent];if(expected!==targetParent)issues.push('Cadena distinta en '+from+' → '+mapping[from]+': padre asignado esperado '+(expected||'ninguno')+', encontrado '+(targetParent||'ninguno')+'.')}
 const ignored=inventory.filter(item=>item.animated&&!Object.hasOwn(mapping,item.name)).map(item=>item.name);
 return {assigned:sourceNames.size,animated:inventory.filter(item=>item.animated).length,ignored,issues};
}
