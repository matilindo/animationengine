import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {AnimationMixer,Vector3} from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {convertFBXCharacter} from './fbx-character.js';
globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.()})}};
const buffer=name=>{const b=readFileSync(new URL('./public/'+name,import.meta.url));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
test('Personaje FBX conserva malla, esqueleto, pesos y animación al convertirse en GLB',async()=>{const result=await convertFBXCharacter(buffer('personaje-propio.fbx'));assert.equal(result.meshes,1);assert.equal(result.bones,1);assert.equal(result.animations,1);const gltf=await new GLTFLoader().parseAsync(result.buffer,'');let mesh;gltf.scene.traverse(n=>{if(n.isSkinnedMesh)mesh=n});assert.ok(mesh);assert.equal(mesh.skeleton.bones[0].name,'SourceRoot');assert.equal(mesh.geometry.attributes.skinWeight.getX(1),1);const mixer=new AnimationMixer(gltf.scene);mixer.clipAction(gltf.animations[0]).play();mixer.setTime(1);gltf.scene.updateMatrixWorld(true);const v=mesh.applyBoneTransform(1,new Vector3().fromBufferAttribute(mesh.geometry.attributes.position,1));assert.ok(Math.abs(v.x-Math.cos(Math.PI/6))<1e-5);assert.ok(Math.abs(v.z+.5)<1e-5)});
test('FBX de solo animación informa el flujo correcto',async()=>{await assert.rejects(convertFBXCharacter(buffer('adaptacion-propia.fbx')),/no contiene mallas/);await assert.rejects(convertFBXCharacter(new ArrayBuffer(2)),/vacío/)});

test('Personaje FBX en pose fija se importa sin exigir una animación',async()=>{
 const source=readFileSync(new URL('./public/personaje-propio.fbx',import.meta.url),'utf8').replaceAll('KeyTime: *3','KeyTime: *1').replaceAll('0,46186158000,92372316000','0').replaceAll('KeyValueFloat: *3','KeyValueFloat: *1').replaceAll('a: 0,30,60','a: 0').replace(/(KeyValueFloat: \*1\s*\{\s*a:) 0,0,0/g,'$1 0');
 const data=new TextEncoder().encode(source);const result=await convertFBXCharacter(data.buffer);
 assert.equal(result.meshes,1);assert.equal(result.bones,1);assert.equal(result.animations,0);assert.equal(result.omittedAnimations,1);
 const gltf=await new GLTFLoader().parseAsync(result.buffer,'');assert.equal(gltf.animations.length,0);let mesh;gltf.scene.traverse(n=>{if(n.isSkinnedMesh)mesh=n});assert.ok(mesh);assert.equal(mesh.geometry.attributes.skinWeight.getX(1),1);
});

