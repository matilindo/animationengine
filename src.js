import {setupFaceUI} from './face-ui.js';
import {validateFaceTake,faceAnimation,separateFacialAnimation} from './face-motion.js';
import {createPoseGizmo,draggedPoseAngles} from './pose-gizmo.js';
let poseGizmo=null;
import {validateRGBLibrary} from './rgb-library.js';
import {directImportIssues} from './import-compatibility.js';
let lastDynamics=null;
import {playableAnimations} from './animation-tools.js';
import {humanoidIKChains,suggestHumanoidMapping,skeletonCompatibility} from './skeleton-profiles.js';
import {setupPairedContacts} from './paired-contacts-ui.js';
import {makeProportionDemo} from './retarget-demo.js';
import {estimateRetargetScale} from './retarget-scale.js';
import {setupRigging} from './rigging-ui.js';
import {retargetDiagnostics} from './retarget.js';
import {createAnimationPreview} from './animation-preview.js';
import {suggestFootContacts} from './foot-detect.js';
import {validateRetargetPresets,compatiblePreset,renameRetargetPreset,removeRetargetPreset,encodeRetargetPresets,importRetargetPresets} from './retarget-presets.js';
import {retargetClip,retargetBoneInventory} from './retarget.js';
import {montageClip,validateMontage,montageSteps,withMontageSteps,moveMontageBoundary} from './montage.js';
import {sequenceClips} from './sequence.js';
import {retimeKeys} from './key-time.js';
import {filterBoneNames,boneHierarchy} from './bone-filter.js';
import {createViewportPicker} from './viewport-pick.js';
import {setupWorkflow,openWorkflowPanel} from './workflow.js';
import {bindTimeDrag} from './time-drag.js';
import {moveIKTarget,moveIKKeyTime,addFootContact,createFootContactBatch} from './ik-edit.js';
import {createIKGizmo} from './ik-gizmo.js';
import {bakeIK,validateIK,IK_CHAINS,ikTargetAt,ikPoleAt,ikWeightAt} from './ik.js';
import {correctArmClearance} from './arm-clearance.js';
import {applyPoseKeys,validatePoseKeys} from './pose-keys.js';
import {applyPose,validatePose} from './pose.js';
import {adjustLayerTiming} from './timeline-edit.js';
import * as THREE from 'three';

import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

import { makeProject, validateProject, localProject } from './project.js';

import { editClip, normalizeEdit, trimAtCursor, splitEditedClip } from './clip-edit.js';

import { library } from './library.js';

import { sceneBindings, uniqueClipName, portableClip, readExtraClips, composeStack, defaultComposition, validateComposition } from './animation-tools.js';

import './style.css';

const $=id=>document.getElementById(id), viewport=$('viewport');

setupWorkflow();

const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));viewport.append(renderer.domElement);

const scene=new THREE.Scene();scene.background=new THREE.Color('#20252d');

const camera=new THREE.PerspectiveCamera(42,1,.01,1000);camera.position.set(3,2,4);

const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;

const ikMarkerGeometry=new THREE.SphereGeometry(.018,12,8),ikMarkers={};
for(const id of Object.keys(IK_CHAINS)){const marker=new THREE.Mesh(ikMarkerGeometry,new THREE.MeshBasicMaterial({color:id.startsWith('arm')?0xffce79:0x6cc9ff,depthTest:false,transparent:true,opacity:.8}));marker.visible=false;marker.renderOrder=10;scene.add(marker);ikMarkers[id]=marker}
scene.add(new THREE.HemisphereLight(0xdceaff,0x68614d,2.5));const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(3,5,4);scene.add(light);

const grid=new THREE.GridHelper(10,50,0x566151,0x343e48);scene.add(grid);

let resetPairedContacts=()=>{};
let contactSuggestions=[],adaptPreview=null,previewToken=0;
let model,mixer,action,helper,clips=[],duration=0,t=0,playing=false,request=0,sourceBuffer=null,sourceName="",edits={},undoStack=[],redoStack=[],extraClips=[],bindings=null,composition=defaultComposition();

const facial=setupFaceUI({getModel:()=>model,getTime:()=>t,async loadRealistic(){
 const response=await fetch('./face-model/facecap-local.glb');
 if(!response.ok)throw Error('El rostro Face Cap no está instalado en esta copia local.');
 const buffer=await response.arrayBuffer();
 if(buffer.byteLength<20||new DataView(buffer).getUint32(0,true)!==0x46546c67)throw Error('El rostro Face Cap no está instalado en esta copia local.');
 if(!await load(buffer,'Face Cap · rostro humano'))throw Error('No se pudo cargar el rostro Face Cap.');
 grid.visible=false;$('grid').checked=false;
 const box=new THREE.Box3().setFromObject(model),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
 controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(0,0,Math.max(size.y,size.x/camera.aspect)/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov)/2))*1.3));controls.update();openWorkflowPanel('face');
 },async loadDemo(){const {makeFaceDemo}=await import('./face-demo.js');const {root,clip}=makeFaceDemo();try{const buffer=await new GLTFExporter().parseAsync(root,{binary:true,animations:[clip]});if(await load(buffer,'Rostro humano · prueba facial')){controls.target.set(0,1.5,0);camera.position.set(0,1.5,2.5);controls.update();openWorkflowPanel('face');}}finally{release(root)}}});

const ikGizmo=createIKGizmo({camera,canvas:renderer.domElement,scene,orbit:controls,
  onStart(){playing=false;playUI();status('Moviendo objetivo · soltar para aplicar · Esc cancela.')},
  onPreview(target){const prefix=composition.ik?.[$('ik-limb').value]?.keys?.length?'ik-key-target-':'ik-target-';['x','y','z'].forEach((axis,i)=>$(prefix+axis).value=target[i].toFixed(6))},
  onCommit(target){const id=$('ik-limb').value,time=t,ik={...composition.ik,[id]:moveIKTarget(composition.ik[id],Number($('ik-key-list').value),target)};validateIK(ik,bindings);changeEdit(edits,{...composition,ik});t=Math.min(time,duration);evaluate();timeline();status('Objetivo movido · deshacer disponible. '+$('ik-info').textContent)},
  onCancel(){ikUI();status('Movimiento cancelado.')},
  onError(error){ikUI();status(error.message,true)}
});

const viewportPicker=createViewportPicker({scene,camera,canvas:renderer.domElement,mode:()=>poseGizmo?.dragging?'navigate':$('pick-mode').value,
 candidates(){if($('pick-mode').value==='bones')return visibleBoneNames().map(id=>({id,position:bindings.nodes.get(id).getWorldPosition(new THREE.Vector3()),selected:id===$('pose-bone').value}));return Object.entries(ikMarkers).filter(([,node])=>node.visible).map(([id,node])=>({id,position:node.getWorldPosition(new THREE.Vector3())}))},
 onSelect(hit){playing=false;playUI();if($('pick-mode').value==='bones'){$('pose-bone').value=hit.id;poseUI();openWorkflowPanel('pose');$('pick-label').textContent='Hueso: '+hit.id}else{$('ik-limb').value=hit.id;ikUI();openWorkflowPanel('ik');$('pick-label').textContent='Objetivo: '+$('ik-limb').selectedOptions[0].text}status($('pick-label').textContent+' · seleccionado en el visor.')}
});
$('pick-mode').onchange=()=>{playing=false;playUI();$('ik-drag').checked=false;if($('pick-mode').value==='targets')$('ik-markers').checked=true;ikUI();$('pick-label').textContent=$('pick-mode').value==='bones'?'Clic en un punto para elegir hueso':$('pick-mode').value==='targets'?'Clic en un objetivo IK activo':'Arrastrá para orbitar';};
$('view-fit').onclick=()=>fit();
function status(text,error=false){$('status').textContent=text;$('status').classList.toggle('error',error)}

function playUI(){ $('play').textContent=playing?'Ⅱ Pausar':'▶ Reproducir';$('play').setAttribute('aria-label',playing?'Pausar':'Reproducir');syncIKGizmo() }

function evaluate(){if(action){action.paused=false;action.enabled=true;mixer.setTime(t)}for(const [id,marker] of Object.entries(ikMarkers)){const c=composition.ik?.[id];if(c&&!ikGizmo.dragging)marker.position.fromArray(ikTargetAt(c,t))}syncIKGizmo()}

function timeline(){ $('montage-timeline').style.setProperty('--playhead',`${duration?t/duration*100:0}%`);$('layer-timeline').style.setProperty('--playhead',`${duration?t/duration*100:0}%`);$('seek').value=t;$('time').textContent=`${t.toFixed(2)} / ${duration.toFixed(2)} s` }

function fit(){if(!model)return;const box=new THREE.Box3().setFromObject(model);if(box.isEmpty())return;const size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());const vfov=THREE.MathUtils.degToRad(camera.fov);const hfov=2*Math.atan(Math.tan(vfov/2)*camera.aspect);const distance=Math.max(size.length(),.5)/(2*Math.tan(Math.min(vfov,hfov)/2))*1.15;controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(.7,.35,1).normalize().multiplyScalar(distance));camera.near=Math.max(distance/1000,.001);camera.far=Math.max(distance*100,100);camera.updateProjectionMatrix();controls.update()}

function release(object){object.traverse(o=>{o.geometry?.dispose();for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose()}})}

function choose(){resetPairedContacts();contactSuggestions=[];if($('foot-suggestions'))$('foot-suggestions').replaceChildren();mixer?.stopAllAction();if(action)mixer.uncacheAction(action.getClip());duration=0;t=0;action=null;const index=Number($('clips').value);const original=clips[index];const clip=original?evaluatedClip(index):null;if(clip){duration=clip.duration;action=mixer.clipAction(clip);action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.play();mixer.setTime(0)}playing=!!clip;for(const id of ['play','start','seek'])$(id).disabled=!clip;$('seek').max=duration||1;$('clipname').textContent=clip?.name||'SIN CLIP';timeline();playUI();editUI();compositionUI();poseUI();ikUI()}

async function parseGLB(buffer){

  const view=new DataView(buffer);

  if(view.byteLength<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==buffer.byteLength)throw Error('Elegí un archivo GLB válido.');

  const length=view.getUint32(12,true);const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));

  if([...(json.buffers||[]),...(json.images||[])].some(r=>r.uri&&!r.uri.startsWith('data:')))throw Error('Este GLB usa recursos externos. Exportalo con texturas y datos incluidos.');

  const manager=new THREE.LoadingManager();manager.setURLModifier(url=>{if(!url.startsWith('blob:')&&!url.startsWith('data:'))throw Error('Recurso externo no permitido');return url});

  return separateFacialAnimation(await new GLTFLoader(manager).parseAsync(buffer,''));

}

function evaluatedClip(index,list=clips,changes=edits,config=composition,map=bindings){

  const base=montageClip(index,list,changes,config.montage,map);

  const composed=config.enabled?composeStack(base,list.map((clip,i)=>editClip(clip,changes[i])),config,map):base;
  return bakeIK(applyPoseKeys(applyPose(composed,config.pose,map),config.poseKeys,map),config.ik,map);

}

function refreshClips(index=0){

  $('clips').replaceChildren(...(clips.length?clips.map((c,i)=>new Option(c.name||`Animación ${i+1}`,i)):[new Option('Sin animaciones','')]));

  $('clips').disabled=!clips.length;$('clips').value=String(index);
  const nextClip=$('sequence-next').value;$('sequence-next').replaceChildren(...clips.map((c,i)=>new Option(c.name||`Animación ${i+1}`,i)));if(nextClip!==''&&clips[Number(nextClip)])$('sequence-next').value=nextClip;else $('sequence-next').value=clips.length?'0':'';

  $('compose-layer').replaceChildren(...clips.map((c,i)=>new Option(c.name||`Animación ${i+1}`,i)));

}

async function load(buffer,name,savedState=null){

  const ticket=++request;let candidate;status('Leyendo '+name+'…');

  try{

    const gltf=await parseGLB(buffer);candidate=gltf.scene;

    if(ticket!==request){release(candidate);return false}

    validateFaceTake(savedState?.faceTake);
    const nextBindings=sceneBindings(candidate),nextExtra=readExtraClips(savedState?.extraClips,nextBindings);

    const nextClips=[...gltf.animations,...nextExtra],nextEdits=structuredClone(savedState?.edits||{}),nextComposition=structuredClone(savedState?.composition||defaultComposition());

    validateRetargetPresets(nextComposition.retargetPresets);validateMontage(nextComposition.montage,nextClips.length);validateComposition(nextComposition,nextClips.length);validatePose(nextComposition.pose,nextBindings);validatePoseKeys(nextComposition.poseKeys,nextBindings);validateIK(nextComposition.ik,nextBindings);

    for(const [i,e] of Object.entries(nextEdits)){if(!nextClips[Number(i)])throw Error('Edición refiere a un clip ausente.');editClip(nextClips[Number(i)],e)}

    const index=Math.min(savedState?.clip||0,Math.max(nextClips.length-1,0));

    if(nextClips.length)evaluatedClip(index,nextClips,nextEdits,nextComposition,nextBindings);

    if(model){mixer?.stopAllAction();mixer?.uncacheRoot(model);scene.remove(model);release(model)}

    if(helper){scene.remove(helper);helper.dispose()}

    action=null;sourceBuffer=buffer;sourceName=name;model=candidate;candidate=null;scene.add(model);

    clearRetarget();clips=nextClips;extraClips=nextExtra;edits=nextEdits;composition=nextComposition;bindings=nextBindings;undoStack=[];redoStack=[];

    mixer=new THREE.AnimationMixer(model);helper=new THREE.SkeletonHelper(model);helper.visible=$('bones').checked;scene.add(helper);

    let meshes=0,bones=0;model.traverse(o=>{if(o.isMesh){meshes++;for(const m of Array.isArray(o.material)?o.material:[o.material])m.wireframe=$('wire').checked}if(o.isBone)bones++});

    const compatibility=skeletonCompatibility(bindings);$('skeleton-report').textContent=compatibility.recognized+' funciones reconocidas · '+compatibility.chains.length+'/4 extremidades IK. Regiones: cabeza '+compatibility.regions.head+', superior '+compatibility.regions.upper+', inferior '+compatibility.regions.lower+', sin clasificar '+compatibility.regions.other+'.'+(compatibility.ambiguous.length?' Funciones ambiguas: '+compatibility.ambiguous.join(', ')+'.':'')+(compatibility.unclassified.length?' Revisar: '+compatibility.unclassified.slice(0,12).join(', ')+(compatibility.unclassified.length>12?'…':''):'')+' La clasificación de auxiliares se hereda del ancestro reconocido más cercano.';
    $('name').textContent=name;$('stats').textContent=`${meshes} mallas · ${bones} huesos · ${clips.length} animaciones`;

    facial.setModel(savedState?savedState.faceTake:gltf.faceTake);refreshClips(index);choose();fit();if(savedState)restoreState(savedState);

    for(const id of ['save-project','save-local','export','library-save'])$(id).disabled=false;

    status('Modelo cargado · Arrastrá para orbitar; rueda para acercar.');return true;

  }catch(error){if(candidate)release(candidate);if(ticket===request)status(error.message,true);return false}

}

$('file').onchange=async e=>{const file=e.target.files[0],ticket=++request;try{if(!file)return;if(file.size>100*1024*1024)throw Error('Modelo mayor de 100 MB.');const buffer=await file.arrayBuffer();if(ticket!==request)return;if(file.name.toLowerCase().endsWith('.fbx')){status('Convirtiendo personaje FBX localmente…');const {convertFBXCharacter}=await import('./fbx-character.js'),converted=await convertFBXCharacter(buffer);if(ticket!==request)return;if(await load(converted.buffer,file.name))status('Personaje FBX cargado · '+converted.bones+' huesos · '+converted.animations+' animaciones. Texturas incluidas compatibles; '+converted.omittedTextures+' imágenes omitidas. Proyecto y exportación en GLB.')}else await load(buffer,file.name)}catch(error){if(ticket===request)status(error.message,true)}finally{e.target.value=''}};

$('demo').onclick=async()=>{try{const response=await fetch('./modelo-propio.glb');if(!response.ok)throw Error('No se pudo cargar el modelo de prueba');await load(await response.arrayBuffer(),'Humanoide propio · prueba')}catch(e){status(e.message,true)}};

$('clips').onchange=()=>{try{choose()}catch(e){status(e.message,true)}};$('fit').onclick=fit;$('play').onclick=()=>{if(!action)return;if(t>=duration)t=0;playing=!playing;playUI()};$('start').onclick=()=>{t=0;evaluate();timeline()};$('seek').oninput=e=>{t=Number(e.target.value);evaluate();timeline()};$('bones').onchange=e=>{if(helper)helper.visible=e.target.checked};$('grid').onchange=e=>grid.visible=e.target.checked;$('wire').onchange=e=>model?.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])m.wireframe=e.target.checked});

window.addEventListener('keydown',e=>{if(e.code==='Space'&&!['INPUT','SELECT','BUTTON','TEXTAREA'].includes(document.activeElement.tagName)){e.preventDefault();$('play').click()}});

new ResizeObserver(()=>{const w=viewport.clientWidth,h=viewport.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()}).observe(viewport);

let previous=performance.now();renderer.setAnimationLoop(now=>{const dt=Math.min((now-previous)/1000,.1);previous=now;if(playing&&duration>0){t+=dt*Number($('speed').value);if(t>=duration){if($('loop').checked)t%=duration;else{t=duration;playing=false;playUI()}}evaluate();timeline()}syncPoseGizmo();facial.update(now);controls.update();viewportPicker.update();renderer.render(scene,camera);if(adaptPreview)$('retarget-preview-time').textContent=adaptPreview.viewer.update(dt).toFixed(2)+' / '+adaptPreview.clip.duration.toFixed(2)+' s';});

function projectState(){return {faceTake:facial.snapshot(),extraClips:extraClips.map(c=>THREE.AnimationClip.toJSON(c)),composition:structuredClone(composition),edits:structuredClone(edits),title:$('project-title').value,clip:Number($('clips').value)||0,time:t,speed:Number($('speed').value),loop:$('loop').checked,bones:$('bones').checked,wire:$('wire').checked,grid:$('grid').checked,camera:camera.position.toArray(),target:controls.target.toArray()}}

function restoreState(s){$('project-title').value=s.title||'Mi proyecto';$('clips').value=String(Math.min(s.clip,Math.max(clips.length-1,0)));choose();playing=false;t=Math.min(s.time,duration);$('speed').value=String(s.speed);for(const key of ['loop','bones','wire','grid'])$(key).checked=s[key];helper.visible=s.bones;grid.visible=s.grid;$('wire').onchange({target:$('wire')});camera.position.fromArray(s.camera);controls.target.fromArray(s.target);controls.update();evaluate();timeline();playUI()}

function download(data,name,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}

function currentProject(){if(!sourceBuffer)throw Error('Primero cargá un modelo.');return makeProject(sourceBuffer,sourceName,projectState())}

$('save-project').onclick=()=>{try{download(JSON.stringify(currentProject()),'proyecto.aflocal','application/json');status('Proyecto descargado con el modelo incluido.')}catch(e){status(e.message,true)}};

let openingProject=false;
async function openProject(project){if(openingProject)throw Error('Ya se está abriendo un proyecto. Esperá a que termine.');openingProject=true;try{status('Recuperando modelo del proyecto…');await new Promise(resolve=>requestAnimationFrame(resolve));const buffer=validateProject(project);const ok=await load(buffer,project.name,project.state);if(ok)status('Proyecto recuperado · reproducción en pausa.');return ok}finally{openingProject=false}}

$('project-file').onchange=async e=>{try{const file=e.target.files[0];if(file){if(file.size>350_000_000)throw Error('Proyecto demasiado grande (máximo 350 MB).');await openProject(JSON.parse(await file.text()))}}catch(error){status(error.message,true)}finally{e.target.value=''}};

$('save-local').onclick=async()=>{try{const project=currentProject();await localProject('save',project);status('Proyecto guardado en este navegador. Conservá también una copia descargada.')}catch(e){status('No se pudo guardar: '+e.message,true)}};

$('restore-local').onclick=async()=>{try{const project=await localProject('read');if(!project)throw Error('Todavía no hay un proyecto guardado aquí.');await openProject(project)}catch(e){status(e.message,true)}};

$('export').onclick=async()=>{if(!sourceBuffer)return;const buffer=sourceBuffer.slice(0),index=Number($('clips').value)||0,mode=$('export-mode').value,exportEdits=structuredClone(edits),exportComposition=structuredClone(composition),exportExtras=extraClips.map(c=>c.clone()),exportFace=facial.snapshot();const button=$('export');button.disabled=true;let root;try{status('Preparando GLB…');const gltf=await parseGLB(buffer);root=gltf.scene;const list=[...gltf.animations,...exportExtras];const animations=mode==='all'?list.map((c,i)=>montageClip(i,list,exportEdits,exportComposition.montage,sceneBindings(root))):mode==='rest'?[]:list[index]?[evaluatedClip(index,list,exportEdits,exportComposition,sceneBindings(root))]:[];const facialClip=mode==='rest'?null:faceAnimation(root,exportFace);if(facialClip){if(mode==='all'||!animations.length)animations.push(facialClip);else{const body=animations[0];animations[0]=new THREE.AnimationClip(body.name,Math.max(body.duration,facialClip.duration),[...body.tracks,...facialClip.tracks]);}}const result=await new GLTFExporter().parseAsync(root,{binary:true,animations,onlyVisible:false});download(result,'animationengine.glb','model/gltf-binary');status('GLB exportado · '+animations.length+' animaciones.')}catch(e){status('No se pudo exportar: '+e.message,true)}finally{if(root)release(root);button.disabled=false}};

function editUI(){retargetPresetUI();clipNameUI();montageUI();sequenceUI();const clip=clips[Number($('clips').value)];const e=edits[$('clips').value]||{start:0,end:clip?.duration||0,speed:1,reverse:false};$('trim-start').value=e.start;$('trim-end').value=e.end;$('edit-speed').value=e.speed;$('edit-reverse').checked=e.reverse;$('edit-in-place').replaceChildren(new Option('Conservar recorrido',''),...(clip?.tracks||[]).filter(track=>track.name.endsWith('.position')&&track.ValueTypeName==='vector'&&track.getValueSize()===3).map(track=>new Option(track.name,track.name)));$('edit-in-place').value=e.inPlace||'';$('edit-travel-mode').value=e.travelMode||'inPlace';for(const id of ['apply-edit','reset-edit','trim-before','trim-after','split-clip','sequence-create'])$(id).disabled=!clip||clip.duration<=0;$('undo-edit').disabled=!undoStack.length;$('redo-edit').disabled=!redoStack.length}

function historyState(){return structuredClone({edits,composition})}

function changeEdit(next,nextComposition=composition){evaluatedClip(Number($('clips').value),clips,next,nextComposition);undoStack.push(historyState());if(undoStack.length>50)undoStack.shift();redoStack=[];edits=next;composition=nextComposition;choose();playing=false;playUI();status('Edición aplicada · se incluirá al exportar.')}

function restoreHistory(from,to){if(!from.length)return;const next=from.at(-1);try{evaluatedClip(Number($('clips').value),clips,next.edits,next.composition);to.push(historyState());from.pop();edits=next.edits;composition=next.composition;choose();playing=false;playUI();status('Historial recuperado.')}catch(e){status(e.message,true)}}

$('apply-edit').onclick=()=>{try{const index=Number($('clips').value),clip=clips[index];const e=normalizeEdit({start:Number($('trim-start').value),end:Number($('trim-end').value),speed:Number($('edit-speed').value),reverse:$('edit-reverse').checked,inPlace:$('edit-in-place').value,travelMode:$('edit-travel-mode').value},clip.duration);editClip(clip,e);changeEdit({...edits,[index]:e})}catch(e){status(e.message,true)}};

$('reset-edit').onclick=()=>{const next={...edits};delete next[$('clips').value];changeEdit(next)};

$('undo-edit').onclick=()=>restoreHistory(undoStack,redoStack);

$('redo-edit').onclick=()=>restoreHistory(redoStack,undoStack);

async function refreshLibrary(selected=''){const records=await library('list');records.sort((a,b)=>b.updated-a.updated);$('library-list').replaceChildren(...(records.length?records.map(r=>new Option(r.title,r.id)):[new Option('Sin proyectos','')]));if(selected)$('library-list').value=selected;for(const id of ['library-open','library-update'])$(id).disabled=!records.length}

async function saveLibrary(update){try{const title=$('project-title').value.trim();if(!title)throw Error('Escribí un nombre para el proyecto.');const id=update?$('library-list').value:crypto.randomUUID();if(!id)throw Error('Seleccioná un proyecto.');await library('save',{id,title,project:currentProject()});await refreshLibrary(id);status('Proyecto guardado en la biblioteca: '+title)}catch(e){status(e.message,true)}}

$('library-save').onclick=()=>saveLibrary(false);$('library-update').onclick=()=>saveLibrary(true);$('library-open').onclick=async()=>{const button=$('library-open');if(button.disabled||openingProject)return;button.disabled=true;try{status('Leyendo proyecto guardado…');const project=await library('read',{id:$('library-list').value});if(!project)throw Error('Proyecto no encontrado.');await openProject(project)}catch(e){status(e.message,true)}finally{button.disabled=!$('library-list').value}};

function compositionUI(){

  const layers=[composition,...(composition.layers||[])],index=Math.min(Number($('compose-slot').value)||0,layers.length-1),c=layers[index];

  $('compose-slot').replaceChildren(...layers.map((l,i)=>new Option(`${i+1} · ${clips[l.layer]?.name||'Capa'} · ${({upper:'Superior',head:'Cabeza',lower:'Inferior',all:'Completo'})[l.region]}`,i)));$('compose-slot').value=index;

  $('compose-enabled').checked=composition.enabled;$('compose-layer').value=String(c.layer);$('compose-region').value=c.region;$('compose-weight').value=c.weight*100;$('compose-mode').value=c.mode;$('compose-apply').disabled=!clips.length;

  for(const [id,key,value] of [['compose-start','start',0],['compose-length','length',duration||1],['compose-in','fadeIn',0],['compose-out','fadeOut',0]])$(id).value=c[key]??value;

  $('compose-add').disabled=!clips.length||layers.length>=8;$('compose-remove').disabled=layers.length===1;$('compose-up').disabled=index===layers.length-1;$('compose-down').disabled=index===0;renderLayerTimeline(layers,index);

}

$('compose-slot').onchange=compositionUI;

$('compose-add').onclick=()=>{try{const next=structuredClone(composition);next.layers??=[];next.layers.push({...defaultComposition(),length:duration||1});changeEdit(edits,next);$('compose-slot').value=next.layers.length;compositionUI()}catch(e){status(e.message,true)}};

function replaceLayers(layers,selected){const enabled=composition.enabled;const first={...layers[0]};delete first.layers;const next={...first,enabled,pose:composition.pose,poseKeys:composition.poseKeys,ik:composition.ik,layers:layers.slice(1).map(layer=>{const copy={...layer};delete copy.layers;return copy})};changeEdit(edits,next);$('compose-slot').value=Math.min(selected,layers.length-1);compositionUI()}
$('compose-remove').onclick=()=>{try{const layers=[composition,...(composition.layers||[])],index=Number($('compose-slot').value);if(layers.length===1)return;layers.splice(index,1);replaceLayers(layers,index)}catch(e){status(e.message,true)}};
function moveLayer(offset){try{const layers=[composition,...(composition.layers||[])],index=Number($('compose-slot').value),next=index+offset;if(next<0||next>=layers.length)return;[layers[index],layers[next]]=[layers[next],layers[index]];replaceLayers(layers,next)}catch(e){status(e.message,true)}}
$('compose-up').onclick=()=>moveLayer(1);$('compose-down').onclick=()=>moveLayer(-1);
const regionNames={upper:'Parte superior',head:'Cabeza y cuello',lower:'Parte inferior',all:'Cuerpo completo'};
function commitTiming(index,next){
  const time=t,layers=[composition,...(composition.layers||[])];layers[index]=next;replaceLayers(layers,index);t=Math.min(time,duration);evaluate();timeline();$('layer-timeline').querySelectorAll('.layer-row')[index]?.focus();
}
function renderLayerTimeline(layers,selected){
  const container=$('layer-timeline');container.replaceChildren();container.classList.toggle('inactive',!composition.enabled);if(!duration)return;
  const ruler=document.createElement('div');ruler.className='layer-ruler';ruler.textContent=`0 s — Capas ${composition.enabled?'activas':'desactivadas'} — ${duration.toFixed(2)} s`;container.append(ruler);
  layers.forEach((c,i)=>{
    const row=document.createElement('button');row.className='layer-row';row.setAttribute('aria-pressed',String(i===selected));
    const label=document.createElement('span');label.textContent=`${i+1} · ${regionNames[c.region]}`;
    const lane=document.createElement('span');lane.className='layer-lane';const bar=document.createElement('span');bar.className='layer-bar';
    const envelope=document.createElement('span');envelope.className='layer-envelope';bar.append(envelope);
    for(const mode of ['start','end']){const handle=document.createElement('span');handle.className=`layer-handle ${mode}`;handle.dataset.mode=mode;handle.title=mode==='start'?'Ajustar inicio':'Ajustar final';bar.append(handle)}
    function paint(value){const start=value.start??0,length=value.length??duration,visible=Math.max(0,Math.min(duration,start+length)-start);bar.style.left=`${Math.min(start/duration,1)*100}%`;bar.style.width=`${visible/duration*100}%`;bar.style.opacity=String(.25+value.weight*.75);
      const points=Array.from({length:31},(_,n)=>{const local=visible*n/30,alpha=Math.min(1,value.fadeIn?local/value.fadeIn:1,value.fadeOut?Math.max(0,(length-local)/value.fadeOut):1);return `${n/30*100}% ${100-alpha*100}%`});envelope.style.clipPath=`polygon(0 100%,${points.join(',')},100% 100%)`;
      row.title=`${clips[c.layer]?.name||'Capa'} · ${regionNames[c.region]} · ${start.toFixed(2)}–${(start+length).toFixed(2)} s`;row.setAttribute('aria-label',`Editar capa ${i+1}: ${row.title}. Flechas: mover; Mayúsculas: final; Alt: inicio.`);
    }
    paint(c);lane.append(bar);row.append(label,lane);container.append(row);
    let drag=null,suppressClick=false;
    const cancel=()=>{if(!drag)return;drag=null;paint(c);status('Movimiento cancelado.');};
    bar.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();row.focus();bar.setPointerCapture(e.pointerId);drag={x:e.clientX,width:lane.getBoundingClientRect().width,mode:e.target.dataset.mode||'move',next:c};suppressClick=false;playing=false;playUI()};
    bar.onpointermove=e=>{if(!drag)return;const delta=(e.clientX-drag.x)/drag.width*duration;if(Math.abs(e.clientX-drag.x)>2)suppressClick=true;drag.next=adjustLayerTiming(c,delta,drag.mode,duration);paint(drag.next);status(`Capa ${i+1}: ${drag.next.start.toFixed(2)}–${(drag.next.start+drag.next.length).toFixed(2)} s · soltar para aplicar · Esc para cancelar`)};
    bar.onpointerup=e=>{if(!drag)return;const distance=e.clientX-drag.x;const next=adjustLayerTiming(c,distance/drag.width*duration,drag.mode,duration);suppressClick=Math.abs(distance)>2;drag=null;if(bar.hasPointerCapture(e.pointerId))bar.releasePointerCapture(e.pointerId);if(!suppressClick)return;try{commitTiming(i,next)}catch(error){paint(c);status(error.message,true)}};
    bar.onpointercancel=cancel;bar.onlostpointercapture=cancel;
    row.onclick=()=>{if(suppressClick){suppressClick=false;return}$('compose-slot').value=i;compositionUI();$('layer-timeline').querySelectorAll('.layer-row')[i]?.focus()};
    row.onkeydown=e=>{if(e.key==='Escape'){cancel();return}if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const delta=(e.key==='ArrowLeft'?-1:1)/30;try{commitTiming(i,adjustLayerTiming(c,delta,e.altKey?'start':e.shiftKey?'end':'move',duration))}catch(error){status(error.message,true)}};
  });
}
function visibleBoneNames(){return filterBoneNames(bindings?[...bindings.nodes].filter(([,node])=>node?.isBone).map(([name])=>name).sort():[],$('bone-search').value,$('bone-hide-aux').checked)}
function poseUI(){
  const selected=$('pose-bone').value,visible=visibleBoneNames(),rows=boneHierarchy(bindings?.nodes||new Map()),names=$('bone-hierarchy').checked?rows.filter(row=>visible.includes(row.name)).map(row=>row.name):visible;$('bone-results').textContent=names.length?`${names.length} huesos visibles en lista y visor`:'No hay coincidencias. Borrá la búsqueda o mostrá auxiliares.';
  $('pose-bone').replaceChildren(...names.map(name=>new Option(($('bone-hierarchy').checked?'  '.repeat(Math.min(rows.find(row=>row.name===name)?.depth||0,12)):'')+name,name)));if(names.includes(selected))$('pose-bone').value=selected;
  const current=rows.find(row=>row.name===$('pose-bone').value),children=rows.filter(row=>row.parent===current?.name);$('bone-parent').disabled=!current?.parent;$('bone-path').textContent=current?(current.parent?'Depende de '+current.parent:'Hueso raíz'):'Sin hueso seleccionado';$('bone-children').replaceChildren(new Option('Elegí un descendiente directo',''),...children.map(row=>new Option(row.name,row.name)));$('bone-children').disabled=!children.length;
  const angles=composition.pose?.[$('pose-bone').value]||[0,0,0];['x','y','z'].forEach((axis,i)=>$('pose-'+axis).value=angles[i]);
  for(const id of ['pose-apply','pose-reset'])$(id).disabled=!names.length||!clips.length;
  $('pose-clear').disabled=!Object.keys(composition.pose||{}).length;
  poseKeysUI();$('pose-count').textContent=`${Object.keys(composition.pose||{}).length} huesos ajustados`;
}
$('pose-bone').onchange=poseUI;$('bone-search').oninput=poseUI;$('bone-hide-aux').onchange=poseUI;$('bone-search-clear').onclick=()=>{$('bone-search').value='';poseUI()};
function changePose(pose){const next={...composition,pose};validatePose(pose,bindings);const time=t;changeEdit(edits,next);t=Math.min(time,duration);evaluate();timeline()}
$('pose-apply').onclick=()=>{try{const name=$('pose-bone').value,angles=['x','y','z'].map(axis=>Number($('pose-'+axis).value));const pose={...composition.pose,[name]:angles};if(angles.every(v=>v===0))delete pose[name];changePose(pose)}catch(e){status(e.message,true)}};
$('pose-reset').onclick=()=>{try{const pose={...composition.pose};delete pose[$('pose-bone').value];changePose(pose)}catch(e){status(e.message,true)}};
$('pose-clear').onclick=()=>{try{changePose({})}catch(e){status(e.message,true)}};
function poseKeysUI(){
  const keys=composition.poseKeys?.[$('pose-bone').value]||[];
  $('pose-key-list').replaceChildren(...keys.map((k,i)=>new Option(`${k.time.toFixed(3)} s · ${k.angles.join(' / ')}° · ${({linear:'Uniforme',smooth:'Suave',step:'Salto'})[k.mode||'linear']}`,i)));
  $('pose-key-move').disabled=!keys.length;$('pose-key-delete').disabled=!keys.length;$('pose-key-save').disabled=!clips.length||!$('pose-bone').value;$('pose-key-goto').disabled=!keys.length;
  const marks=$('pose-key-marks');marks.replaceChildren();keys.forEach((k,i)=>{if(k.time>duration)return;const button=document.createElement('button');button.className='pose-key-mark';button.textContent='◆';button.style.left=`${duration?k.time/duration*100:0}%`;button.title=`${$('pose-bone').value} · ${k.time.toFixed(3)} s`;button.setAttribute('aria-label',`Clave de pose ${i+1} en ${k.time.toFixed(3)} segundos`);button.onclick=()=>{$('pose-key-list').value=i;selectPoseKey()};marks.append(button)});
}
function selectPoseKey(){openWorkflowPanel('pose');const key=composition.poseKeys?.[$('pose-bone').value]?.[Number($('pose-key-list').value)];if(!key)return;$('pose-key-time').value=key.time;$('pose-key-mode').value=key.mode||'linear';['x','y','z'].forEach((axis,i)=>$('pose-key-'+axis).value=key.angles[i]);t=Math.min(key.time,duration);playing=false;evaluate();timeline();playUI()}
$('pose-key-list').onchange=selectPoseKey;$('pose-key-goto').onclick=selectPoseKey;
$('pose-key-cursor').onclick=()=>{$('pose-key-time').value=Number(t.toFixed(6))};
function changePoseKeys(records){validatePoseKeys(records,bindings);const time=t;changeEdit(edits,{...composition,poseKeys:records});t=Math.min(time,duration);evaluate();timeline()}
$('pose-key-save').onclick=()=>{try{const time=Number($('pose-key-time').value);if(time>duration)throw Error('La clave debe estar dentro del clip activo.');const name=$('pose-bone').value,records=structuredClone(composition.poseKeys||{}),keys=records[name]||[];const key={time,mode:$('pose-key-mode').value,angles:['x','y','z'].map(axis=>Number($('pose-key-'+axis).value))};const index=keys.findIndex(k=>Math.abs(k.time-time)<1e-6);if(index>=0)keys[index]=key;else keys.push(key);keys.sort((a,b)=>a.time-b.time);records[name]=keys;changePoseKeys(records);$('pose-key-list').value=keys.indexOf(key);selectPoseKey()}catch(e){status(e.message,true)}};
$('pose-key-move').onclick=()=>{try{const records=structuredClone(composition.poseKeys||{}),name=$('pose-bone').value,keys=records[name],index=Number($('pose-key-list').value),time=Number($('pose-key-time').value);if(!keys?.[index])return;if(time>duration)throw Error('La clave debe estar dentro del clip activo.');if(keys.some((k,i)=>i!==index&&Math.abs(k.time-time)<1e-6))throw Error('Ya existe una clave en ese tiempo.');const key=keys[index];key.time=time;keys.sort((a,b)=>a.time-b.time);changePoseKeys(records);$('pose-key-list').value=keys.indexOf(key);selectPoseKey()}catch(e){status(e.message,true)}};
$('pose-key-delete').onclick=()=>{try{const records=structuredClone(composition.poseKeys||{}),name=$('pose-bone').value;if(!records[name])return;records[name].splice(Number($('pose-key-list').value),1);if(!records[name].length)delete records[name];changePoseKeys(records)}catch(e){status(e.message,true)}};
function syncIKGizmo(){const id=$('ik-limb').value,c=composition.ik?.[id],key=selectedIKKey();const editable=!c?.keys?.length||(key&&Math.abs(t-key.time)<1e-5);ikGizmo.attach(c?.enabled&&editable&&!playing&&$('ik-markers').checked&&$('ik-drag').checked?ikMarkers[id]:null)}
function ikUI(){
  for(const [id,marker] of Object.entries(ikMarkers)){const c=composition.ik?.[id];marker.visible=!!c?.enabled&&$('ik-markers').checked;if(c)marker.position.fromArray(ikTargetAt(c,t))}
  const id=$('ik-limb').value,c=composition.ik?.[id],available=!!humanoidIKChains(bindings)[id];
  syncIKGizmo();
  $('ik-weight').value=(c?.weight??1)*100;$('ik-enabled').checked=c?.enabled||false;['x','y','z'].forEach((axis,i)=>{$('ik-target-'+axis).value=c?.target[i]??0;$('ik-pole-'+axis).value=c?.pole[i]??(i===2?1:0)});
  for(const key of ['ik-apply','ik-capture'])$(key).disabled=!available||!clips.length;
  const rotationKeys=(c?.keys||[]).filter(key=>key.rotation).length;$('foot-rotation-info').textContent=rotationKeys?rotationKeys+' claves con orientación de apoyo guardada.':'Sin orientación de apoyo guardada.';$('foot-rotation-clear').disabled=!rotationKeys||!id.startsWith('leg_');
  $('foot-contact-create').disabled=!available||!clips.length||!id.startsWith('leg_');
  ikKeysUI();
  const report=action?.getClip().ikReport;$('ik-info').textContent=report?`Distancia máxima al objetivo: ${report.maxError.toFixed(4)} · ${report.clampedSamples} objetivos fuera de alcance en las muestras.`:available?'Cadena compatible. Capturá la posición actual antes de activar.':'Este personaje no tiene esta cadena nativa.';
}
$('ik-limb').onchange=()=>{contactSuggestions=[];$('foot-suggestions').replaceChildren();ikUI()};$('ik-markers').onchange=ikUI;$('ik-drag').onchange=ikUI;
$('ik-capture').onclick=()=>{const node=bindings?.nodes.get(humanoidIKChains(bindings)[$('ik-limb').value]?.[2]);if(!node)return;model.updateWorldMatrix(true,true);const position=node.getWorldPosition(new THREE.Vector3());['x','y','z'].forEach((axis,i)=>$('ik-target-'+axis).value=position.toArray()[i].toFixed(6));status('Objetivo copiado de la posición actual. Activá IK y aplicá para fijarlo.')};
$('ik-apply').onclick=()=>{try{const id=$('ik-limb').value,ik={...composition.ik,[id]:{...composition.ik?.[id],enabled:$('ik-enabled').checked,weight:Number($('ik-weight').value)/100,target:['x','y','z'].map(axis=>Number($('ik-target-'+axis).value)),pole:['x','y','z'].map(axis=>Number($('ik-pole-'+axis).value))}},time=t;validateIK(ik,bindings);changeEdit(edits,{...composition,ik});t=Math.min(time,duration);evaluate();timeline();status('IK aplicado. '+$('ik-info').textContent)}catch(e){status(e.message,true)}};
function ikKeysUI(){
  const keys=composition.ik?.[$('ik-limb').value]?.keys||[],list=$('ik-key-list'),selected=list.value;list.replaceChildren();
  keys.forEach((k,i)=>list.add(new Option(`${k.time.toFixed(3)} s · ${k.mode==='smooth'?'Suave':'Uniforme'}`,i)));
  if(selected!==''&&Number(selected)<keys.length)list.value=selected;syncIKGizmo();
  renderIKMarks(keys);$('ik-key-move').disabled=!keys.length;
  $('ik-key-delete').disabled=!keys.length;$('ik-key-goto').disabled=!keys.length;
  $('ik-key-save').disabled=!clips.length||!composition.ik?.[$('ik-limb').value];$('ik-key-capture').disabled=$('ik-key-save').disabled;
  if(keys.length&&$('ik-key-list').onchange)$('ik-key-list').onchange();
}
function moveSelectedIKKey(time){
 const keys=composition.ik?.[$('ik-limb').value]?.keys,index=Number($('ik-key-list').value),result=moveIKKeyTime(keys,index,time,duration);
 commitIKKeys(result.keys);$('ik-key-list').value=result.index;$('ik-key-goto').onclick();status('Tiempo de clave IK actualizado · deshacer disponible.');
}
$('ik-key-move').onclick=()=>{try{moveSelectedIKKey(Number($('ik-key-time').value))}catch(e){status(e.message,true)}};
function highlightIKMarks(){for(const button of $('ik-key-marks').children)button.setAttribute('aria-pressed',String(button.dataset.index===$('ik-key-list').value))}
function renderIKMarks(keys){
 const lane=$('ik-key-marks');lane.replaceChildren();
 keys.forEach((key,index)=>{if(key.time>duration)return;const button=document.createElement('button');button.className='ik-key-mark';button.dataset.index=index;button.textContent='◆';button.style.left=`${duration?key.time/duration*100:0}%`;button.title=`IK · ${$('ik-limb').selectedOptions[0].text} · ${key.time.toFixed(3)} s`;button.setAttribute('aria-label',`Clave IK ${index+1} en ${key.time.toFixed(3)} segundos`);
 const drag=bindTimeDrag(button,{time:key.time,duration,width:()=>lane.getBoundingClientRect().width,
 onStart(){playing=false;playUI();$('ik-key-list').value=index;highlightIKMarks()},
 onPreview(time){button.style.left=`${duration?time/duration*100:0}%`;status(`Clave IK: ${time.toFixed(3)} s · soltar para aplicar · Esc cancela.`)},
 onCancel(){button.style.left=`${duration?key.time/duration*100:0}%`;status('Movimiento temporal cancelado.')},
 onCommit(time){try{$('ik-key-list').value=index;moveSelectedIKKey(time);lane.querySelector(`[data-index="${$('ik-key-list').value}"]`)?.focus()}catch(error){button.style.left=`${duration?key.time/duration*100:0}%`;status(error.message,true)}}});
 button.onclick=()=>{if(drag.consumeClick())return;$('ik-key-list').value=index;$('ik-key-goto').onclick()};
 button.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();try{$('ik-key-list').value=index;moveSelectedIKKey(key.time+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?.1:1/30));const selected=Number($('ik-key-list').value);lane.children[selected]?.focus()}catch(error){status(error.message,true)}};
 lane.append(button)});highlightIKMarks();
}
function commitIKKeys(keys){const id=$('ik-limb').value,time=t,ik={...composition.ik,[id]:{...composition.ik[id],keys}};validateIK(ik,bindings);changeEdit(edits,{...composition,ik});t=Math.min(time,duration);evaluate();timeline()}
$('ik-key-capture').onclick=()=>{const c=composition.ik?.[$('ik-limb').value],node=bindings?.nodes.get(humanoidIKChains(bindings)[$('ik-limb').value]?.[2]);if(!c||!node)return;const target=node.getWorldPosition(new THREE.Vector3()).toArray(),pole=ikPoleAt(c,t);['x','y','z'].forEach((axis,i)=>{$('ik-key-target-'+axis).value=target[i].toFixed(6);$('ik-key-pole-'+axis).value=pole[i].toFixed(6)});$('ik-key-time').value=t.toFixed(6);$('ik-key-weight').value=ikWeightAt(c,t)*100;status('Pose copiada a los campos de clave. Guardá la clave para aplicarla.')};
$('ik-key-cursor').onclick=()=>{$('ik-key-time').value=t.toFixed(6)};
$('ik-key-save').onclick=()=>{try{const id=$('ik-limb').value,c=composition.ik?.[id];if(!c)throw Error('Aplicá un objetivo IK primero.');const time=Number($('ik-key-time').value);if(!Number.isFinite(time)||time<0||time>duration)throw Error('Tiempo fuera del clip.');const keys=structuredClone(c.keys||[]),key={time,target:['x','y','z'].map(axis=>Number($('ik-key-target-'+axis).value)),pole:['x','y','z'].map(axis=>Number($('ik-key-pole-'+axis).value)),mode:$('ik-key-mode').value,weight:Number($('ik-key-weight').value)/100},i=keys.findIndex(k=>Math.abs(k.time-time)<1e-6);if(i>=0){if(keys[i].rotation)key.rotation=[...keys[i].rotation];keys[i]=key}else keys.push(key);keys.sort((a,b)=>a.time-b.time);commitIKKeys(keys);$('ik-key-list').value=keys.indexOf(key);$('ik-key-list').onchange();status('Clave IK guardada. Seleccioná la clave y pulsá Ir a clave para arrastrarla.') }catch(e){status(e.message,true)}};
function selectedIKKey(){return composition.ik?.[$('ik-limb').value]?.keys?.[Number($('ik-key-list').value)]}
$('ik-key-list').onchange=()=>{highlightIKMarks();syncIKGizmo();const k=selectedIKKey();if(!k)return;$('ik-key-time').value=k.time;$('ik-key-mode').value=k.mode||'linear';$('ik-key-weight').value=(k.weight??composition.ik[$('ik-limb').value].weight??1)*100;['x','y','z'].forEach((axis,i)=>{$('ik-key-target-'+axis).value=k.target[i];$('ik-key-pole-'+axis).value=(k.pole??composition.ik[$('ik-limb').value].pole)[i]})};
$('ik-key-goto').onclick=()=>{openWorkflowPanel('ik');const k=selectedIKKey();if(!k)return;playing=false;t=Math.min(k.time,duration);evaluate();timeline();playUI();$('ik-key-list').onchange()};
$('ik-key-delete').onclick=()=>{try{const c=composition.ik?.[$('ik-limb').value];if(!c?.keys?.length)return;const keys=structuredClone(c.keys);keys.splice(Number($('ik-key-list').value),1);commitIKKeys(keys);status('Clave IK eliminada.')}catch(e){status(e.message,true)}};
$('compose-apply').onclick=()=>{try{

  const c={layer:Number($('compose-layer').value),region:$('compose-region').value,weight:Number($('compose-weight').value)/100,mode:$('compose-mode').value,start:Number($('compose-start').value),length:Number($('compose-length').value),fadeIn:Number($('compose-in').value),fadeOut:Number($('compose-out').value)};

  const next=structuredClone(composition),index=Number($('compose-slot').value);if(index===0)Object.assign(next,c);else next.layers[index-1]=c;next.enabled=$('compose-enabled').checked;

  validateComposition(next,clips.length);changeEdit(edits,next);

}catch(e){status(e.message,true)}};

async function importAnimationFile(file){

  if(!file)return;clearRetarget();const ticket=request;let imported;

  try{

    if(!model)throw Error('Cargá primero un personaje.');

    const buffer=await file.arrayBuffer();let gltf;if(file.name.toLowerCase().endsWith('.fbx')){const {parseFBXAnimation}=await import('./fbx-animation.js');const root=parseFBXAnimation(buffer);gltf={scene:root,animations:root.animations}}else gltf=await parseGLB(buffer);imported=gltf.scene;

    if(ticket!==request)throw Error('El personaje cambió durante la importación; repetí la carga.');

    gltf.animations=playableAnimations(gltf.animations);

    if(extraClips.length+gltf.animations.length>100)throw Error('Hasta 100 animaciones adicionales por proyecto.');

    if($('retarget-enabled').checked){stageRetarget(gltf,ticket);imported=null;return}
    const compatibility=directImportIssues(gltf.animations,sceneBindings(gltf.scene),bindings);
    if(compatibility.length){stageRetarget(gltf,ticket);imported=null;status('Este archivo requiere adaptación: '+compatibility.slice(0,3).join('; ')+'. Revisá la previsualización antes de añadirlo.');return}
    const added=gltf.animations.map(c=>portableClip(c,bindings));

    const baseIndex=Number($('clips').value)||0,first=clips.length;extraClips.push(...added);clips.push(...added);if(!composition.enabled)composition.layer=first;

    refreshClips(baseIndex);choose();$('stats').textContent=$('stats').textContent.replace(/\d+ animaciones$/,clips.length+' animaciones');status(`${added.length} animaciones añadidas. Se validaron nombres de nodos; no se adaptó el esqueleto.`);

  }catch(error){status(error.message,true)}finally{if(imported)release(imported);$('animation-file').value=''}

};

$('animation-file').onchange=e=>importAnimationFile(e.target.files[0]);
$('animation-demo-fbx').onclick=async()=>{try{const response=await fetch('/animacion-propia.fbx');if(!response.ok)throw Error('No se pudo leer la prueba FBX.');await importAnimationFile(new File([await response.arrayBuffer()],'animacion-propia.fbx'))}catch(e){status(e.message,true)}};

refreshLibrary().catch(e=>status('Biblioteca no disponible: '+e.message,true));

$('demo').click();


for(const side of ['before','after'])$('trim-'+side).onclick=()=>{try{const index=Number($('clips').value),clip=clips[index];if(!clip)return;const next=trimAtCursor(edits[index],clip.duration,t,side);changeEdit({...edits,[index]:next});status('Tramo conservado · podés deshacer. Claves y capas mantienen sus tiempos.')}catch(e){status(e.message,true)}};

$('bone-hierarchy').onchange=poseUI;
function navigateBone(name){if(!name)return;$('bone-search').value='';$('bone-hide-aux').checked=false;poseUI();$('pose-bone').value=name;poseUI();playing=false;playUI();status('Hueso seleccionado: '+name)}
$('bone-parent').onclick=()=>navigateBone(boneHierarchy(bindings?.nodes||new Map()).find(row=>row.name===$('pose-bone').value)?.parent);
$('bone-children').onchange=()=>navigateBone($('bone-children').value);

$('split-clip').onclick=()=>{try{if(extraClips.length>98)throw Error('Se necesitan dos espacios libres entre las 100 animaciones adicionales.');const index=Number($('clips').value),source=clips[index];if(!source)return;const added=splitEditedClip(source,edits[index],t).map(clip=>portableClip(clip,bindings));const names=clips.map(c=>c.name);for(const clip of added){clip.name=uniqueClipName(clip.name.slice(0,120),names);names.push(clip.name)}extraClips.push(...added);clips.push(...added);refreshClips(index);playing=false;playUI();compositionUI();$('stats').textContent=$('stats').textContent.replace(/\d+ animaciones$/,clips.length+' animaciones');status('Dos tramos añadidos en Personaje. Se conserva el clip activo. Guardá el proyecto para conservarlos.')}catch(e){status(e.message,true)}};

function clipNameUI(){const clip=clips[Number($('clips').value)],editable=!!clip&&extraClips.includes(clip);$('clip-title').value=clip?.name||'';$('clip-title').disabled=!editable;$('clip-rename').disabled=!editable}
$('clip-rename').onclick=()=>{try{const index=Number($('clips').value),clip=clips[index];if(!extraClips.includes(clip))return;const name=uniqueClipName($('clip-title').value,clips.filter(c=>c!==clip).map(c=>c.name));clip.name=name;refreshClips(index);const time=t;choose();t=Math.min(time,duration);playing=false;evaluate();timeline();playUI();status('Nombre actualizado. Guardá el proyecto para conservarlo.')}catch(e){status(e.message,true)}};

$('shift-keys').onclick=()=>{try{const {composition:next,count}=retimeKeys(composition,Number($('key-offset').value),duration,Number($('key-factor').value),Number($('key-anchor').value));const time=t;changeEdit(edits,next);t=Math.min(time,duration);evaluate();timeline();status(count+' claves ajustadas. Podés deshacer el cambio completo.')}catch(e){status(e.message,true)}};

$('sequence-create').onclick=()=>{try{if(extraClips.length>=100)throw Error('Hasta 100 animaciones adicionales por proyecto.');const index=Number($('clips').value),second=Number($('sequence-next').value);if(!clips[index]||!clips[second])return;const result=sequenceClips(editClip(clips[index],edits[index]),editClip(clips[second],edits[second]),Number($('sequence-overlap').value),bindings,$('sequence-mode').value,$('sequence-align').value);result.name=uniqueClipName('Secuencia · '+clips[index].name.slice(0,40)+' + '+clips[second].name.slice(0,40),clips.map(c=>c.name));extraClips.push(result);clips.push(result);refreshClips(index);playing=false;playUI();compositionUI();$('stats').textContent=$('stats').textContent.replace(/\d+ animaciones$/,clips.length+' animaciones');status('Secuencia añadida en Personaje: '+result.duration.toFixed(2)+' s. Guardá el proyecto para conservarla.')}catch(e){status(e.message,true)}};

function sequenceUI(){const recipe=composition.montage,steps=montageSteps(recipe),slot=Number($('montage-slot').value)||0,firstIndex=recipe&&slot>0?steps[slot-1].second:Number($('clips').value);const first=clips[firstIndex],second=clips[Number($('sequence-next').value)],selected=$('sequence-align').value;const names=(first?.tracks||[]).filter(t=>t.name.endsWith('.position')&&t.ValueTypeName==='vector'&&second?.tracks.some(other=>other.name===t.name&&other.ValueTypeName==='vector')).map(t=>t.name);$('sequence-align').replaceChildren(new Option('Sin alineación',''),...names.map(name=>new Option(name,name)));if(names.includes(selected))$('sequence-align').value=selected}
$('sequence-next').onchange=sequenceUI;
function selectMontageStep(){const step=montageSteps(composition.montage)[Number($('montage-slot').value)];if(!step)return;$('sequence-next').value=String(step.second);$('sequence-overlap').value=step.overlap;$('sequence-mode').value=step.mode;sequenceUI();$('sequence-align').value=step.alignTrack}
function montageUI(){renderMontageTimeline();const recipe=composition.montage,steps=montageSteps(recipe),selected=Number($('montage-slot').value)||0,active=recipe?.first===Number($('clips').value);$('montage-slot').replaceChildren(...steps.map((step,i)=>new Option(`${i+2} · ${clips[step.second]?.name}`,i)));$('montage-slot').value=String(Math.min(selected,Math.max(steps.length-1,0)));const slot=Number($('montage-slot').value);$('montage-remove').disabled=!recipe;$('montage-add').disabled=!active||steps.length>=7;$('montage-drop').disabled=!active||steps.length<=1;$('montage-up').disabled=!active||slot<=0;$('montage-down').disabled=!active||slot>=steps.length-1;$('montage-slot').disabled=!active;$('montage-summary').textContent=recipe?`Montaje de ${steps.length+1} tramos. Primero: ${clips[recipe.first]?.name}. ${active?'Estás viendo el montaje.':'Seleccioná su primer clip para verlo.'}`:'Sin montaje editable.';if(active)selectMontageStep()}
$('montage-slot').onchange=()=>{montageUI();sequenceUI()};
function draftMontageStep(){return {second:Number($('sequence-next').value),overlap:Number($('sequence-overlap').value),mode:$('sequence-mode').value,alignTrack:$('sequence-align').value}}
function commitMontageSteps(steps,slot){const recipe=withMontageSteps(composition.montage.first,steps);changeEdit(edits,{...composition,montage:recipe});$('montage-slot').value=String(slot);montageUI();status('Montaje actualizado. Podés deshacer el cambio.')}
$('montage-apply').onclick=()=>{try{const first=Number($('clips').value),steps=composition.montage?.first===first?montageSteps(composition.montage):[draftMontageStep()],slot=Number($('montage-slot').value)||0;steps[Math.min(slot,steps.length-1)]=draftMontageStep();changeEdit(edits,{...composition,montage:withMontageSteps(first,steps)});status('Montaje editable aplicado. Podés deshacer.')}catch(e){status(e.message,true)}};
$('montage-add').onclick=()=>{try{const steps=montageSteps(composition.montage);steps.push(draftMontageStep());commitMontageSteps(steps,steps.length-1)}catch(e){status(e.message,true)}};
$('montage-drop').onclick=()=>{try{const steps=montageSteps(composition.montage),slot=Number($('montage-slot').value);steps.splice(slot,1);commitMontageSteps(steps,Math.max(0,slot-1))}catch(e){status(e.message,true)}};
for(const [id,delta] of [['montage-up',-1],['montage-down',1]])$(id).onclick=()=>{try{const steps=montageSteps(composition.montage),slot=Number($('montage-slot').value),target=slot+delta;if(target<0||target>=steps.length)return;[steps[slot],steps[target]]=[steps[target],steps[slot]];commitMontageSteps(steps,target)}catch(e){status(e.message,true)}};
$('montage-remove').onclick=()=>{try{const next=structuredClone(composition);delete next.montage;changeEdit(edits,next);status('Montaje retirado; los clips originales siguen disponibles.')}catch(e){status(e.message,true)}};
function renderMontageTimeline(){const area=$('montage-timeline'),recipe=composition.montage;area.replaceChildren();area.hidden=!recipe||recipe.first!==Number($('clips').value);if(area.hidden)return;const steps=montageSteps(recipe),indices=[recipe.first,...steps.map(step=>step.second)],lengths=indices.map(index=>{const e=normalizeEdit(edits[index],clips[index].duration);return (e.end-e.start)/e.speed}),starts=[0];for(let i=1;i<indices.length;i++)starts.push(starts[i-1]+lengths[i-1]-steps[i-1].overlap);const total=starts.at(-1)+lengths.at(-1),caption=document.createElement('p');caption.className='hint';caption.textContent=`Montaje editable · ${indices.length} tramos · ${total.toFixed(2)} s. Clic: ir al inicio. Arrastrá los tramos posteriores para ajustar su transición; Esc cancela. Flechas: 1/30 s, Mayúsculas: 0,1 s.`;area.append(caption);const lanes=document.createElement('div');lanes.className='montage-lanes';indices.forEach((index,slot)=>{const at=starts[slot],row=document.createElement('div');row.className='montage-lane';const button=document.createElement('button');button.className='montage-segment';button.style.left=(at/total*100)+'%';button.style.width=(lengths[slot]/total*100)+'%';button.textContent=(slot+1)+' · '+clips[index].name;button.title=`${clips[index].name} · ${at.toFixed(2)}–${(at+lengths[slot]).toFixed(2)} s`;button.setAttribute('aria-label','Ir al inicio del tramo '+(slot+1)+' en '+at.toFixed(2)+' segundos');let drag;const commit=time=>{const next=moveMontageBoundary(composition.montage,slot,time,lengths),cursor=t;changeEdit(edits,{...composition,montage:next});t=Math.min(cursor,duration);evaluate();timeline();status('Transición ajustada en la línea de tiempo. Podés deshacer.')};if(slot){button.classList.add('movable');drag=bindTimeDrag(button,{time:at,duration:total,width:()=>lanes.getBoundingClientRect().width,onStart(){playing=false;playUI()},onPreview(time){button.style.left=(time/total*100)+'%';status('Inicio: '+time.toFixed(2)+' s. Soltá para aplicar; Esc cancela.')},onCancel(){button.style.left=(at/total*100)+'%';status('Movimiento cancelado.')},onCommit(time){try{commit(time)}catch(error){button.style.left=(at/total*100)+'%';status(error.message,true)}}});button.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();try{commit(at+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?.1:1/30));$('montage-timeline').querySelectorAll('.montage-segment')[slot]?.focus()}catch(error){status(error.message,true)}}}button.onclick=()=>{if(drag?.consumeClick())return;t=at;playing=false;evaluate();timeline();playUI()};row.append(button);lanes.append(row)});area.append(lanes)}

let pendingRetarget=null;
function clearRetarget(){closeAdaptPreview();if(pendingRetarget)release(pendingRetarget.gltf.scene);pendingRetarget=null;$('retarget-panel').hidden=true;$('retarget-rows').replaceChildren();retargetPresetUI()}
function stageRetarget(gltf,ticket){clearRetarget();$('retarget-profile-info').textContent='';const source=sceneBindings(gltf.scene),inventory=retargetBoneInventory(gltf.animations,source),names=inventory.map(item=>item.name),targets=[...bindings.nodes].filter(([,node])=>node?.isBone).map(([name])=>name);if(!names.length)throw Error('La animación no contiene pistas de huesos para adaptar.');pendingRetarget={gltf,ticket,source};$('retarget-preview-source').replaceChildren(...gltf.animations.map((clip,i)=>new Option(clip.name||'Animación '+(i+1),i)));$('retarget-translation').replaceChildren(new Option('Conservar posiciones del personaje',''),...names.map(name=>new Option(name,name)));for(const name of names){const row=document.createElement('label');row.dataset.animated=String(inventory.find(item=>item.name===name).animated);row.textContent=name+(inventory.find(item=>item.name===name).animated?' → ':' (sin pistas) → ');const select=document.createElement('select');select.dataset.sourceBone=name;select.setAttribute('aria-label','Destino de '+name);select.replaceChildren(new Option('Ignorar este hueso',''),...targets.map(target=>new Option(target,target)));if(targets.includes(name))select.value=name;row.append(select);const basis=document.createElement('select');basis.dataset.basisBone=name;basis.setAttribute('aria-label','Ejes de giro de '+name);basis.replaceChildren(new Option('Usar ajuste general',''),...['identity','x90','x-90','y90','y-90','z90','z-90'].map(value=>new Option(value==='identity'?'Sin cambio propio':value.toUpperCase()+'°',value)));row.append(basis);$('retarget-rows').append(row)}$('retarget-basis').value='identity';$('retarget-rotation-mode').value='local';$('retarget-search').value='';$('retarget-animated-only').checked=false;$('retarget-panel').hidden=false;filterRetargetRows();retargetPresetUI();openWorkflowPanel('model');$('retarget-panel').setAttribute('tabindex','-1');$('retarget-panel').focus({preventScroll:true});$('retarget-panel').scrollIntoView({block:'start',behavior:'instant'});status('Asigná los huesos de origen a destino y confirmá la adaptación. No se añadió ninguna animación aún.')}
$('retarget-cancel').onclick=clearRetarget;
$('retarget-confirm').onclick=()=>{try{if(!pendingRetarget)return;const {gltf,ticket,source}=pendingRetarget;if(ticket!==request)throw Error('Cambió el personaje. Cancelá y volvé a importar.');const mapping=Object.fromEntries([...$('retarget-rows').querySelectorAll('select[data-source-bone]')].filter(s=>s.value).map(s=>[s.dataset.sourceBone,s.value]));const added=gltf.animations.map(clip=>retargetClip(clip,source,bindings,mapping,{translationBone:$('retarget-translation').value,scale:Number($('retarget-scale').value),rotationMode:$('retarget-rotation-mode').value,rotationBasis:$('retarget-basis').value,boneBases:readRetargetBoneBases()}));if(extraClips.length+added.length>100)throw Error('Hasta 100 animaciones adicionales.');const index=Number($('clips').value)||0;extraClips.push(...added);clips.push(...added);clearRetarget();refreshClips(index);choose();$('stats').textContent=$('stats').textContent.replace(/\d+ animaciones$/,clips.length+' animaciones');status(added.length+' animaciones adaptadas. Revisá el movimiento; no se corrigieron contactos ni ejes incompatibles.')}catch(e){status(e.message,true)}};

$('retarget-demo').onclick=async()=>{try{$('retarget-enabled').checked=true;const response=await fetch('/adaptacion-propia.fbx');if(!response.ok)throw Error('No se pudo leer la prueba.');await importAnimationFile(new File([await response.arrayBuffer()],'adaptacion-propia.fbx'))}catch(e){status(e.message,true)}};

function retargetPresetUI(){const selected=$('retarget-presets').value,items=composition.retargetPresets||[];$('retarget-presets').replaceChildren(...items.map((item,i)=>new Option(item.name,i)));if(selected!==''&&items[Number(selected)])$('retarget-presets').value=selected;$('retarget-preset-apply').disabled=!items.length||!pendingRetarget;for(const id of ['retarget-preset-rename','retarget-preset-remove','retarget-preset-export'])$(id).disabled=!items.length;$('retarget-preset-save').disabled=!pendingRetarget}
$('retarget-preset-save').onclick=()=>{try{if(!pendingRetarget)return;const name=$('retarget-preset-name').value.trim(),mapping=Object.fromEntries([...$('retarget-rows').querySelectorAll('select[data-source-bone]')].filter(s=>s.value).map(s=>[s.dataset.sourceBone,s.value])),preset={name,mapping,translationBone:$('retarget-translation').value,scale:Number($('retarget-scale').value),rotationMode:$('retarget-rotation-mode').value,rotationBasis:$('retarget-basis').value,boneBases:readRetargetBoneBases()},items=structuredClone(composition.retargetPresets||[]);if(items.some(item=>item.name.toLowerCase()===name.toLowerCase()))throw Error('Ese nombre ya existe. Elegí otro para conservar ambos.');items.push(preset);validateRetargetPresets(items);changeEdit(edits,{...composition,retargetPresets:items});$('retarget-presets').value=String(items.length-1);status('Correspondencia añadida al proyecto. Guardá el proyecto para conservarla.')}catch(e){status(e.message,true)}};
$('retarget-preset-apply').onclick=()=>{try{if(!pendingRetarget)return;const selects=[...$('retarget-rows').querySelectorAll('select[data-source-bone]')],preset=compatiblePreset((composition.retargetPresets||[])[Number($('retarget-presets').value)],selects.map(s=>s.dataset.sourceBone),[...bindings.nodes].filter(([,node])=>node?.isBone).map(([name])=>name));for(const select of selects)select.value=Object.hasOwn(preset.mapping,select.dataset.sourceBone)?preset.mapping[select.dataset.sourceBone]:'';for(const basis of $('retarget-rows').querySelectorAll('select[data-basis-bone]'))basis.value=preset.boneBases?.[basis.dataset.basisBone]||'';$('retarget-translation').value=preset.translationBone;$('retarget-scale').value=preset.scale;$('retarget-basis').value=preset.rotationBasis||'identity';$('retarget-rotation-mode').value=preset.rotationMode||'local';filterRetargetRows();status('Correspondencia aplicada a los campos. Revisá antes de incorporar la animación.')}catch(e){status(e.message,true)}};

$('retarget-preset-rename').onclick=()=>{try{const items=renameRetargetPreset(composition.retargetPresets||[],Number($('retarget-presets').value),$('retarget-preset-name').value);changeEdit(edits,{...composition,retargetPresets:items});status('Correspondencia renombrada. Guardá el proyecto para conservar el cambio.')}catch(e){status(e.message,true)}};
$('retarget-preset-remove').onclick=()=>{try{const items=removeRetargetPreset(composition.retargetPresets||[],Number($('retarget-presets').value));changeEdit(edits,{...composition,retargetPresets:items});status('Correspondencia quitada. Deshacer permite recuperarla; las animaciones incorporadas se conservan.')}catch(e){status(e.message,true)}};

$('retarget-preset-export').onclick=()=>{try{download(encodeRetargetPresets(composition.retargetPresets||[]),'correspondencias.afmap','application/json');status('Correspondencias descargadas sin modelo ni animaciones.')}catch(e){status(e.message,true)}};
$('retarget-preset-file').onchange=async event=>{const input=event.target,file=input.files[0],ticket=request;if(!file)return;try{if(file.size>2_000_000)throw Error('Archivo de correspondencias demasiado grande (máximo 2 MB).');const text=await file.text();if(ticket!==request)throw Error('El personaje cambió durante la lectura. Volvé a importar las correspondencias.');const before=(composition.retargetPresets||[]).length,items=importRetargetPresets(text,composition.retargetPresets||[]);changeEdit(edits,{...composition,retargetPresets:items});$('retarget-presets').value=String(before);status((items.length-before)+' correspondencias importadas. Los nombres repetidos reciben un número. Guardá el proyecto.')}catch(e){status(e.message,true)}finally{input.value=''}};

function filterRetargetRows(){const query=$('retarget-search').value.trim().toLowerCase(),animatedOnly=$('retarget-animated-only').checked,rows=[...$('retarget-rows').children];let visible=0,assigned=0;for(const row of rows){const select=row.querySelector('select');if(select.value)assigned++;row.hidden=(animatedOnly&&row.dataset.animated!=='true')||!((select.dataset.sourceBone+' '+select.value).toLowerCase().includes(query));if(!row.hidden)visible++}$('retarget-count').textContent=visible+' de '+rows.length+' huesos visibles · '+assigned+' asignados. El filtro no cambia las asignaciones.';updateRetargetDiagnostics()}
$('retarget-search').oninput=filterRetargetRows;
$('retarget-animated-only').onchange=filterRetargetRows;
$('retarget-rows').onchange=filterRetargetRows;

function readRetargetBoneBases(){return Object.fromEntries([...$('retarget-rows').querySelectorAll('select[data-basis-bone]')].filter(select=>select.value).map(select=>[select.dataset.basisBone,select.value]))}

$('foot-contact-create').onclick=()=>{try{const id=$('ik-limb').value;if(!id.startsWith('leg_'))throw Error('Seleccioná un pie.');const node=bindings?.nodes.get(humanoidIKChains(bindings)[id]?.[2]);if(!node)throw Error('Pie incompatible.');model.updateWorldMatrix(true,true);const target=node.getWorldPosition(new THREE.Vector3()).toArray(),pole=['x','y','z'].map(axis=>Number($('ik-pole-'+axis).value)),contact=addFootContact(composition.ik?.[id],target,pole,Number($('foot-contact-start').value),Number($('foot-contact-end').value),Number($('foot-contact-fade').value),duration,$('foot-contact-rotation').checked?node.getWorldQuaternion(new THREE.Quaternion()).normalize().toArray():undefined),time=t,ik={...composition.ik,[id]:contact};validateIK(ik,bindings);changeEdit(edits,{...composition,ik});t=Math.min(time,duration);evaluate();timeline();status('Contacto creado en la posición actual del pie. Revisá alcance y rodilla; deshacer disponible.')}catch(e){status(e.message,true)}};

$('foot-rotation-clear').onclick=()=>{try{const c=composition.ik?.[$('ik-limb').value];if(!c?.keys?.length)return;const keys=structuredClone(c.keys);for(const key of keys)delete key.rotation;commitIKKeys(keys);status('Orientación liberada. Se conservan posición e influencia de los apoyos; deshacer disponible.')}catch(e){status(e.message,true)}};

$('foot-detect').onclick=()=>{const time=t;try{const id=$('ik-limb').value,node=bindings?.nodes.get(humanoidIKChains(bindings)[id]?.[2]);if(!id.startsWith('leg_')||!node||!action)throw Error('Seleccioná un pie y una animación.');if(duration>60)throw Error('Las sugerencias admiten clips de hasta 60 segundos.');if(composition.ik?.[id]?.enabled)throw Error('Desactivá IK de este pie antes de analizar su movimiento original.');playing=false;playUI();const count=Math.ceil(duration*30),samples=[];for(let i=0;i<=count;i++){const sampleTime=Math.min(i/30,duration);action.paused=false;action.enabled=true;mixer.setTime(sampleTime);model.updateWorldMatrix(true,true);samples.push({time:sampleTime,position:node.getWorldPosition(new THREE.Vector3()).toArray()})}const result=suggestFootContacts(samples,{heightTolerance:Number($('foot-detect-height').value),speedThreshold:Number($('foot-detect-speed').value),minDuration:Number($('foot-detect-duration').value)});contactSuggestions=result.intervals;$('foot-suggestions').replaceChildren(...contactSuggestions.map((interval,i)=>new Option(interval.start.toFixed(2)+'–'+interval.end.toFixed(2)+' s',i)));status(contactSuggestions.length+' posibles apoyos. Revisalos antes de fijar: se usa la altura mínima observada, no un suelo detectado.')}catch(e){status(e.message,true)}finally{t=time;evaluate();timeline()}};
$('foot-suggestion-use').onclick=()=>{const interval=contactSuggestions[Number($('foot-suggestions').value)];if(!interval)return;playing=false;t=interval.captureTime;$('foot-contact-start').value=interval.start;$('foot-contact-end').value=interval.end;evaluate();timeline();playUI();status('Intervalo sugerido preparado. Revisá la pose y pulsá Fijar pie para crear el apoyo.');};

function closeAdaptPreview(){previewToken++;const preview=adaptPreview;adaptPreview=null;if($('retarget-preview-dialog').open)$('retarget-preview-dialog').close();if(preview){preview.viewer.dispose();release(preview.root);playing=preview.resume;playUI();status('Vista previa cerrada.')}}
$('retarget-preview-close').onclick=closeAdaptPreview;
$('retarget-preview-dialog').addEventListener('cancel',event=>{event.preventDefault();closeAdaptPreview()});
$('retarget-preview-open').onclick=async()=>{let root;const token=++previewToken,staged=pendingRetarget;try{if(!staged||!sourceBuffer)throw Error('Importá una animación para previsualizar.');const mapping=Object.fromEntries([...$('retarget-rows').querySelectorAll('select[data-source-bone]')].filter(s=>s.value).map(s=>[s.dataset.sourceBone,s.value])),source=staged.gltf.animations[Number($('retarget-preview-source').value)],clip=retargetClip(source,staged.source,bindings,mapping,{translationBone:$('retarget-translation').value,scale:Number($('retarget-scale').value),rotationMode:$('retarget-rotation-mode').value,rotationBasis:$('retarget-basis').value,boneBases:readRetargetBoneBases()});const parsed=await parseGLB(sourceBuffer.slice(0));root=parsed.scene;if(token!==previewToken||pendingRetarget!==staged||staged.ticket!==request)return;$('retarget-preview-title').textContent=clip.name+' · vista previa';$('retarget-preview-dialog').showModal();const viewer=createAnimationPreview($('retarget-preview-viewport'),root,clip);adaptPreview={viewer,root,clip,resume:playing};root=null;playing=false;playUI();status('Vista previa temporal: cerrar no incorpora ni guarda la animación.')}catch(e){if($('retarget-preview-dialog').open)$('retarget-preview-dialog').close();status(e.message,true)}finally{if(root)release(root)}};

function updateRetargetDiagnostics(){const panel=$('retarget-diagnostics');panel.replaceChildren();if(!pendingRetarget)return;try{const mapping=Object.fromEntries([...$('retarget-rows').querySelectorAll('select[data-source-bone]')].filter(s=>s.value).map(s=>[s.dataset.sourceBone,s.value])),report=retargetDiagnostics(pendingRetarget.gltf.animations,pendingRetarget.source,bindings,mapping),summary=document.createElement('p');summary.textContent=report.assigned+' huesos asignados · '+report.ignored.length+' huesos animados sin asignar.';panel.append(summary);const messages=[...report.issues];if(report.ignored.length)messages.push('Se ignorará movimiento de: '+report.ignored.join(', '));if(!report.issues.length)messages.push('Sin diferencias entre ancestros asignados. Esto no verifica ejes, proporciones ni contactos; revisá la vista previa.');for(const message of messages){const item=document.createElement('p');item.textContent=message;panel.append(item)}}catch(e){panel.textContent=e.message}}

setupRigging({readSource:async()=>{if(!sourceBuffer)throw Error('Importá primero un GLB sin esqueleto.');const state=structuredClone(projectState()),name=sourceName,parsed=await parseGLB(sourceBuffer.slice(0));return {root:parsed.scene,name,animations:parsed.animations,state}},load,release,status});

$('retarget-scale-estimate').onclick=()=>{try{if(!pendingRetarget)throw Error('Importá una animación para adaptar.');const mapping=Object.fromEntries([...$('retarget-rows').querySelectorAll('select[data-source-bone]')].filter(s=>s.value).map(s=>[s.dataset.sourceBone,s.value]));const result=estimateRetargetScale(pendingRetarget.source,bindings,mapping,$('retarget-translation').value);$('retarget-scale').value=String(result.scale);status('Escala estimada: '+result.scale.toFixed(4)+' · '+result.segments+' segmentos.'+(result.spread>1.25?' Proporciones distintas: revisá el recorrido en la vista previa.':' Revisá la vista previa antes de incorporar.'))}catch(e){status(e.message,true)}};

$('retarget-proportion-demo').onclick=()=>{try{if(!bindings)throw Error('Cargá primero un personaje.');const demo=makeProportionDemo(bindings);stageRetarget(demo,request);$('retarget-enabled').checked=true;$('retarget-translation').value=demo.translationBone;status('Prueba propia de mitad de tamaño preparada. Pulsá Estimar escala por proporciones; debería dar 2. Luego previsualizá el recorrido.')}catch(e){status(e.message,true)}};

$('foot-suggestions-apply').onclick=()=>{const time=t;try{
 const id=$('ik-limb').value,node=bindings?.nodes.get(humanoidIKChains(bindings)[id]?.[2]);
 if(!id.startsWith('leg_')||!node||!action||!contactSuggestions.length)throw Error('Analizá primero los apoyos del pie seleccionado.');
 const existing=composition.ik?.[id];if(existing?.keys?.length||existing?.enabled)throw Error('El lote requiere un pie sin claves ni IK activo.');
 const intervals=structuredClone(contactSuggestions),pole=['x','y','z'].map(axis=>Number($('ik-pole-'+axis).value));playing=false;playUI();
 const contacts=intervals.map(interval=>{action.paused=false;action.enabled=true;mixer.setTime(interval.captureTime);model.updateWorldMatrix(true,true);return {...interval,target:node.getWorldPosition(new THREE.Vector3()).toArray(),...($('foot-contact-rotation').checked?{rotation:node.getWorldQuaternion(new THREE.Quaternion()).normalize().toArray()}: {})}});
 const contact=createFootContactBatch(existing,contacts,pole,Number($('foot-contact-fade').value),duration),ik={...composition.ik,[id]:contact};validateIK(ik,bindings);changeEdit(edits,{...composition,ik});status(contacts.length+' apoyos creados. Revisá alcance y rodilla; podés deshacer el lote completo.');
 }catch(e){status(e.message,true)}finally{t=Math.min(time,duration);evaluate();timeline()}};

resetPairedContacts=setupPairedContacts({state:()=>({action,mixer,model,bindings,composition,duration,time:t}),pause:()=>{playing=false;playUI()},restore:time=>{t=Math.min(time,duration);evaluate();timeline();playUI()},commit:ik=>changeEdit(edits,{...composition,ik}),status});

$('retarget-suggest-profile').onclick=()=>{try{if(!pendingRetarget)return;const report=suggestHumanoidMapping(pendingRetarget.source,bindings),selects=[...$('retarget-rows').querySelectorAll('select[data-source-bone]')],used=new Set(selects.map(s=>s.value).filter(Boolean));let added=0;
 for(const select of selects){const target=report.mapping[select.dataset.sourceBone];if(!select.value&&target&&!used.has(target)){select.value=target;used.add(target);added++}}
 filterRetargetRows();$('retarget-profile-info').textContent=added+' asignaciones nuevas. '+report.sourceCount+' funciones reconocidas en origen y '+report.targetCount+' en destino. '+(report.ambiguous.length?'Ambiguas sin proponer: '+report.ambiguous.join(', ')+'. ':'')+(report.missing.length?'Sin equivalente: '+report.missing.join(', ')+'. ':'')+'Revisá las correspondencias y la vista previa; no corrige ejes ni anatomía.';
 }catch(e){status(e.message,true)}};



$('puppet-prepare').onclick=()=>{try{
 if(!model||!clips.length)throw Error('Cargá un personaje y una animación antes de preparar la marioneta.');
 playing=false;playUI();evaluate();model.updateWorldMatrix(true,true);
 const ik=structuredClone(composition.ik||{}),chains=humanoidIKChains(bindings);let count=0;
 for(const [id,names] of Object.entries(chains)){
  if(ik[id])continue;
  const a=bindings.nodes.get(names[0]).getWorldPosition(new THREE.Vector3()),b=bindings.nodes.get(names[1]).getWorldPosition(new THREE.Vector3()),end=bindings.nodes.get(names[2]).getWorldPosition(new THREE.Vector3());
  const axis=end.clone().sub(a).normalize(),pole=b.clone().sub(a);pole.addScaledVector(axis,-pole.dot(axis));
  if(pole.lengthSq()<1e-12){pole.set(0,0,1);pole.addScaledVector(axis,-pole.dot(axis));if(pole.lengthSq()<1e-12)pole.set(1,0,0)}
  ik[id]={enabled:true,weight:1,target:end.toArray(),pole:pole.normalize().toArray()};count++;
 }
 if(!Object.keys(chains).length)throw Error('No se reconocen extremidades compatibles en este personaje.');
 const time=t;if(count){validateIK(ik,bindings);changeEdit(edits,{...composition,ik});t=Math.min(time,duration);evaluate();timeline()}
 $('ik-limb').value=Object.keys(chains)[0];$('ik-markers').checked=true;$('ik-drag').checked=true;$('pick-mode').value='targets';ikUI();
 status(count+' controles preparados. Elegí una mano o pie en el visor y mové sus ejes. Los controles anteriores se conservaron.');
 }catch(error){status(error.message,true)}};

$('arm-dynamics').onclick=async()=>{const ticket=request;let temp;try{
 if(!model||!clips.length)throw Error('Cargá un personaje con una animación.');if(extraClips.length>=100)throw Error('Hasta 100 animaciones adicionales.');
 const index=Number($('clips').value)||0,clip=evaluatedClip(index,clips,edits,composition,bindings);
 const gltf=await parseGLB(sourceBuffer.slice(0));temp=gltf.scene;if(ticket!==request)throw Error('El personaje cambió; repetí la operación.');
 const {bakeArmDynamics}=await import('./arm-dynamics.js');if(ticket!==request)throw Error('El personaje cambió; repetí la operación.');
 const result=bakeArmDynamics(clip,temp,{arms:$("dynamics-arms").value,weight:Number($("dynamics-weight").value)/100,stiffness:Number($("dynamics-stiffness").value),damping:Number($("dynamics-damping").value),gravity:Number($("dynamics-gravity").value)});result.name=uniqueClipName(result.name,clips.map(c=>c.name));portableClip(result,bindings);extraClips.push(result);clips.push(result);refreshClips(index);lastDynamics={clip:result.clone(),ticket,environment:result.ragdollReport};$("dynamics-export").disabled=false;$("dynamics-preview").disabled=false;
 status('Clip con dinámica añadido. Descargar resultado físico entrega un GLB sin duplicar ajustes. Para verlo aquí, seleccioná el clip y desactivá capas, pose e IK. Guardá el proyecto.');
 }catch(error){status(error.message,true)}finally{if(temp)release(temp)}};


$('dynamics-export').onclick=async()=>{let root;const button=$('dynamics-export');try{if(!lastDynamics||lastDynamics.ticket!==request)throw Error('Generá un resultado físico para el personaje actual.');const clip=lastDynamics.clip.clone(),buffer=sourceBuffer.slice(0);button.disabled=true;const gltf=await parseGLB(buffer);root=gltf.scene;const result=await new GLTFExporter().parseAsync(root,{binary:true,animations:[clip],onlyVisible:false,trs:true});download(result,'animationengine-dinamica.glb','model/gltf-binary');status('Resultado físico exportado sin volver a aplicar capas, pose ni IK.')}catch(error){status(error.message,true)}finally{if(root)release(root);button.disabled=!lastDynamics||lastDynamics.ticket!==request}};

$('ragdoll-create').onclick=async()=>{let temp;const ticket=request,button=$('ragdoll-create');try{
 if(!model||!clips.length)throw Error('Cargá un personaje con animación.');if(extraClips.length>=100)throw Error('Hasta 100 animaciones adicionales.');
 const options={seconds:Number($('ragdoll-seconds').value),weight:Number($('ragdoll-weight').value)/100,push:Number($('ragdoll-push').value),selfCollision:$('ragdoll-self-collision').checked,effects:readRagdollEffects()},index=Number($('clips').value)||0,clip=evaluatedClip(index,clips,edits,composition,bindings),buffer=sourceBuffer.slice(0);button.disabled=true;
 const gltf=await parseGLB(buffer);temp=gltf.scene;const {bakeRagdoll}=await import('./ragdoll.js');if(ticket!==request)throw Error('El personaje cambió. Repetí la simulación.');if(extraClips.length>=100)throw Error('Hasta 100 animaciones adicionales.');
 const result=bakeRagdoll(clip,temp,options);result.name=uniqueClipName(result.name,clips.map(c=>c.name));portableClip(result,bindings);extraClips.push(result);clips.push(result);refreshClips(index);lastDynamics={clip:result.clone(),ticket,environment:result.ragdollReport};$('dynamics-export').disabled=false;$('dynamics-preview').disabled=false;$('stats').textContent=$('stats').textContent.replace(/\d+ animaciones$/,clips.length+' animaciones');
 const report=result.ragdollReport;status('Caída creada: '+report.bodies+' cuerpos, '+report.joints+' articulaciones. '+(report.selfCollision?'Colisiones internas activadas. ':'')+'Usá Ver último resultado físico para revisar sin duplicar ajustes. Guardá el proyecto para conservar el clip.');
 }catch(error){status(error.message,true)}finally{button.disabled=false;if(temp)release(temp)}};
$('dynamics-preview').onclick=async()=>{let root;const token=++previewToken,record=lastDynamics;try{if(!record||record.ticket!==request)throw Error('Generá un resultado físico para este personaje.');const parsed=await parseGLB(sourceBuffer.slice(0));root=parsed.scene;if(token!==previewToken||record!==lastDynamics||record.ticket!==request)return;$('retarget-preview-title').textContent=record.clip.name+' · resultado físico';$('retarget-preview-dialog').showModal();const viewer=createAnimationPreview($('retarget-preview-viewport'),root,record.clip,record.environment);adaptPreview={viewer,root,clip:record.clip,resume:playing};root=null;playing=false;playUI();status('Vista del resultado físico sin aplicar otra vez capas, pose ni IK.')}catch(error){status(error.message,true)}finally{if(root)release(root)}};



function readRagdollEffects(){const vector=prefix=>['x','y','z'].map(axis=>Number($(prefix+axis).value)),type=$('fx-impact').value,direction=$('fx-direction').value,axis=direction.slice(-1),sign=direction.startsWith('-')?-1:1;return {wind:vector('fx-wind-'),impact:type==='none'?null:{type,time:Number($('fx-time').value),strength:Number($('fx-strength').value),target:$('fx-target').value,direction:['x','y','z'].map(a=>a===axis?sign:0),center:vector('fx-center-'),radius:Number($('fx-radius').value)},obstacle:$('fx-obstacle').checked?{position:vector('fx-box-'),size:vector('fx-size-')}:null}}




// RGB MoCap exports prepared locally; pending items never trigger inference.
{
 const section=document.createElement('section'),title=document.createElement('h2'),note=document.createElement('p'),select=document.createElement('select'),refresh=document.createElement('button'),load=document.createElement('button'),info=document.createElement('p');
 title.textContent='RGB MoCap · capturas locales';note.textContent='Copias exportadas de tus capturas. Cargá primero tu personaje. Para traer capturas nuevas, ejecutá ACTUALIZAR-RGB.cmd y luego Consultar biblioteca. Conserva versiones anteriores; por ahora admite ExMR con resultado corrected_initial.';
 select.id='rgb-library-list';select.setAttribute('aria-label','Captura de RGB MoCap');refresh.id='rgb-library-refresh';refresh.textContent='Consultar biblioteca';load.id='rgb-library-import';load.textContent='Traer animación seleccionada';load.disabled=true;info.id='rgb-library-info';
 let entries=[];
 const update=()=>{const item=entries[Number(select.value)];load.disabled=!item?.file;info.textContent=item?`${item.model} · ${item.seconds.toFixed(2)} s · ${item.result} · ${item.file?'FBX preparado':'Pendiente de exportar a la biblioteca'}`:''};
 select.onchange=update;
 refresh.onclick=async()=>{refresh.disabled=true;try{const response=await fetch('/rgb-library/catalog.json',{cache:'no-store'});if(!response.ok)throw Error('Todavía no hay una biblioteca preparada.');entries=validateRGBLibrary(await response.json());select.replaceChildren(...entries.map((item,i)=>new Option(item.name,i)));update();if(!entries.length)info.textContent='No hay capturas disponibles.'}catch(e){entries=[];select.replaceChildren();load.disabled=true;info.textContent=e.message}finally{refresh.disabled=false}};
 load.onclick=async()=>{const item=entries[Number(select.value)];if(!item?.file)return;load.disabled=true;load.textContent='Cargando captura…';info.textContent='Preparando el asistente de adaptación…';try{const response=await fetch('/'+item.file);if(!response.ok)throw Error('No se encontró la copia FBX.');const buffer=await response.arrayBuffer();$('retarget-enabled').checked=true;await importAnimationFile(new File([buffer],item.name+'.fbx'));}catch(e){status(e.message,true)}finally{update();load.textContent='Traer animación seleccionada';info.textContent=pendingRetarget?'Asistente abierto: CORRESPONDENCIAS DE HUESOS.':$('status').textContent}};
 section.append(title,note,refresh,select,info,load);$('panel-model').append(section);
}



// Non-destructive correction of the selected raw clip.
{
 const section=document.createElement('section');section.id='arm-clearance-panel';
 const title=document.createElement('h2');title.textContent='Separación de brazos y torso';
 const note=document.createElement('p');note.className='hint';note.textContent='Experimental. Crea una copia del clip activo usando un torso aproximado; no detecta la ropa ni garantiza eliminar todos los cruces. No incluye los cambios de pose o composición.';
 const radius=document.createElement('input');radius.id='arm-clearance-radius';radius.type='number';radius.min='15';radius.max='80';radius.step='1';radius.value='42';
 const label=document.createElement('label');label.textContent='Radio del torso (% del ancho de hombros)';label.append(radius);
 const strength=document.createElement('input');strength.id='arm-clearance-strength';strength.type='number';strength.min='0';strength.max='100';strength.value='100';
 const intensity=document.createElement('label');intensity.textContent='Intensidad (%)';intensity.append(strength);
 const pairButton=document.createElement('button');pairButton.id='arm-clearance-pair-create';pairButton.textContent='Separar ambos brazos entre sí';
 const pairNote=document.createElement('p');pairNote.className='hint';pairNote.textContent='Entre brazos: experimental, puede producir movimientos extraños en los codos. Cada botón crea una copia independiente del clip seleccionado.';
 const button=document.createElement('button');button.id='arm-clearance-create';button.textContent='Separar brazos y manos del cuerpo';
 const report=document.createElement('p');report.className='hint';report.setAttribute('aria-live','polite');
 const createClearance=betweenArms=>{try{
  if(!bindings||!clips.length)throw Error('Cargá un personaje y seleccioná una animación.');
  if(extraClips.length>=100)throw Error('Hasta 100 animaciones adicionales.');
  const source=clips[Number($('clips').value)||0];
  const result=correctArmClearance(source,bindings,{radiusRatio:Number(radius.value)/100,strength:Number(strength.value)/100,betweenArms,againstTorso:!betweenArms});
  const r=result.clearanceReport;
  if(!r.correctedSamples&&!r.armPairCorrected){report.textContent='No se encontró una mejora con este volumen. No se creó una copia. Ajustá el radio o revisá el movimiento con IK.';return;}
  result.name=uniqueClipName(result.name.slice(0,120),clips.map(c=>c.name));const index=clips.length;
  extraClips.push(result);clips.push(result);refreshClips(index);choose();playing=false;playUI();
  $('stats').textContent=$('stats').textContent.replace(/\d+ animaciones$/,clips.length+' animaciones');
  report.textContent=(betweenArms?r.armPairCorrected+' instantes mejorados entre brazos; '+r.armPairResidual+' con cruce aproximado restante.':r.correctedSamples+' muestras mejoradas contra el cuerpo; '+r.residualSamples+' con penetración aproximada restante.')+' La malla y la ropa NO se comprobaron. Revisá el movimiento y guardá el proyecto.';
  status('Copia con separación seleccionada. '+report.textContent);
 }catch(e){report.textContent=e.message;status(e.message,true)}};
 button.onclick=()=>createClearance(false);pairButton.onclick=()=>createClearance(true);
 section.append(title,note,label,intensity,button,pairNote,pairButton,report);$('clips').insertAdjacentElement('afterend',section);
}

function syncPoseGizmo(){
 if(!poseGizmo)return;
 const allowed=$('pose-rotate-viewport').checked&&!playing&&clips.length&&$('pick-mode').value==='bones'&&!Object.values(composition.ik||{}).some(c=>c.enabled);
 poseGizmo.attach(allowed?bindings?.nodes.get($('pose-bone').value):null);
}
{
 const toggle=document.createElement('input');toggle.type='checkbox';toggle.id='pose-rotate-viewport';
 const label=document.createElement('label');label.className='check';label.append(toggle,document.createTextNode('Girar hueso en el visor y guardar clave al soltar'));
 const note=document.createElement('p');note.className='hint';note.textContent='Pausá, elegí un hueso y arrastrá un aro de color. Esc cancela; Deshacer revierte el giro. La primera corrección agrega claves neutras a ±0,2 s para limitar el cambio. Con claves existentes se respetan sus transiciones. Desactivá IK para editar rotaciones.';
 $('pose-bone').insertAdjacentElement('afterend',note);$('pose-bone').insertAdjacentElement('afterend',label);
 toggle.onchange=()=>{if(toggle.checked&&Object.values(composition.ik||{}).some(c=>c.enabled)){toggle.checked=false;status('Desactivá los objetivos IK antes de girar huesos en el visor.',true);return;}playing=false;playUI();$('pick-mode').value=toggle.checked?'bones':'navigate';$('ik-drag').checked=false;syncIKGizmo();syncPoseGizmo();};
 poseGizmo=createPoseGizmo({camera,canvas:renderer.domElement,scene,orbit:controls,
  onStart(node){playing=false;playUI();status('Girando '+node.name+' · soltar guarda una clave · Esc cancela.');return {ticket:request,index:Number($('clips').value),time:t,keys:structuredClone(composition.poseKeys?.[node.name]||[])};},
  onCommit({node,start,context},desired){
   if(context.ticket!==request||context.index!==Number($('clips').value)||Math.abs(t-context.time)>1e-6)throw Error('Cambió el clip o el tiempo; giro cancelado.');
   const records=structuredClone(composition.poseKeys||{}),keys=records[node.name]||[],time=Math.fround(context.time);
   const angles=draggedPoseAngles(start,desired,context.keys,time),key={time,angles,mode:'smooth'};
   if(!keys.length){if(time>0)keys.push({time:Math.fround(Math.max(0,time-.2)),angles:[0,0,0],mode:'smooth'});if(time<Math.fround(duration))keys.push({time:Math.fround(Math.min(duration,time+.2)),angles:[0,0,0],mode:'smooth'});}
   const existing=keys.findIndex(k=>Math.fround(k.time)===time);if(existing>=0){key.mode=keys[existing].mode||'linear';keys[existing]=key;}else keys.push(key);
   keys.sort((a,b)=>a.time-b.time);records[node.name]=keys;changePoseKeys(records);
   $('pose-key-list').value=String(keys.findIndex(k=>Math.fround(k.time)===time));$('pose-key-mode').value=key.mode;
   $('pose-key-time').value=time;['x','y','z'].forEach((axis,i)=>$('pose-key-'+axis).value=angles[i]);
   status('Clave de '+node.name+' guardada en '+time.toFixed(3)+' s. Deshacer disponible. Guardá el proyecto para conservarla.');
  },
  onCancel(){evaluate();status('Giro cancelado.');},onError(error){evaluate();status(error.message,true);}
 });
}
