import {Quaternion,Vector3} from 'three';
// Skin inverse matrices describe the actual bind pose; FBX node transforms may
// instead contain an arbitrary animated frame. Never call skeleton.pose() here.
export function bindWorldRotations(root){
 const result=new Map();
 root.traverse(mesh=>{if(!mesh.isSkinnedMesh)return;
  mesh.skeleton.bones.forEach((bone,i)=>{
   const inverse=mesh.skeleton.boneInverses[i];if(!inverse||!Number.isFinite(inverse.determinant())||Math.abs(inverse.determinant())<1e-20)throw Error('Pose de enlace inválida.');
   const matrix=inverse.clone().invert(),p=new Vector3(),q=new Quaternion(),s=new Vector3();matrix.decompose(p,q,s);
   if(s.toArray().some(v=>!Number.isFinite(v)||v<=0)||Math.max(...s.toArray())/Math.min(...s.toArray())>1.001)throw Error('Pose de enlace requiere escalas uniformes.');
   q.normalize();const previous=result.get(bone);if(previous&&previous.angleTo(q)>.001)throw Error('Mallas con poses de enlace contradictorias.');result.set(bone,q);
  });
 });return result;
}
