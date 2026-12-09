import {AnimationClip,Bone,Group,QuaternionKeyframeTrack,VectorKeyframeTrack} from 'three';
// Original deterministic fixture: half-size rest skeleton, no proprietary assets.
export function makeProportionDemo(bindings){
 const scene=new Group();scene.name='ProportionSource';const bones=new Map();
 bindings.root.traverse(node=>{if(!node.isBone)return;if(!node.name||bindings.nodes.get(node.name)!==node)throw Error('La prueba requiere nombres de huesos únicos.');const bone=new Bone();bone.name=node.name;for(const key of ['position','quaternion','scale']){const rest=bindings.rest.get(node.name+'.'+key);if(!rest)throw Error('Falta la pose de reposo.');bone[key].fromArray(rest)}bone.position.multiplyScalar(.5);bones.set(node,bone);});
 // Preserve non-bone ancestors too, so rest orientations and units stay comparable.
 const copies=new Map();bindings.root.traverse(node=>{const copy=bones.get(node)||new Group();if(!bones.has(node)){copy.name=node.name;for(const key of ['position','quaternion','scale'])copy[key].fromArray(bindings.rest.get(node.name+'.'+key)||node[key].toArray());copy.position.multiplyScalar(.5)}copies.set(node,copy);(copies.get(node.parent)||scene).add(copy)});
 const root=[...bones].find(([node])=>{for(let p=node.parent;p;p=p.parent)if(p.isBone)return false;return true})?.[1];if(!root||bones.size<2)throw Error('La prueba requiere un personaje con al menos dos huesos.');
 const p=root.position.toArray(),q=root.quaternion.toArray();const clip=new AnimationClip('Recorrido propio · mitad de tamaño',2,[new VectorKeyframeTrack(root.name+'.position',[0,1,2],[...p,p[0]+.25,p[1],p[2],...p]),new QuaternionKeyframeTrack(root.name+'.quaternion',[0,2],[...q,...q])]);
 return {scene,animations:[clip],translationBone:root.name};
}
