import {AnimationMixer,Vector3,LoopOnce} from 'three';
import {sceneBindings,portableClip} from './animation-tools.js';
import {humanoidIKChains} from './skeleton-profiles.js';
import {bakeIK} from './ik.js';

// Secondary motion: damped spring targets, not a rigid-body ragdoll.
export function bakeArmDynamics(clip,root,{weight=.5,stiffness=80,damping=16,gravity=2,arms="both"}={}){
 if(!Number.isFinite(weight)||weight<0||weight>1||!Number.isFinite(stiffness)||stiffness<1||stiffness>200||!Number.isFinite(damping)||damping<1||damping>40)throw Error('Parámetros físicos inválidos.');
 if(!Number.isFinite(gravity)||gravity<0||gravity>10||!['both','left','right'].includes(arms))throw Error('Gravedad o selección de brazos inválida.');
 if(clip.duration>10)throw Error('La prueba física admite clips de hasta 10 segundos. Recortá primero el clip.');
 const copy=root.clone(true),bindings=sceneBindings(copy),source=portableClip(clip,bindings),chains=humanoidIKChains(bindings),states={},records={};
 copy.updateMatrixWorld(true);
 for(const id of (arms==='left'?['arm_l']:arms==='right'?['arm_r']:['arm_l','arm_r'])){if(!chains[id])continue;const [a,b,end]=chains[id].map(n=>bindings.nodes.get(n));const p=a.getWorldPosition(new Vector3()),m=b.getWorldPosition(new Vector3()),e=end.getWorldPosition(new Vector3());states[id]={a,b,end,length:p.distanceTo(m)+m.distanceTo(e),position:null,velocity:new Vector3()};records[id]={enabled:true,weight,target:e.toArray(),pole:[0,0,1],keys:[]}}
 if(!Object.keys(states).length)throw Error('No se reconocen brazos compatibles para la prueba física.');
 const mixer=new AnimationMixer(copy);const action=mixer.clipAction(source);action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();
 try{const samples=Math.ceil(clip.duration*30);
 for(let i=0;i<=samples;i++){const time=Math.min(i/30,clip.duration),previous=Math.min(Math.max(0,i-1)/30,clip.duration);mixer.setTime(time);copy.updateMatrixWorld(true);
 for(const [id,state] of Object.entries(states)){const target=state.end.getWorldPosition(new Vector3()),a=state.a.getWorldPosition(new Vector3()),b=state.b.getWorldPosition(new Vector3());
 if(!state.position)state.position=target.clone();
 const dt=(time-previous)/4;for(let step=0;step<4;step++){const force=target.clone().sub(state.position).multiplyScalar(stiffness).addScaledVector(state.velocity,-damping);force.y-=state.length*gravity;state.velocity.addScaledVector(force,dt);state.position.addScaledVector(state.velocity,dt)}
 const axis=target.clone().sub(a).normalize(),pole=b.sub(a);pole.addScaledVector(axis,-pole.dot(axis));if(pole.lengthSq()<1e-10){pole.set(0,0,1);pole.addScaledVector(axis,-pole.dot(axis));if(pole.lengthSq()<1e-10)pole.set(1,0,0)}
 records[id].keys.push({time,target:state.position.toArray(),pole:pole.normalize().toArray(),weight,mode:'linear'});
 }}
 const result=bakeIK(source,records,bindings);result.name=clip.name+' · dinámica de brazos';return result;
 }finally{mixer.stopAllAction();mixer.uncacheRoot(copy)}
}

