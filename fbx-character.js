import {MeshStandardMaterial} from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {parseFBXCharacter} from './fbx-textures.js';
import {portableClip,sceneBindings} from './animation-tools.js';

export async function convertFBXCharacter(buffer){
 const {root,images}=await parseFBXCharacter(buffer);let meshes=0,bones=0,vertices=0,omittedTextures=images.omitted;
 try{
  root.traverse(node=>{if(node.isBone)bones++;if(!node.isMesh)return;meshes++;const p=node.geometry?.attributes.position;if(!p)throw Error('Malla FBX sin posiciones.');vertices+=p.count;if(vertices>1000000)throw Error('Hasta un millón de vértices por personaje FBX.');for(let i=0;i<p.array.length;i++)if(!Number.isFinite(p.array[i]))throw Error('Geometría FBX inválida.');
   const convert=old=>{
    const material=new MeshStandardMaterial({color:old.color?.clone(),opacity:old.opacity,transparent:old.transparent,side:old.side,vertexColors:old.vertexColors,roughness:1,metalness:0});if(old.emissive)material.emissive.copy(old.emissive);for(const key of ['map','normalMap','emissiveMap','aoMap'])if(old[key]?.image)material[key]=old[key];if(old.normalScale)material.normalScale.copy(old.normalScale);material.name=old.name;old.dispose();return material};node.material=Array.isArray(node.material)?node.material.map(convert):convert(node.material);
  });
  if(!meshes)throw Error('Este FBX no contiene mallas. Usá Importar animación para un archivo de solo movimiento.');
  const bindings=sceneBindings(root),emptyClips=root.animations.filter(clip=>clip.duration===0||!clip.tracks.length),animations=root.animations.filter(clip=>!emptyClips.includes(clip)).map(clip=>portableClip(clip,bindings));
  const glb=await new GLTFExporter().parseAsync(root,{binary:true,animations,onlyVisible:false,trs:true});
  return {buffer:glb,meshes,bones,animations:animations.length,omittedTextures,omittedAnimations:emptyClips.length};
 }finally{images.dispose();root.traverse(node=>{node.geometry?.dispose();node.skeleton?.dispose();for(const material of Array.isArray(node.material)?node.material:node.material?[node.material]:[])material.dispose()})}
}

