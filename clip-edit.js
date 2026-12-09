import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack, NumberKeyframeTrack } from 'three';

export function normalizeEdit(edit, duration) {
  const value = edit ?? { start: 0, end: duration, speed: 1, reverse: false };
  if (![value.start, value.end, value.speed].every(Number.isFinite) || value.start < 0 || value.end > duration + 1e-6 || value.end <= value.start || value.speed < .1 || value.speed > 4 || typeof value.reverse !== 'boolean') {
    throw Error('Recorte inválido: inicio menor que final, dentro del clip; velocidad entre 0,1 y 4.');
  }
  if(value.inPlace!==undefined&&(typeof value.inPlace!=='string'||value.inPlace.length>1000))throw Error('Pista de desplazamiento inválida.');
  if(value.travelMode!==undefined&&!['inPlace','origin'].includes(value.travelMode))throw Error('Modo de desplazamiento inválido.');
  return { ...value, end: Math.min(value.end, duration) };
}

// Playback and export use this same sampled clip. Original data stays untouched.
function trimClip(source, edit, fps = 30) {
  if (!edit) return source.clone();
  const e = normalizeEdit(edit, source.duration);
  if (e.start === 0 && e.end === source.duration && e.speed === 1 && !e.reverse) return source.clone();
  const duration = (e.end - e.start) / e.speed;
  const count = Math.ceil(duration * fps);
  if (count > 100000) throw Error('El clip editado supera el límite de muestras.');
  const times = Array.from({ length: count + 1 }, (_, i) => Math.min(i / fps, duration));
  const tracks = source.tracks.map(track => {
    const interpolator = track.createInterpolant();
    const values = [];
    for (const time of times) {
      const at = e.reverse ? e.end - time * e.speed : e.start + time * e.speed;
      values.push(...interpolator.evaluate(Math.max(e.start, Math.min(e.end, at))));
    }
    const Type = track.ValueTypeName === 'quaternion' ? QuaternionKeyframeTrack : track.ValueTypeName === 'vector' ? VectorKeyframeTrack : track.ValueTypeName === 'number' ? NumberKeyframeTrack : null;
    if (!Type) throw Error('Tipo de pista no compatible con edición: ' + track.ValueTypeName);
    return new Type(track.name, times, values);
  });
  return new AnimationClip(source.name + ' · editado', duration, tracks);
}

// Remove horizontal travel only on the explicitly selected local position track.
export function editClip(source,edit,fps=30){
 const result=trimClip(source,edit,fps);
 if(!edit?.inPlace)return result;
 const matches=result.tracks.filter(t=>t.name===edit.inPlace);
 if(matches.length!==1||matches[0].ValueTypeName!=='vector'||matches[0].getValueSize()!==3||!matches[0].name.endsWith('.position'))throw Error('Elegí una pista de posición válida para animar en el lugar.');
 const track=matches[0],start=track.createInterpolant().evaluate(0),x=start[0],z=start[2];
 for(let i=0;i<track.values.length;i+=3){track.values[i]=edit.travelMode==='origin'?track.values[i]-x:x;track.values[i+2]=edit.travelMode==='origin'?track.values[i+2]-z:z}
 result.name+=edit.travelMode==='origin'?' · desde origen':' · en el lugar';return result;
}

// Cursor time belongs to the edited playback, not the source clip.
export function trimAtCursor(edit, sourceDuration, time, side) {
 const e=normalizeEdit(edit,sourceDuration), length=(e.end-e.start)/e.speed;
 if(!['before','after'].includes(side)||!Number.isFinite(time)||time<=1e-6||time>=length-1e-6)throw Error('Situá el cursor dentro del clip, lejos de sus extremos.');
 const sourceTime=e.reverse?e.end-time*e.speed:e.start+time*e.speed;
 const changeStart=(side==='after')!==e.reverse;
 return normalizeEdit({...e,[changeStart?'start':'end']:sourceTime},sourceDuration);
}

export function splitEditedClip(source, edit, time){
 // Bake once so both halves share exactly the same evaluated split boundary,
 // including horizontal origin adjustments. Layers/pose/IK are not baked here.
 const edited=editClip(source,edit);
 return ['before','after'].map((side,i)=>{const result=editClip(edited,trimAtCursor(undefined,edited.duration,time,side));result.name=(source.name||'Clip').slice(0,450)+' · tramo '+(i+1);return result});
}
