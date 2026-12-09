// A local snapshot: no inference, external requests or source-project writes.
export function validateRGBLibrary(data){
 if(data?.version!==1||!Array.isArray(data.items)||data.items.length>1000)throw Error('Biblioteca RGB MoCap inválida.');
 const ids=new Set();
 return data.items.map(item=>{
  if(!item||typeof item.id!=='string'||ids.has(item.id)||typeof item.name!=='string'||item.name.length>300||!Number.isFinite(item.seconds)||item.seconds<0||typeof item.model!=='string'||typeof item.result!=='string')throw Error('Captura RGB MoCap inválida.');
  if(item.file!==null&&!/^rgb-library\/[a-zA-Z0-9_-]+\.fbx$/.test(item.file))throw Error('Ruta RGB MoCap inválida.');
  ids.add(item.id);return {...item};
 });
}
