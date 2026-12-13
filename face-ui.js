import {FACE_NAMES,validateFaceTake,sampleFace,faceBindings,applyFace} from './face-motion.js';
import {unrealFaceCSV,unrealFaceImporter} from './face-unreal.js';
import unrealImporterTemplate from './unreal/import_face_take.py?raw';



export function setupFaceUI({getModel,getTime,loadDemo,loadRealistic}){

 const panel=document.getElementById('panel-face');

 panel.innerHTML=`<h2>CAPTURA FACIAL · WEB CAM</h2>

 <p>Procesamiento local con MediaPipe. No se envían imágenes ni se graba video o audio. La cámara se enciende solo al pulsar Iniciar.</p>

 <button id="face-demo">Cargar rostro de prueba</button><p class="hint">Reemplaza el personaje y apaga la cámara; conserva la toma facial. Guardá primero tu proyecto corporal. Busto humano estilizado propio: 44 controles de labios, mandíbula, párpados, mirada, cejas y mejillas.</p>

 <button id="face-realistic">Cargar rostro humano · Face Cap</button>
 <p class="hint">Cabeza texturizada con 51 controles compatibles. Ejemplo de Face Cap / Bannaflak para pruebas locales; no incluido en el repositorio. Reemplaza el personaje, apaga la cámara y conserva tu toma.</p>
 <p id="face-compatible" aria-live="polite"></p>

 <video id="face-video" muted playsinline hidden></video>

 <button id="face-start">Iniciar cámara</button><button id="face-stop" disabled>Apagar cámara</button>

 <button id="face-neutral" disabled>Calibrar expresión neutra</button>

 <p class="hint">Mirá de frente con la boca cerrada. Calibrar resta tu expresión actual; al reiniciar la cámara se restablece.</p>

 <button id="face-record" disabled>Grabar expresiones (máximo 60 s)</button><button id="face-end" disabled>Terminar grabación</button>

 <p id="face-status" role="status">Cámara apagada.</p>

 <h2>TOMA FACIAL</h2><p>Una toma por proyecto. Grabar de nuevo reemplaza la anterior solo al terminar una toma válida. Se guarda con el proyecto.</p>

 <button id="face-example">Cargar toma de ejemplo (reemplaza la actual)</button>

 <label class="check"><input id="face-sync" type="checkbox" checked> Seguir el tiempo de la animación corporal</label>

 <button id="face-play" disabled>Reproducir solo rostro</button><label>Tiempo facial <input id="face-seek" type="range" min="0" max="1" step="0.01" value="0" disabled></label>

 <p id="face-time">Sin toma</p><button id="face-save" disabled>Descargar toma facial</button>

 <label class="file-button">Abrir toma facial<input id="face-file" type="file" accept=".json" hidden></label>
 <h2>UNREAL / METAHUMAN · EXPERIMENTAL</h2>
 <button id="face-unreal-csv" disabled>Exportar CSV para Unreal / MetaHuman</button>
 <button id="face-unreal-script" disabled>Descargar importador Unreal con esta toma</button>
 <p class="hint">Exporta la toma completa desde cero a 60 fps interpolados, sin aumentar el detalle capturado. No necesita cargar un MetaHuman en este visor. Lengua y giros de cabeza/ojos quedan en cero; los lados corresponden a la persona, no al espejo de la cámara.</p>
 <details><summary>Cómo llevar la toma a MetaHuman</summary>
 <ol><li>En Unreal activá Live Link, LiveLinkFaceImporter y Apple ARKit Face Support. Reiniciá si lo solicita.</li>
 <li>Importá el CSV desde el Content Browser. Se crea una Level Sequence con curvas faciales.</li>
 <li>Abrí la secuencia y seleccioná su sujeto Live Link en la entrada ARKit de tu MetaHuman. En versiones con esos controles: Use ARKit Face y ARKit Face Subj.</li>
 <li>Reproducí la secuencia y comprobá boca, parpadeos y lados. La correspondencia MediaPipe/ARKit es aproximada; no incluye la animación del cuerpo.</li></ol>
 <p>Alternativa: activá también Python Editor Script Plugin y ejecutá el importador descargado desde Tools → Execute Python Script. Incluye esta toma y crea un recurso nuevo en /Game/AnimationEngine/Facial. No modifica el personaje. No necesitás usar ambas formas de importación.</p>
 <p>La conexión visual al MetaHuman requiere comprobar el personaje y su versión de Unreal. No es una captura de profundidad de MetaHuman Animator ni una transmisión en vivo.</p></details>

 <p class="hint">La toma usa segundos desde cero, mantiene su última expresión al terminar y no se desplaza al recortar clips corporales. Exportar «Clip activo» incluye la cara; «Todas» exporta la toma facial como clip separado. No aplica a la exportación física.</p>

 <p class="hint">Requiere un GLB con morph targets de nombres MediaPipe, por ejemplo jawOpen y eyeBlinkLeft. No genera expresiones ni un rig facial en modelos Mixamo sin estos controles. No incluye giro de cabeza, lengua ni seguimiento corporal.</p>`;

 const $=id=>document.getElementById('face-'+id);

 let mapping=[],take=null,stream=null,detector=null,generation=0,raf=0,starting=false,live={},raw={},neutral={},record=null,preview=false,previewTime=0,previous=0,lastVideo=-1,lastDetection=0;

 const say=message=>$('status').textContent=message;

 const endTime=()=>take?.frames.at(-1)[0]||0;

 function buttons(){const active=!!stream; $('start').disabled=active||starting;$('stop').disabled=!active&&!starting;$('record').disabled=!active||starting||!!record;$('neutral').disabled=!active||starting||!!record;$('end').disabled=!record;for(const id of ['play','seek','save','unreal-csv','unreal-script'])$(id).disabled=!take||active||starting;$('file').disabled=active||starting;$('example').disabled=active||starting;}

 function updateTake(){ $('seek').max=endTime()||1;$('seek').value=0;previewTime=0;preview=false;$('play').textContent='Reproducir solo rostro';$('time').textContent=take?`${take.frames.length} muestras · ${endTime().toFixed(2)} s`:'Sin toma';buttons();}

 function finish(){if(!record)return;const frames=record.frames;record=null;if(frames.length>=2){take=validateFaceTake({version:1,names:[...FACE_NAMES],frames});updateTake();say('Toma guardada en memoria. Apagá la cámara para reproducirla y guardá el proyecto.');}else say('Toma demasiado corta; se conserva la anterior.');buttons();}

 function stop(){generation++;starting=false;cancelAnimationFrame(raf);finish();stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;$('video').hidden=true;detector?.close();detector=null;raw={};live={};neutral={};applyFace(mapping,{});buttons();}

 async function start(){

  if(starting||stream)return;starting=true;const ticket=++generation;buttons();say('Preparando cámara y detector local…');let pendingStream,pendingDetector;

  try{

   if(!navigator.mediaDevices?.getUserMedia)throw Error('La cámara requiere localhost o HTTPS y un navegador compatible.');

   const response=await fetch('./face/face_landmarker.task',{method:'HEAD'});if(!response.ok||!response.headers.get('content-type')?.includes('octet-stream')){ // Vite fallback may return HTML with 200.

    if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error('Falta preparar el modelo facial. Ejecutá npm run setup-face y volvé a compilar la app.');

   }

   pendingStream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480}},audio:false});

   if(ticket!==generation){pendingStream.getTracks().forEach(t=>t.stop());return;}

   stream=pendingStream;$('video').srcObject=stream;$('video').hidden=false;await $('video').play();

   const {FilesetResolver,FaceLandmarker}=await import('@mediapipe/tasks-vision');

   const files=await FilesetResolver.forVisionTasks('./face/wasm');

   pendingDetector=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'./face/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true});

   if(ticket!==generation){pendingDetector.close();return;}

   detector=pendingDetector;starting=false;neutral={};lastVideo=-1;lastDetection=0;buttons();say('Cámara activa. Ajustá la iluminación y mirá de frente.');

   stream.getVideoTracks()[0].addEventListener('ended',()=>{if(ticket===generation){stop();say('La cámara se desconectó.');}});

   const tick=now=>{

    if(ticket!==generation)return;

    try{

     if($('video').readyState>=2&&$('video').currentTime!==lastVideo&&now-lastDetection>=1000/30){

      lastVideo=$('video').currentTime;lastDetection=now;

      const result=detector.detectForVideo($('video'),now),categories=result.faceBlendshapes?.[0]?.categories;

      raw=categories?Object.fromEntries(categories.map(c=>[c.categoryName,c.score])):{};

      for(const n of FACE_NAMES){const v=Math.max(0,Math.min(1,((raw[n]||0)-(neutral[n]||0))/(1-(neutral[n]||0)||1)));live[n]=(live[n]||0)*.55+v*.45;}

      if(record){const elapsed=(now-record.start)/1000;if(elapsed<=60&&record.frames.length<1801){const time=record.frames.length?elapsed:0;record.frames.push([time,...FACE_NAMES.map(n=>Number(live[n].toFixed(5)))]);say(`Grabando ${elapsed.toFixed(1)} s${categories?'':' · sin rostro, regresando a neutro'}`);}else finish();}

      else say(categories?'Rostro detectado · cámara activa.':'No se detecta un rostro. Acercate y revisá la luz.');

     }

     raf=requestAnimationFrame(tick);

    }catch(error){stop();say('Se detuvo la captura: '+error.message);}

   };raf=requestAnimationFrame(tick);

  }catch(error){pendingStream?.getTracks().forEach(t=>t.stop());if(ticket===generation){stop();say('No se pudo iniciar: '+error.message);}}

 }

 $('start').onclick=start;$('stop').onclick=()=>{stop();say('Cámara apagada.');};

 $('neutral').onclick=()=>{if(!Object.keys(raw).length){say('Primero debe detectarse un rostro.');return;}neutral=Object.fromEntries(FACE_NAMES.map(n=>[n,Math.min(.9,raw[n]||0)]));live={};say('Expresión neutra calibrada.');};

 $('record').onclick=()=>{if(!Object.keys(raw).length){say('Primero debe detectarse un rostro.');return;}record={start:performance.now(),frames:[]};buttons();};$('end').onclick=finish;

 $('play').onclick=()=>{$('sync').checked=false;preview=!preview;if(previewTime>=endTime())previewTime=0;$('play').textContent=preview?'Pausar rostro':'Reproducir solo rostro';};

 $('seek').oninput=()=>{$('sync').checked=false;preview=false;previewTime=Number($('seek').value);$('play').textContent='Reproducir solo rostro';};

 $('sync').onchange=()=>{preview=false;$('play').textContent='Reproducir solo rostro';};

 $('example').onclick=()=>{take={version:1,names:['jawOpen','eyeBlinkLeft','eyeBlinkRight','mouthSmileLeft','mouthSmileRight','browInnerUp'],frames:[[0,0,0,0,0,0,0],[1,1,0,0,0,0,0],[2,0,1,1,0,0,0],[3,0,0,0,1,1,1],[4,0,0,0,0,0,0]]};updateTake();$('sync').checked=false;preview=true;$('play').textContent='Pausar rostro';say('Toma sintética de prueba. No usa la cámara.');};

 $('demo').onclick=async()=>{const button=$('demo');button.disabled=true;stop();const previousTake=take;try{await loadDemo();take=previousTake;updateTake();say(take?'Rostro de prueba cargado con tu toma facial. Podés reproducirla o volver a iniciar la cámara.':'Rostro de prueba cargado. Podés iniciar la cámara.');}catch(e){take=previousTake;updateTake();say(e.message);}finally{button.disabled=false;}};

 $('realistic').onclick=async()=>{const button=$('realistic');button.disabled=true;$('demo').disabled=true;stop();const previousTake=take;try{await loadRealistic();take=previousTake;updateTake();say('Rostro Face Cap cargado. Probá la toma de ejemplo o iniciá la cámara.');}catch(e){take=previousTake;updateTake();say(e.message);}finally{button.disabled=false;$('demo').disabled=false;}};

 $('save').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(take)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='toma-facial.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 function exportUnreal(script){try{const data=script?unrealFaceImporter(take,unrealImporterTemplate):unrealFaceCSV(take);const url=URL.createObjectURL(new Blob([data],{type:script?'text/x-python;charset=utf-8':'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=script?'importar_toma_animationengine.py':'AnimationEngine_Face.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);say(script?'Importador descargado con esta toma. Ejecutalo dentro de Unreal con los plugins indicados.':'CSV descargado. Importalo con LiveLinkFaceImporter en Unreal; después conectá el sujeto al MetaHuman.');}catch(e){say(e.message);}}
 $('unreal-csv').onclick=()=>exportUnreal(false);$('unreal-script').onclick=()=>exportUnreal(true);

 $('file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>2_000_000)throw Error('Toma facial mayor de 2 MB.');take=validateFaceTake(JSON.parse(await file.text()));updateTake();say('Toma facial cargada.');}catch(error){say(error.message);}finally{e.target.value='';}};

 window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden&&(stream||starting)){stop();say('Cámara apagada al ocultar la aplicación.');}});

 return {

  snapshot:()=>take?structuredClone(take):null,

  setModel(saved){stop();take=saved?structuredClone(validateFaceTake(saved)):null;mapping=faceBindings(getModel());updateTake();say(take?'Toma facial recuperada · cámara apagada.':'Cámara apagada.');const names=new Set(mapping.map(b=>b.name));$('compatible').textContent=names.size?`${names.size} expresiones reconocidas en el modelo.`:'El personaje no tiene expresiones faciales compatibles. Podés capturar una toma o usar el rostro de prueba.';},

  update(now){const dt=previous?Math.min(.1,(now-previous)/1000):0;previous=now;if(preview){previewTime=Math.min(endTime(),previewTime+dt);if(previewTime>=endTime()){preview=false;$('play').textContent='Reproducir solo rostro';}}const time=$('sync').checked?getTime():previewTime;if(stream)applyFace(mapping,live);else {applyFace(mapping,sampleFace(take,time));if(take){$('seek').value=Math.min(time,endTime());$('time').textContent=`${time.toFixed(2)} / ${endTime().toFixed(2)} s`;}}}

 };

}
