import {humanoidRegion} from './skeleton-profiles.js';
import { AnimationClip, PropertyBinding, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
const properties = {position:3,quaternion:4,scale:3};
export function targetOf(name) {
  const t=PropertyBinding.parseTrackName(name);
  if(t.objectName || t.propertyIndex!==undefined || !properties[t.propertyName]) throw Error('Solo se admiten pistas de posición, rotación y escala por nodo.');
  return t;
}
export function sceneBindings(root) {
  const nodes=new Map();root.traverse(node=>{if(node.name){if(nodes.has(node.name))nodes.set(node.name,null);else nodes.set(node.name,node)}});
  const rest=new Map(),regions=new Map();
  for(const [name,node] of nodes){if(!node)continue;
    let region='other';let current=node;
    while(current){const recognized=humanoidRegion(current.name);if(recognized){region=recognized;break}current=current.parent}
    regions.set(name,region);
    for(const property of Object.keys(properties))rest.set(name+'.'+property,node[property].toArray());
  }
  return {root,nodes,rest,regions};
}
export function validateClip(clip,bindings) {
  if(!Number.isFinite(clip.duration)||clip.duration<=0||clip.duration>3600||!clip.tracks.length)throw Error('Animación vacía o duración no admitida (hasta una hora).');
  const names=new Set();
  for(const track of clip.tracks){const target=targetOf(track.name);if(!bindings.nodes.get(target.nodeName))throw Error('Nodo ausente o ambiguo: '+target.nodeName+'. Se requiere un esqueleto con nombres compatibles.');if(names.has(track.name))throw Error('Pista duplicada: '+track.name);names.add(track.name);
    const size=properties[target.propertyName];const cubic=track.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline;
    if(track.getValueSize()!==size*(cubic?3:1))throw Error('Dimensión de pista incompatible.');
    if(!track.times.length||!Array.from(track.times).every((t,i)=>Number.isFinite(t)&&t>=0&&(!i||t>track.times[i-1]))||!Array.from(track.values).every(Number.isFinite))throw Error('Muestras de animación inválidas.');
  }
}
export function portableClip(clip,bindings) {
  validateClip(clip,bindings);
  // Native linear/step tracks retain their source samples. Bake glTF cubic only.
  const tracks=clip.tracks.map(track=>{if(!track.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline)return track.clone();const n=Math.ceil(clip.duration*30);const times=Array.from({length:n+1},(_,i)=>Math.min(i/30,clip.duration)),values=[],interpolator=track.createInterpolant();for(const t of times)values.push(...interpolator.evaluate(t));return new (targetOf(track.name).propertyName==='quaternion'?QuaternionKeyframeTrack:VectorKeyframeTrack)(track.name,times,values)});
  return new AnimationClip(clip.name,clip.duration,tracks);
}
export function readExtraClips(records,bindings) {
  if(records===undefined)return [];
  if(!Array.isArray(records)||records.length>100)throw Error('Hasta 100 animaciones adicionales por proyecto.');
  return records.map(record=>{
    if(!record||typeof record.name!=='string'||record.name.length>500||!Array.isArray(record.tracks)||record.tracks.length>2000)throw Error('Animación guardada inválida.');
    let count=0;
    for(const track of record.tracks){if(!track||typeof track.name!=='string'||!['vector','quaternion'].includes(track.type)||![undefined,2300,2301].includes(track.interpolation)||!Array.isArray(track.times)||!Array.isArray(track.values))throw Error('Pista guardada inválida.');count+=track.values.length;if(count>5_000_000||!track.times.every(Number.isFinite)||!track.values.every(Number.isFinite))throw Error('Animación demasiado grande o dañada.');}
    const clip=AnimationClip.parse(record);validateClip(clip,bindings);return clip;
  });
}
export const defaultComposition=()=>({enabled:false,layer:0,region:'upper',weight:1,mode:'loop'});
export function validateComposition(c,count) {
  if(c?.layers!==undefined){if(!Array.isArray(c.layers)||c.layers.length>7)throw Error('Hasta ocho capas por composici�n.');for(const layer of c.layers){if(layer.layers!==undefined)throw Error('Capas anidadas inv�lidas.');validateComposition({...layer,enabled:c.enabled},count)}}
  for(const key of ['start','length','fadeIn','fadeOut'])if(c?.[key]!==undefined&&(!Number.isFinite(c[key])||c[key]<0||c[key]>3600))throw Error('Tiempos de capa inv�lidos.');
  if(c?.length!==undefined&&c.length<=0)throw Error('La duraci�n de capa debe ser positiva.');
  if(!c||typeof c.enabled!=='boolean'||!Number.isInteger(c.layer)||c.layer<0||(c.enabled&&c.layer>=count)||!['upper','head','lower','all'].includes(c.region)||!Number.isFinite(c.weight)||c.weight<0||c.weight>1||!['loop','hold'].includes(c.mode))throw Error('Composición inválida.');
}
export function composeClips(base,layer,c,bindings,fps=30) {
  if(!c.enabled)return base.clone();validateClip(base,bindings);validateClip(layer,bindings);
  const select=name=>{const r=bindings.regions.get(targetOf(name).nodeName);return c.region==='all'||(c.region==='upper'&&(r==='upper'||r==='head'))||r===c.region};
  const lower=new Map(base.tracks.map(t=>[t.name,t]));const upper=new Map(layer.tracks.filter(t=>select(t.name)).map(t=>[t.name,t]));
  if(!upper.size)throw Error('La capa no tiene pistas en esta región. Los nombres regionales admitidos son los del esqueleto nativo.');
  const n=Math.ceil(base.duration*fps);if(n>100000)throw Error('Composición demasiado larga.');const times=Array.from({length:n+1},(_,i)=>Math.min(i/fps,base.duration));const tracks=[];
  for(const name of new Set([...lower.keys(),...upper.keys()])){
    const a=lower.get(name),b=upper.get(name),ai=a?.createInterpolant(),bi=b?.createInterpolant(),target=targetOf(name);const rest=bindings.rest.get(target.nodeName+'.'+target.propertyName);const values=[];
    for(const time of times){const av=ai?Array.from(ai.evaluate(time)):rest;const local=time-(c.start??0),length=c.length??base.duration;const active=local>=0&&local<=length;const fade=Math.min(1,c.fadeIn?Math.max(0,local/c.fadeIn):1,c.fadeOut?Math.max(0,(length-local)/c.fadeOut):1);const weight=active?c.weight*fade:0;const lt=c.mode==='hold'?Math.min(Math.max(0,local),layer.duration):Math.max(0,local)%layer.duration;const bv=bi?Array.from(bi.evaluate(lt)):av;let v;
      if(target.propertyName==='quaternion')v=new Quaternion().fromArray(av).slerp(new Quaternion().fromArray(bv),b?weight:0).normalize().toArray();else v=av.map((x,i)=>x+(bv[i]-x)*(b?weight:0));values.push(...v);
    }
    tracks.push(new (target.propertyName==='quaternion'?QuaternionKeyframeTrack:VectorKeyframeTrack)(name,times,values));
  }
  return new AnimationClip(base.name+' + '+layer.name,base.duration,tracks);
}

export function composeStack(base,clips,config,bindings){
  validateComposition(config,clips.length);
  if(!config.enabled)return base;
  let result=base;
  for(const layer of [config,...(config.layers||[])])result=composeClips(result,clips[layer.layer],{...layer,enabled:true},bindings);
  return result;
}


export function uniqueClipName(requested, existing){
 if(typeof requested!=='string'||!requested.trim()||requested.trim().length>120)throw Error('Escribí un nombre de 1 a 120 caracteres.');
 const base=requested.trim(),taken=new Set(existing.map(name=>name.trim().toLocaleLowerCase()));
 if(!taken.has(base.toLocaleLowerCase()))return base;
 let n=2;const candidate=()=>{const suffix=' ('+n+')';return base.slice(0,120-suffix.length)+suffix};while(taken.has(candidate().toLocaleLowerCase()))n++;
 return candidate();
}

export function playableAnimations(clips){
 const playable=clips.filter(clip=>clip.tracks.length&&clip.duration!==0);
 if(!playable.length)throw Error('El archivo no contiene una animación con duración: solo una pose fija o clips vacíos. Elegí un FBX con un movimiento, no el archivo del personaje en T-pose.');
 return playable;
}
