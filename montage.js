import {editClip} from './clip-edit.js';
import {sequenceClips} from './sequence.js';
export const montageSteps=recipe=>recipe?[{second:recipe.second,overlap:recipe.overlap,mode:recipe.mode,alignTrack:recipe.alignTrack},...(recipe.tail||[])]:[];
export function withMontageSteps(first,steps){if(!steps.length||steps.length>7)throw Error('El montaje necesita entre dos y ocho tramos.');return {first,...structuredClone(steps[0]),tail:structuredClone(steps.slice(1))}}
export function validateMontage(recipe,count){
 if(recipe===undefined)return;
 if(!recipe||!Number.isInteger(recipe.first)||recipe.first<0||recipe.first>=count||(recipe.tail!==undefined&&(!Array.isArray(recipe.tail)||recipe.tail.length>6)))throw Error('Montaje inválido o clips ausentes.');
 for(const step of montageSteps(recipe))if(!step||!Number.isInteger(step.second)||step.second<0||step.second>=count||!Number.isFinite(step.overlap)||step.overlap<0||!['smooth','linear'].includes(step.mode)||typeof step.alignTrack!=='string'||step.alignTrack.length>1000)throw Error('Tramo inválido o clip ausente.');
}
export function montageClip(index,clips,edits,recipe,bindings){
 validateMontage(recipe,clips.length);
 if(!recipe)return editClip(clips[index],edits[index]);
 let combined=editClip(clips[recipe.first],edits[recipe.first]),previousDuration=combined.duration;
 for(const step of montageSteps(recipe)){const next=editClip(clips[step.second],edits[step.second]);if(step.overlap>previousDuration)throw Error('La transición supera la duración del tramo anterior.');combined=sequenceClips(combined,next,step.overlap,bindings,step.mode,step.alignTrack);previousDuration=next.duration}
 combined.name=clips[recipe.first].name+' · montaje';
 return index===recipe.first?combined:editClip(clips[index],edits[index]);
}

export function moveMontageBoundary(recipe,slot,time,lengths){
 const steps=montageSteps(recipe);
 if(!Number.isInteger(slot)||slot<1||slot>steps.length||lengths.length!==steps.length+1||!lengths.every(n=>Number.isFinite(n)&&n>0)||!Number.isFinite(time))throw Error('Tramo o tiempo inválido.');
 let previousEnd=lengths[0];for(let i=1;i<slot;i++)previousEnd+=lengths[i]-steps[i-1].overlap;
 const overlap=previousEnd-time,limit=Math.min(lengths[slot-1],lengths[slot]);
 if(overlap< -1e-6||overlap>limit+1e-6)throw Error('El tramo debe solaparse con el anterior o comenzar al terminarlo.');
 steps[slot-1]={...steps[slot-1],overlap:Math.max(0,Math.min(limit,overlap))};return withMontageSteps(recipe.first,steps);
}
