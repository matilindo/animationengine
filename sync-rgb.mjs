import {createReadStream} from 'node:fs';
import {readFile,readdir,mkdir,copyFile,writeFile,rename,stat} from 'node:fs/promises';
import {join,dirname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {validateRGBLibrary} from './rgb-library.js';
const app=dirname(fileURLToPath(import.meta.url));
const installation=process.argv[2]||'J:/RGBMoCap',root=join(installation,'projects');
const destination=join(app,'public','rgb-library'),published=join(app,'dist','rgb-library');
const run=args=>new Promise((resolve,reject)=>{
 const child=spawn(join(installation,'runtime','python.exe'),['-I','-X','utf8','-B',join(installation,'cli_boot.py'),...args],{windowsHide:true,stdio:['ignore','pipe','pipe']});
 let output='';for(const stream of [child.stdout,child.stderr])stream.on('data',b=>{output=(output+b.toString()).slice(-16000)});
 child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error(output||'Falló la exportación RGB MoCap.')));
});
await mkdir(destination,{recursive:true});await mkdir(published,{recursive:true});
let items=[];try{items=validateRGBLibrary(JSON.parse(await readFile(join(destination,'catalog.json'),'utf8')))}catch(e){if(e.code!=='ENOENT')throw e}
let failures=0;
for(const dir of await readdir(root,{withFileTypes:true})){
 if(!dir.isDirectory()||dir.isSymbolicLink())continue;
 const take=join(root,dir.name,'exmr');let raw,p;
 try{raw=await readFile(join(take,'project.json'),'utf8');p=JSON.parse(raw)}catch(e){if(e.code==='ENOENT')continue;throw e}
 if(p.stages?.correct?.status!=='complete'||p.pipeline?.result!=='corrected_initial')continue;
 const resultFile=join(take,'corrected_initial.pt');
 const hash=createHash('sha256').update(raw);for await(const chunk of createReadStream(resultFile))hash.update(chunk);const signature=hash.digest('hex').slice(0,20);
 const projectId=createHash('sha256').update(dir.name).digest('hex').slice(0,16),id=projectId+'-'+signature;
 if(items.some(i=>i.id===id&&i.file)){console.log('Sin cambios: '+dir.name);continue}
 const filename=id+'.fbx',output=join(destination,filename);
 try{
  console.log('Exportando: '+dir.name);
  // Unique destination, never overwrite exports or alter correction settings.
  try{await stat(output);throw Error('Existe una exportación sin catálogo: '+output)}catch(e){if(e.code!=='ENOENT')throw e}
  await run(['export',take,'--model','exmr','--result','corrected_initial','--format','fbx','--fbx-profile','generic','--output',output,'--json']);
  const bytes=await readFile(output);if(bytes.length<24||!bytes.subarray(0,20).toString().startsWith('Kaydara FBX Binary'))throw Error('La exportación no produjo un FBX binario válido.');
  await copyFile(output,join(published,filename));
  const item={id,name:basename(p.source.path).replace(/\.[^.]+$/,'')+' · '+new Date().toISOString().slice(0,16).replace('T',' ')+' UTC',seconds:Number(p.end)-Number(p.start),model:'exmr',result:'corrected_initial',file:'rgb-library/'+filename};
  const next=[item,...items.filter(i=>i.id!==projectId||i.file)];validateRGBLibrary({version:1,items:next});
  for(const folder of [destination,published]){const tmp=join(folder,'catalog-'+randomUUID()+'.tmp');await writeFile(tmp,JSON.stringify({version:1,items:next},null,2));await rename(tmp,join(folder,'catalog.json'))}
  items=next;console.log('Captura añadida; versiones anteriores conservadas.');
 }catch(e){failures++;console.error(e.message)}
}
if(failures)process.exitCode=1;else console.log('Biblioteca actualizada. Pulsá Consultar biblioteca en AnimationEngine.');

