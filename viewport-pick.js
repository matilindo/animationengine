import {Vector3,Points,BufferGeometry,Float32BufferAttribute,PointsMaterial} from 'three';
export function nearestProjected(candidates,camera,width,height,x,y,radius=14){
 let best=null,distance=radius*radius,depth=Infinity;
 for(const c of candidates){const p=c.position.clone().project(camera);if(p.z<-1||p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1)continue;const dx=(p.x+1)*width/2-x,dy=(1-p.y)*height/2-y,d=dx*dx+dy*dy;if(d<distance||(d===distance&&p.z<depth)){best=c;distance=d;depth=p.z}}
 return best;
}
export function createViewportPicker({scene,camera,canvas,mode,candidates,onSelect}){
 const geometry=new BufferGeometry(),material=new PointsMaterial({size:7,sizeAttenuation:false,vertexColors:true,depthTest:false,transparent:true,opacity:.9}),points=new Points(geometry,material);points.renderOrder=15;points.frustumCulled=false;scene.add(points);let down=null;
 canvas.addEventListener('pointerdown',e=>{if(e.button===0)down={x:e.clientX,y:e.clientY,id:e.pointerId}});
 canvas.addEventListener('pointercancel',()=>{down=null});
 canvas.addEventListener('pointerup',e=>{const start=down;down=null;if(!start||start.id!==e.pointerId||Math.hypot(e.clientX-start.x,e.clientY-start.y)>4||mode()==='navigate')return;const rect=canvas.getBoundingClientRect(),hit=nearestProjected(candidates(),camera,rect.width,rect.height,e.clientX-rect.left,e.clientY-rect.top);if(hit)onSelect(hit)});
 return {update(){const items=mode()==='bones'?candidates():[];points.visible=items.length>0;if(!items.length)return;let position=geometry.getAttribute('position'),color=geometry.getAttribute('color');if(position?.count!==items.length){position=new Float32BufferAttribute(new Float32Array(items.length*3),3);color=new Float32BufferAttribute(new Float32Array(items.length*3),3);geometry.setAttribute('position',position);geometry.setAttribute('color',color)}items.forEach((item,i)=>{position.setXYZ(i,item.position.x,item.position.y,item.position.z);color.setXYZ(i,item.selected?.65:1,item.selected?1:.7,item.selected?.35:.25)});position.needsUpdate=true;color.needsUpdate=true}};
}
