import {Matrix4,Quaternion,Vector3,VectorKeyframeTrack} from 'three';
import {targetOf} from './animation-tools.js';

function frames(bindings){
 const result=new Map();
 bindings.root.traverse(node=>{
  const read=key=>bindings.rest.get(node.name+'.'+key)||node[key].toArray();
  const matrix=new Matrix4().compose(new Vector3().fromArray(read('position')),new Quaternion().fromArray(read('quaternion')).normalize(),new Vector3().fromArray(read('scale')));
  if(result.has(node.parent))matrix.premultiply(result.get(node.parent));result.set(node,matrix);
 });return result;
}
function referencePosition(bindings,node,parentMatrix){
 let reference;
 bindings.root.traverse(mesh=>{if(!mesh.isSkinnedMesh)return;const i=mesh.skeleton.bones.indexOf(node);if(i<0)return;
  const inverse=mesh.skeleton.boneInverses[i];if(!inverse||Math.abs(inverse.determinant())<1e-20)throw Error('Pose de enlace inválida.');
  const p=new Vector3().setFromMatrixPosition(inverse.clone().invert()).applyMatrix4(parentMatrix.clone().invert());
  if(reference&&reference.distanceTo(p)>1e-4)throw Error('Posiciones de enlace contradictorias.');reference=p;
 });return reference||new Vector3().fromArray(bindings.rest.get(node.name+'.position'));
}
// The UI scale remains a local-unit ratio (including unit conversion). Rotate
// displacement through parent frames; never rotate the target's rest offset.
export function retargetTranslation(clip,from,to,mapping,bone,scale){
 const track=clip.tracks.find(t=>{const p=targetOf(t.name);return p.nodeName===bone&&p.propertyName==='position'});if(!track)return null;
 const source=from.nodes.get(bone),target=to.nodes.get(mapping[bone]);
 for(let parent=source.parent;parent;parent=parent.parent){if(parent.isBone||clip.tracks.some(t=>targetOf(t.name).nodeName===parent.name))throw Error('El desplazamiento mundial requiere una raíz con padres estáticos.');}
 for(let parent=target.parent;parent;parent=parent.parent)if(parent.isBone)throw Error('Elegí la raíz del personaje para transferir desplazamiento.');
 const a=frames(from).get(source.parent)||new Matrix4(),b=frames(to).get(target.parent)||new Matrix4();
 const qa=new Quaternion(),qb=new Quaternion(),p=new Vector3(),s=new Vector3();a.decompose(p,qa,s);b.decompose(p,qb,s);
 const rotation=qb.invert().multiply(qa),origin=referencePosition(from,source,a),destination=referencePosition(to,target,b),values=[];
 for(let i=0;i<track.values.length;i+=3)values.push(...new Vector3().fromArray(track.values,i).sub(origin).multiplyScalar(scale).applyQuaternion(rotation).add(destination).toArray());
 return new VectorKeyframeTrack(target.name+'.position',track.times.slice(),values,track.getInterpolation());
}
