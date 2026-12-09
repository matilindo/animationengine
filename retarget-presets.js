import {retargetRotationBasis,validateRetargetBoneBases} from './retarget.js';
export function validateRetargetPresets(presets=[]){
 if(!Array.isArray(presets)||presets.length>20)throw Error('Hasta 20 correspondencias guardadas por proyecto.');
 for(const p of presets){if(!p||typeof p.name!=='string'||!p.name.trim()||p.name.length>80||typeof p.mapping!=='object'||!p.mapping||Array.isArray(p.mapping)||!Object.keys(p.mapping).length||Object.keys(p.mapping).length>512||!Number.isFinite(p.scale)||p.scale<.001||p.scale>1000||typeof p.translationBone!=='string')throw Error('Correspondencia guardada inválida.');if(!['local','world'].includes(p.rotationMode??'local'))throw Error('Modo de correspondencia inválido.');retargetRotationBasis(p.rotationBasis);validateRetargetBoneBases(p.boneBases,p.mapping);const targets=new Set();for(const [from,to] of Object.entries(p.mapping)){if(!from||from.length>1000||typeof to!=='string'||!to||to.length>1000||targets.has(to))throw Error('Huesos inválidos o destino repetido.');targets.add(to)}if(p.translationBone&&!Object.hasOwn(p.mapping,p.translationBone))throw Error('Desplazamiento sin correspondencia.');}
 return structuredClone(presets);
}
export function compatiblePreset(preset,sources,targets){validateRetargetPresets([preset]);const sourceNames=new Set(sources),targetNames=new Set(targets);for(const [from,to] of Object.entries(preset.mapping))if(!sourceNames.has(from)||!targetNames.has(to))throw Error('La correspondencia requiere huesos que no están disponibles: '+from+' → '+to);return structuredClone(preset)}

export function renameRetargetPreset(presets,index,name){
 const items=validateRetargetPresets(presets);
 if(!Number.isInteger(index)||!items[index])throw Error('Elegí una correspondencia.');
 name=typeof name==='string'?name.trim():'';
 if(items.some((p,i)=>i!==index&&p.name.trim().toLowerCase()===name.toLowerCase()))throw Error('Ese nombre ya existe.');
 items[index].name=name;return validateRetargetPresets(items);
}
export function removeRetargetPreset(presets,index){
 const items=validateRetargetPresets(presets);
 if(!Number.isInteger(index)||!items[index])throw Error('Elegí una correspondencia.');
 items.splice(index,1);return items;
}

export function encodeRetargetPresets(presets){
 const items=validateRetargetPresets(presets);
 if(!items.length)throw Error('No hay correspondencias para exportar.');
 return JSON.stringify({format:'actionforge-local-retarget',version:4,presets:items},null,2);
}
export function importRetargetPresets(text,current=[]){
 if(typeof text!=='string'||text.length>2_000_000)throw Error('Archivo de correspondencias demasiado grande.');
 const data=JSON.parse(text);
 if(data?.format!=='actionforge-local-retarget'||![1,2,3,4].includes(data.version))throw Error('Formato de correspondencias no admitido.');
 if(!Array.isArray(data.presets)||!data.presets.length)throw Error('El archivo no contiene correspondencias.');
 const incoming=validateRetargetPresets(data.presets),items=validateRetargetPresets(current);
 if(items.length+incoming.length>20)throw Error('Hasta 20 correspondencias guardadas por proyecto.');
 const used=new Set(items.map(p=>p.name.trim().toLowerCase()));
 for(const preset of incoming){const base=preset.name.trim();let name=base,n=2;while(used.has(name.toLowerCase())){const suffix=' ('+n+++')';name=base.slice(0,80-suffix.length)+suffix}preset.name=name;used.add(name.toLowerCase());items.push(preset)}
 return validateRetargetPresets(items);
}
