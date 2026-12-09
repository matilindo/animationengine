import {Euler,Quaternion} from 'three';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {poseKeyRotation} from './pose-keys.js';

export function draggedPoseAngles(start,desired,keys,time){
 const previous=keys?.length?poseKeyRotation(keys,time):new Quaternion();
 const q=previous.multiply(start.clone().invert()).multiply(desired).normalize();
 const e=new Euler().setFromQuaternion(q,'XYZ');
 return [e.x,e.y,e.z].map(v=>v*180/Math.PI);
}

export function createPoseGizmo({camera,canvas,scene,orbit,onStart,onCommit,onCancel,onError}){
 const control=new TransformControls(camera,canvas);control.setMode('rotate');control.setSpace('local');control.setSize(.85);
 scene.add(control.getHelper());let transaction=null;
 function cancel(){if(!transaction)return;const old=transaction;transaction=null;old.node.quaternion.copy(old.start);old.node.updateWorldMatrix(false,true);control.dragging=false;orbit.enabled=true;onCancel();}
 control.addEventListener('dragging-changed',e=>{orbit.enabled=!e.value});
 control.addEventListener('mouseDown',()=>{
  if(!control.object)return;
  try{transaction={node:control.object,start:control.object.quaternion.clone(),context:onStart(control.object)};}
  catch(error){control.dragging=false;orbit.enabled=true;onError(error);}
 });
 control.addEventListener('mouseUp',()=>{
  const old=transaction;if(!old)return;transaction=null;orbit.enabled=true;
  if(old.start.angleTo(old.node.quaternion)<1e-7){onCancel();return;}
  const desired=old.node.quaternion.clone();old.node.quaternion.copy(old.start);
  try{onCommit(old,desired);}catch(error){onError(error);}
 });
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&transaction){e.preventDefault();cancel();}});
 canvas.addEventListener('pointercancel',cancel);window.addEventListener('blur',cancel);
 return {get dragging(){return !!transaction;},attach(node){if(transaction)return;if(node){if(control.object!==node)control.attach(node);}else control.detach();},cancel};
}
