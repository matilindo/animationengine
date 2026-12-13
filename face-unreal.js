import {FACE_NAMES,validateFaceTake,sampleFace} from './face-motion.js';

// Live Link Face interchange order (52 ARKit expressions + 9 rotations).
// MediaPipe estimates are not ARKit measurements. Unsupported channels are zero.
export const UNREAL_FACE_CHANNELS=[
 'EyeBlinkLeft','EyeLookDownLeft','EyeLookInLeft','EyeLookOutLeft','EyeLookUpLeft','EyeSquintLeft','EyeWideLeft',
 'EyeBlinkRight','EyeLookDownRight','EyeLookInRight','EyeLookOutRight','EyeLookUpRight','EyeSquintRight','EyeWideRight',
 'JawForward','JawRight','JawLeft','JawOpen','MouthClose','MouthFunnel','MouthPucker','MouthRight','MouthLeft',
 'MouthSmileLeft','MouthSmileRight','MouthFrownLeft','MouthFrownRight','MouthDimpleLeft','MouthDimpleRight',
 'MouthStretchLeft','MouthStretchRight','MouthRollLower','MouthRollUpper','MouthShrugLower','MouthShrugUpper',
 'MouthPressLeft','MouthPressRight','MouthLowerDownLeft','MouthLowerDownRight','MouthUpperUpLeft','MouthUpperUpRight',
 'BrowDownLeft','BrowDownRight','BrowInnerUp','BrowOuterUpLeft','BrowOuterUpRight','CheekPuff','CheekSquintLeft',
 'CheekSquintRight','NoseSneerLeft','NoseSneerRight','TongueOut',
 'HeadYaw','HeadPitch','HeadRoll','LeftEyeYaw','LeftEyePitch','LeftEyeRoll','RightEyeYaw','RightEyePitch','RightEyeRoll'
];
export const UNREAL_FACE_FPS=60;
const captured=new Set(FACE_NAMES);
export function unrealFaceCSV(take){
 if(!validateFaceTake(take))throw Error('Primero grabá o abrí una toma facial.');
 const duration=take.frames.at(-1)[0],last=Math.max(1,Math.ceil(duration*UNREAL_FACE_FPS-1e-8));
 const rows=[['Timecode','BlendShapeCount',...UNREAL_FACE_CHANNELS].join(',')];
 for(let frame=0;frame<=last;frame++){
  const seconds=Math.floor(frame/60),pad=n=>String(n).padStart(2,'0');
  const timecode=`00:${pad(Math.floor(seconds/60))}:${pad(seconds%60)}:${pad(frame%60)}.000`;
  const values=sampleFace(take,Math.min(frame/60,duration));
  rows.push([timecode,61,...UNREAL_FACE_CHANNELS.map(name=>{
   const source=name[0].toLowerCase()+name.slice(1);
   return (captured.has(source)?values[source]||0:0).toFixed(6);
  })].join(','));
 }
 return rows.join('\r\n')+'\r\n';
}

export function unrealFaceImporter(take,template){
 const token='CSV_TEXT = "__ANIMATIONENGINE_CSV__"';
 if(!template.includes(token))throw Error('Plantilla de importación Unreal inválida.');
 // CSV contains only the fixed header, numeric values, delimiters and timecodes.
 // JSON quoted ASCII strings are also valid Python string literals.
 return template.replace(token,'CSV_TEXT = '+JSON.stringify(unrealFaceCSV(take)));
}
