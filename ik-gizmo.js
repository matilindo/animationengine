import {TransformControls} from 'three/addons/controls/TransformControls.js';

// One drag is one edit. The helper only moves a scene marker until release.
export function createIKGizmo({camera,canvas,scene,orbit,onStart,onPreview,onCommit,onCancel,onError}){
  const control=new TransformControls(camera,canvas);
  control.setMode('translate');control.setSpace('world');control.setSize(.8);
  scene.add(control.getHelper());
  let transaction=null;
  control.addEventListener('dragging-changed',event=>{orbit.enabled=!event.value});
  control.addEventListener('mouseDown',()=>{
    if(!control.object)return;
    transaction={object:control.object,start:control.object.position.clone(),cancelled:false};
    onStart();
  });
  control.addEventListener('objectChange',()=>{
    if(transaction&&!transaction.cancelled)onPreview(control.object.position.toArray());
  });
  function finish(cancel=false){
    const current=transaction;if(!current)return;
    transaction=null;
    const target=current.object.position.toArray();
    if(cancel||current.cancelled){current.object.position.copy(current.start);onCancel();return}
    if(current.object.position.distanceToSquared(current.start)<1e-16){onCancel();return}
    try{onCommit(target)}catch(error){current.object.position.copy(current.start);onError(error)}
  }
  control.addEventListener('mouseUp',()=>finish());
  canvas.addEventListener('pointercancel',()=>{finish(true);control.dragging=false;orbit.enabled=true});
  window.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&transaction){event.preventDefault();transaction.cancelled=true;control.reset();transaction.object.position.copy(transaction.start);onCancel()}
  });
  return {
    attach(object){if(transaction)return;if(object)control.attach(object);else control.detach()},
    get dragging(){return !!transaction}
  };
}

