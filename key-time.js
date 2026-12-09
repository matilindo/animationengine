// Shift authored keys together; reject rather than silently discard any key.
export function retimeKeys(composition, offset, duration, factor=1, anchor=0){
 if(!Number.isFinite(offset)||!Number.isFinite(duration)||duration<=0)throw Error('Desplazamiento o duración inválidos.');
 if(!Number.isFinite(factor)||factor<.1||factor>10||!Number.isFinite(anchor)||anchor<0||anchor>duration)throw Error('Factor entre 0,1 y 10 y punto fijo dentro del clip.');
 const next=structuredClone(composition);let count=0;
 const shift=keys=>{let previous=-Infinity;for(const key of keys){const time=anchor+(key.time-anchor)*factor+offset;if(!Number.isFinite(time)||time<0||time>duration)throw Error('Alguna clave quedaría fuera del clip. No se cambió ninguna.');if(Math.fround(time)<=previous)throw Error('Las claves quedarían demasiado próximas. No se cambió ninguna.');previous=Math.fround(time);key.time=time;count++}};
 for(const keys of Object.values(next.poseKeys||{}))shift(keys);
 for(const config of Object.values(next.ik||{}))if(config.keys?.length)shift(config.keys);
 if(!count)throw Error('No hay claves de pose o IK para desplazar.');
 return {composition:next,count};
}

export function shiftKeyTimes(composition,offset,duration){return retimeKeys(composition,offset,duration)}
