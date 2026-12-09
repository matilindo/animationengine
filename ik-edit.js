import {ikWeightAt,validateIKRotation} from './ik.js';
export function moveIKTarget(config,index,target){
 if(!Array.isArray(target)||target.length!==3||!target.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000))throw Error('Objetivo IK inválido.');
 const next=structuredClone(config);
 if(next.keys?.length){if(!Number.isInteger(index)||!next.keys[index])throw Error('Seleccioná una clave IK.');next.keys[index].target=[...target]}
 else next.target=[...target];
 return next;
}
export function moveIKKeyTime(keys,index,time,duration){
 if(!Number.isInteger(index)||!keys?.[index])throw Error('Seleccioná una clave IK.');
 if(!Number.isFinite(time)||time<0||time>duration)throw Error('El tiempo debe estar dentro del clip.');
 if(keys.some((k,i)=>i!==index&&Math.abs(Math.fround(k.time)-Math.fround(time))<1e-6))throw Error('Ya existe una clave IK en ese tiempo.');
 const next=structuredClone(keys),key=next[index];key.time=time;next.sort((a,b)=>a.time-b.time);return {keys:next,index:next.indexOf(key)};
}

export function createFootContact(target,pole,start,end,fade,duration,rotation){
 if(rotation!==undefined)validateIKRotation(rotation);
 const vec=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000);
 if(!vec(target)||!vec(pole)||Math.hypot(...pole)<1e-6)throw Error('Posición o dirección del contacto inválidas.');
 if(![start,end,fade,duration].every(Number.isFinite)||duration<=0||duration>600||start<0||end>duration||end<=start||fade<=0)throw Error('Elegí un intervalo dentro del clip y una transición positiva.');
 const times=new Map([[0,0],[duration,0],[Math.max(0,start-fade),0],[Math.fround(end+fade)>=Math.fround(duration)?duration:Math.min(duration,end+fade),0],[start,1],[end,1]]);
 const keys=[...times].sort((a,b)=>a[0]-b[0]).map(([time,weight])=>({time,weight,target:[...target],pole:[...pole],...(rotation?{rotation:[...rotation]}:{}),mode:'smooth'}));
 for(let i=1;i<keys.length;i++)if(Math.fround(keys[i].time)<=Math.fround(keys[i-1].time))throw Error('Los límites del contacto están demasiado próximos.');
 return {enabled:true,weight:0,target:[...target],pole:[...pole],keys};
}

export function addFootContact(existing,target,pole,start,end,fade,duration,rotation){
 const contact=createFootContact(target,pole,start,end,fade,duration,rotation);
 if(!existing?.keys?.length){if(existing?.enabled&&(existing.weight??1)>0)throw Error('Desactivá el objetivo fijo antes de crear un contacto.');return contact}
 if(!existing.enabled)throw Error('Activá las claves IK existentes antes de añadir un contacto.');
 const from=Math.max(0,start-fade),to=Math.min(duration,end+fade);
 // Insert only inside an inactive gap. Keep original keys and their tangents unchanged.
 if(ikWeightAt(existing,from)!==0||ikWeightAt(existing,to)!==0||existing.keys.some(key=>key.time>=from&&key.time<=to))throw Error('El contacto y sus transiciones deben quedar en un espacio sin claves y con influencia IK cero.');
 const inserted=contact.keys.filter(key=>key.time>=from&&key.time<=to),keys=[...structuredClone(existing.keys),...inserted].sort((a,b)=>a.time-b.time);
 if(keys.length>500)throw Error('Hasta 500 claves IK por extremidad.');
 for(let i=1;i<keys.length;i++)if(Math.fround(keys[i].time)<=Math.fround(keys[i-1].time))throw Error('El contacto está demasiado cerca de otra clave.');
 return {...structuredClone(existing),keys};
}

// Build a reviewed batch atomically; never replace pre-existing animation keys.
export function createFootContactBatch(existing,contacts,pole,fade,duration){
 if(existing?.keys?.length||existing?.enabled&&(existing.weight??1)>0)throw Error('El lote requiere un pie sin claves IK ni objetivo fijo activo.');
 if(!Array.isArray(contacts)||!contacts.length||contacts.length>100)throw Error('Elegí entre 1 y 100 apoyos.');
 if(!Number.isFinite(fade)||fade<=0)throw Error('La transición debe ser positiva.');
 const sorted=[...contacts].sort((a,b)=>a.start-b.start),keys=[];
 for(let i=0;i<sorted.length;i++){
  const c=sorted[i],previous=sorted[i-1],next=sorted[i+1];
  if(previous&&c.start<=previous.end)throw Error('Los apoyos no pueden solaparse ni tocarse.');
  const safeFade=Math.min(fade,previous?(c.start-previous.end)/3:fade,next?(next.start-c.end)/3:fade);
  const contact=createFootContact(c.target,pole,c.start,c.end,safeFade,duration,c.rotation);
  const lo=Math.max(0,c.start-safeFade),hi=Math.min(duration,c.end+safeFade);
  keys.push(...contact.keys.filter(k=>k.time>=lo&&k.time<=hi));
 }
 if(keys[0].time>0)keys.unshift({...structuredClone(keys[0]),time:0,weight:0});
 if(keys.at(-1).time<duration)keys.push({...structuredClone(keys.at(-1)),time:duration,weight:0});
 if(keys.length>500)throw Error('Hasta 500 claves IK por extremidad.');
 for(let i=1;i<keys.length;i++)if(Math.fround(keys[i].time)<=Math.fround(keys[i-1].time))throw Error('Los apoyos están demasiado próximos.');
 return {enabled:true,weight:0,target:[...sorted[0].target],pole:[...pole],keys};
}

export function createPairedFootContacts(existing={},batches,fade,duration){
 if(!batches||typeof batches!=='object'||Array.isArray(batches))throw Error('Lote de pies inválido.');
 const entries=Object.entries(batches);if(!entries.length||entries.some(([id])=>!['leg_l','leg_r'].includes(id)))throw Error('Elegí apoyos de uno o ambos pies.');
 const result=structuredClone(existing);
 for(const [id,batch] of entries)result[id]=createFootContactBatch(existing[id],batch.contacts,batch.pole,fade,duration);
 return result;
}


