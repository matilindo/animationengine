// Local launcher. Uses only Node built-ins; never installs or downloads packages.
import http from 'node:http';
import {spawn} from 'node:child_process';
import {existsSync,openSync,closeSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const directory=dirname(fileURLToPath(import.meta.url));
export function probe(port){return new Promise(resolveProbe=>{const request=http.get({hostname:'127.0.0.1',port,path:'/',timeout:1000},response=>{let body='';response.setEncoding('utf8');response.on('data',part=>{if(body.length<100000)body+=part});response.on('end',()=>resolveProbe(response.statusCode===200&&body.includes('<title>AnimationEngine</title>')?'ready':'occupied'));response.on('error',()=>resolveProbe('occupied'))});request.on('timeout',()=>request.destroy());request.on('error',error=>resolveProbe(error.code==='ECONNREFUSED'?'off':'occupied'))})}
export async function ensureServer({port=4173,cwd=directory}={}){
 const initial=await probe(port);if(initial==='ready')return {reused:true,port};if(initial!=='off')throw Error('El puerto '+port+' está ocupado por otra aplicación. No se modificó ese proceso.');
 if(!existsSync(join(cwd,'dist','index.html'))||!existsSync(join(cwd,'node_modules','vite','bin','vite.js')))throw Error('Falta la compilación o las dependencias de AnimationEngine.');
 const output=openSync(join(cwd,'preview.log'),'a'),errors=openSync(join(cwd,'preview-error.log'),'a');let child;
 try{child=spawn(process.execPath,[join(cwd,'node_modules','vite','bin','vite.js'),'preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd,detached:true,windowsHide:true,stdio:['ignore',output,errors]})}finally{closeSync(output);closeSync(errors)}
 let failed=null;child.on('error',error=>{failed=error});child.unref();
 for(let i=0;i<40;i++){if(failed)throw failed;if(await probe(port)==='ready')return {reused:false,port,pid:child.pid};if(child.exitCode!==null)break;await new Promise(resolveWait=>setTimeout(resolveWait,250))}
 throw Error('No se pudo iniciar el editor. Revisá preview-error.log en la carpeta de la aplicación.');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const result=await ensureServer();console.log(result.reused?'AnimationEngine ya estaba encendido.':'AnimationEngine iniciado en segundo plano.');console.log('http://127.0.0.1:4173/');if(!process.argv.includes('--no-browser')){const browser=spawn('explorer.exe',['http://127.0.0.1:4173/'],{detached:true,windowsHide:true,stdio:'ignore'});browser.on('error',()=>console.log('Abrí manualmente la dirección indicada.'));browser.unref()}}
 catch(error){console.error(error.message);process.exitCode=1}
}
