export const PROJECT_VERSION=20;

export function encodeBuffer(buffer){const bytes=new Uint8Array(buffer);let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(text)}

export function decodeBuffer(text){
 if(typeof text!=='string'||text.length>350_000_000)throw Error('Modelo incluido inválido o demasiado grande.');
 // Decode into one preallocated byte array. Avoid Uint8Array.from(string):
 // its iterable path can allocate an enormous temporary array of characters.
 const clean=text.replace(/[\t\n\f\r ]/g,'');
 const padding=clean.endsWith('==')?2:clean.endsWith('=')?1:0;
 const firstPad=clean.indexOf('=');
 if(clean.length%4===1||(padding&&clean.length%4!==0)||(firstPad!==-1&&firstPad!==clean.length-padding))throw Error('El modelo incluido está dañado.');
 const bytes=new Uint8Array(Math.floor(clean.length*3/4)-padding);let offset=0;
 try{for(let i=0;i<clean.length;i+=65536){const part=atob(clean.slice(i,i+65536));for(let j=0;j<part.length;j++)bytes[offset++]=part.charCodeAt(j);}}
 catch{throw Error('El modelo incluido está dañado.');}
 return bytes.buffer;
}

function vec(v){return Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)}

export function validateProject(p){if(!p||p.format!=='actionforge-local'||![1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,PROJECT_VERSION].includes(p.version))throw Error('Proyecto incompatible. Se requiere un proyecto de versión 1 a 20.');if(typeof p.name!=='string'||!p.name||p.name.length>1000)throw Error('Nombre de modelo inválido.');const s=p.state;if(!s||!Number.isInteger(s.clip)||s.clip<0||!Number.isFinite(s.time)||s.time<0||![.25,.5,1,1.5,2].includes(s.speed)||!['loop','bones','wire','grid'].every(k=>typeof s[k]==='boolean')||!vec(s.camera)||!vec(s.target))throw Error('El estado del proyecto está dañado.');if(s.edits!==undefined){if(!s.edits||typeof s.edits!=='object'||Array.isArray(s.edits)||Object.keys(s.edits).length>10000)throw Error('Ediciones inválidas.');for(const [key,e] of Object.entries(s.edits)){if(!/^\d+$/.test(key)||!e||![e.start,e.end,e.speed].every(Number.isFinite)||e.start<0||e.end<=e.start||e.speed<.1||e.speed>4||typeof e.reverse!=='boolean'||(e.travelMode!==undefined&&!['inPlace','origin'].includes(e.travelMode))||(e.inPlace!==undefined&&(typeof e.inPlace!=='string'||e.inPlace.length>1000)))throw Error('Ediciones inválidas.')}}if(s.title!==undefined&&(typeof s.title!=='string'||s.title.length>120))throw Error('Nombre de proyecto inválido.');const b=decodeBuffer(p.model);if(b.byteLength<20||new DataView(b).getUint32(0,true)!==0x46546c67)throw Error('El proyecto no contiene un GLB válido.');return b}

export function makeProject(buffer,name,state){return {format:'actionforge-local',version:PROJECT_VERSION,name,state,model:encodeBuffer(buffer)}}

export async function localProject(operation,value){return new Promise((resolve,reject)=>{const request=indexedDB.open('actionforge-local-projects',1);request.onupgradeneeded=()=>request.result.createObjectStore('projects');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result;const tx=db.transaction('projects',operation==='save'?'readwrite':'readonly');const store=tx.objectStore('projects');const action=operation==='save'?store.put(value,'last'):store.get('last');let result;action.onsuccess=()=>result=action.result;tx.oncomplete=()=>{db.close();resolve(result)};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error('No se pudo acceder al guardado local.'))}}})}

