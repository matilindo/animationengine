import {AnimationClip,NumberKeyframeTrack,PropertyBinding,QuaternionKeyframeTrack} from 'three';

export const FACE_NAMES=['browDownLeft','browDownRight','browInnerUp','browOuterUpLeft','browOuterUpRight','cheekPuff','cheekSquintLeft','cheekSquintRight','eyeBlinkLeft','eyeBlinkRight','eyeLookDownLeft','eyeLookDownRight','eyeLookInLeft','eyeLookInRight','eyeLookOutLeft','eyeLookOutRight','eyeLookUpLeft','eyeLookUpRight','eyeSquintLeft','eyeSquintRight','eyeWideLeft','eyeWideRight','jawForward','jawLeft','jawOpen','jawRight','mouthClose','mouthDimpleLeft','mouthDimpleRight','mouthFrownLeft','mouthFrownRight','mouthFunnel','mouthLeft','mouthLowerDownLeft','mouthLowerDownRight','mouthPressLeft','mouthPressRight','mouthPucker','mouthRight','mouthRollLower','mouthRollUpper','mouthShrugLower','mouthShrugUpper','mouthSmileLeft','mouthSmileRight','mouthStretchLeft','mouthStretchRight','mouthUpperUpLeft','mouthUpperUpRight','noseSneerLeft','noseSneerRight'];
const allowed=new Set(FACE_NAMES);
export function validateFaceTake(take){
 if(take==null)return null;
 if(take.version!==1||!Array.isArray(take.names)||!take.names.length||take.names.length>51||new Set(take.names).size!==take.names.length||take.names.some(n=>!allowed.has(n))||!Array.isArray(take.frames)||take.frames.length<2||take.frames.length>1801)throw Error('Grabación facial inválida.');
 let previous=-1;
 for(const f of take.frames){if(!Array.isArray(f)||f.length!==take.names.length+1||!Number.isFinite(f[0])||f[0]<0||f[0]>60||f[0]<=previous||f.slice(1).some(v=>!Number.isFinite(v)||v<0||v>1))throw Error('Muestras faciales inválidas.');previous=f[0];}
 if(take.frames[0][0]!==0)throw Error('La captura facial debe comenzar en cero.');
 return take;
}
export function sampleFace(take,time){
 if(!take||!Number.isFinite(time)||time<0)return {};
 time=Math.min(time,take.frames.at(-1)[0]);
 const frames=take.frames;let lo=0,hi=frames.length-1;
 while(lo+1<hi){const mid=(lo+hi)>>1;if(frames[mid][0]<=time)lo=mid;else hi=mid;}
 const a=frames[lo],b=frames[hi],u=b[0]===a[0]?0:Math.max(0,Math.min(1,(time-a[0])/(b[0]-a[0])));
 return Object.fromEntries(take.names.map((n,i)=>[n,a[i+1]+u*(b[i+1]-a[i+1])]));
}
export function faceBindings(root){const result=[];root?.traverse(node=>{for(const [name,index] of Object.entries(node.morphTargetDictionary||{}))if(allowed.has(name)&&node.morphTargetInfluences&&Number.isInteger(index))result.push({node,name,index,rest:node.morphTargetInfluences[index]});});return result;}
export function applyFace(bindings,values){for(const b of bindings)b.node.morphTargetInfluences[b.index]=values[b.name]??b.rest;}
export function faceAnimation(root,take){
 validateFaceTake(take);if(!take)return null;
 const tracks=faceBindings(root).filter(b=>take.names.includes(b.name)).map(b=>{const i=take.names.indexOf(b.name)+1;return new NumberKeyframeTrack(`${b.node.uuid}.morphTargetInfluences[${b.name}]`,take.frames.map(f=>f[0]),take.frames.map(f=>f[i]));});
 return tracks.length?new AnimationClip('Captura facial',take.frames.at(-1)[0],tracks):null;
}

// Keep facial channels separate from the editor's bone-only composition stack.
// A project currently has one facial take; reject multiple facial clips rather
// than silently applying the wrong face to all body animations.
export function separateFacialAnimation(gltf){
 let facialTake=null;const animations=[];
 for(const clip of gltf.animations){
  const body=[],channels=new Map();
  for(const track of clip.tracks){
   const binding=PropertyBinding.parseTrackName(track.name);
   if(binding.propertyName!=='morphTargetInfluences'){body.push(track);continue;}
   const node=PropertyBinding.findNode(gltf.scene,binding.nodeName),dictionary=node?.morphTargetDictionary||{},interpolant=track.createInterpolant();
   for(const [name,index] of Object.entries(dictionary)){
    if(!allowed.has(name))throw Error('Este GLB contiene una expresión facial animada no compatible: '+name);
    if(binding.propertyIndex!==undefined&&String(binding.propertyIndex)!==String(index)&&binding.propertyIndex!==name)continue;
    if(!channels.has(name))channels.set(name,{interpolant,duration:track.times[track.times.length-1],index:binding.propertyIndex===undefined?index:0});
   }
   if(!Object.keys(dictionary).length)throw Error('La pista facial no tiene una malla compatible.');
  }
  if(channels.size){
   if(facialTake)throw Error('Este GLB tiene varias tomas faciales. Importá un clip por archivo.');
   const faceDuration=Math.max(...[...channels.values()].map(c=>c.duration));
   if(faceDuration<=0||faceDuration>60)throw Error('La toma facial del GLB debe durar entre 0 y 60 segundos.');
   const names=[...channels.keys()],count=Math.ceil(faceDuration*30),frames=[];
   for(let i=0;i<=count;i++){const time=i/count*faceDuration;frames.push([time,...names.map(name=>{const c=channels.get(name);return Math.max(0,Math.min(1,c.interpolant.evaluate(time)[c.index]));})]);}
   facialTake=validateFaceTake({version:1,names,frames});
  }
  if(body.length)animations.push(new AnimationClip(clip.name,clip.duration,body));
 }
 if(facialTake&&!animations.length){
  const names=new Set();gltf.scene.traverse(n=>names.add(n.name));let name='FacialPlaybackRoot';while(names.has(name))name+='_';gltf.scene.name=name;
  animations.push(new AnimationClip('Base de captura facial',facialTake.frames.at(-1)[0],[new QuaternionKeyframeTrack(name+'.quaternion',[0,facialTake.frames.at(-1)[0]],[...gltf.scene.quaternion.toArray(),...gltf.scene.quaternion.toArray()])]));
 }
 return {...gltf,animations,faceTake:facialTake};
}
