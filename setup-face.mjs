import {mkdir,cp,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const destination=new URL('./public/face/',import.meta.url);
await mkdir(destination,{recursive:true});
await cp(new URL('./node_modules/@mediapipe/tasks-vision/wasm/',import.meta.url),new URL('wasm/',destination),{recursive:true});
await cp(new URL('./node_modules/@mediapipe/tasks-vision/LICENSE',import.meta.url),new URL('LICENSE',destination));
await cp(new URL('./node_modules/@mediapipe/tasks-vision/NOTICE',import.meta.url),new URL('NOTICE',destination));
const path=new URL('face_landmarker.task',destination),hash='64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff';
const valid=data=>createHash('sha256').update(data).digest('hex')===hash;
let existing;try{existing=await readFile(path);}catch{}
if(!existing||!valid(existing)){
 const response=await fetch('https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',{signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Error('No se pudo descargar el modelo facial: '+response.status);
 const data=Buffer.from(await response.arrayBuffer());if(!valid(data))throw Error('La integridad del modelo facial no coincide.');await writeFile(path,data);
}
console.log('Motor y modelo facial preparados en public/face. La webcam se procesa localmente.');
