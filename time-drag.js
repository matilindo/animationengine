// A drag previews only; release commits once. Cancellation never commits.
export function bindTimeDrag(button,{time,duration,width,onStart,onPreview,onCommit,onCancel}){
 let drag=null,suppress=false;
 const restore=()=>{if(!drag)return;const id=drag.id;drag=null;suppress=true;if(button.hasPointerCapture(id))button.releasePointerCapture(id);onCancel()};
 button.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();button.focus();drag={id:e.pointerId,x:e.clientX,width:Math.max(1,width()),next:time,moved:false};suppress=false;button.setPointerCapture(e.pointerId);onStart()};
 button.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;drag.moved ||= Math.abs(e.clientX-drag.x)>3;drag.next=Math.max(0,Math.min(duration,time+(e.clientX-drag.x)/drag.width*duration));if(drag.moved)onPreview(drag.next)};
 button.onpointerup=e=>{if(!drag||drag.id!==e.pointerId)return;const current=drag;drag=null;suppress=current.moved;if(button.hasPointerCapture(e.pointerId))button.releasePointerCapture(e.pointerId);if(current.moved)onCommit(current.next)};
 button.onpointercancel=restore;button.onlostpointercapture=restore;
 button.addEventListener('keydown',e=>{if(e.key==='Escape'&&drag){e.preventDefault();restore()}});
 return {consumeClick(){const result=suppress;suppress=false;return result}};
}
