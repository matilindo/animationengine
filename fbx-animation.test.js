import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {Bone,AnimationClip} from 'three';import {parseFBXAnimation} from './fbx-animation.js';import {sceneBindings,portableClip,readExtraClips} from './animation-tools.js';
const text=readFileSync(new URL('./public/animacion-propia.fbx',import.meta.url),'utf8'),buffer=s=>new TextEncoder().encode(s).buffer;
test('FBX propio produce recorrido esperado y se guarda como clip portable',()=>{const root=parseFBXAnimation(buffer(text)),clip=root.animations[0],bone=new Bone();bone.name='root';const bindings=sceneBindings(bone);assert.equal(clip.duration,2);assert.equal(clip.tracks[0].name,'root.position');assert.deepEqual([...clip.tracks[0].values],[0,0,0,1,0,0,2,0,0]);const portable=portableClip(clip,bindings),restored=readExtraClips([AnimationClip.toJSON(portable)],bindings)[0];assert.deepEqual(restored.tracks[0].values,clip.tracks[0].values)});
test('FBX rechaza entrada inválida y compatibilidad requiere nombres reales',()=>{for(const input of [null,new ArrayBuffer(5),buffer('invalid '.repeat(30))])assert.throws(()=>parseFBXAnimation(input));const root=parseFBXAnimation(buffer(text)),bone=new Bone();bone.name='otro';assert.throws(()=>portableClip(root.animations[0],sceneBindings(bone)),/Nodo ausente/)});
test('FBX con textura externa se analiza sin DOM ni acceso a imagen',()=>{const external=text.replace('Objects:  {',`Objects:  {
	Video: 21, "Video::image", "Clip" {
		Filename: "https://example.invalid/image.png"
		RelativeFilename: "https://example.invalid/image.png"
	}
	Texture: 22, "Texture::image", "" {
		FileName: "https://example.invalid/image.png"
	}
`).replace('Connections:  {','Connections:  {\n\tC: "OO",21,22');const root=parseFBXAnimation(buffer(external));assert.equal(root.animations.length,1)});

test('Importar movimientos ignora clips vacíos pero no inventa duración para poses',async()=>{const {playableAnimations}=await import('./animation-tools.js');const root=parseFBXAnimation(buffer(text)),valid=root.animations[0];assert.deepEqual(playableAnimations([new AnimationClip('vacío',0,[]),valid]),[valid]);assert.throws(()=>playableAnimations([new AnimationClip('pose',0,valid.tracks)]),/pose fija/);assert.throws(()=>playableAnimations([]),/no contiene/)});

test('Auxiliares de piel FBX conservan jerarquía y movimiento sin nombres ambiguos',async()=>{
 const {nameFBXSkinHelpers}=await import('./fbx-skin-helpers.js');const {Vector3}=await import('three');
 const parent=new Bone(),helper=new Bone();parent.name=helper.name='Hips';parent.ID=helper.ID=42;parent.add(helper);
 assert.equal(nameFBXSkinHelpers(parent),1);assert.equal(parent.name,'Hips');assert.equal(helper.name,'Hips_skinHelper1');assert.equal(helper.parent,parent);
 parent.position.set(2,3,4);parent.updateMatrixWorld(true);assert.deepEqual(helper.getWorldPosition(new Vector3()).toArray(),[2,3,4]);assert.ok(sceneBindings(parent).nodes.get('Hips'));assert.equal(nameFBXSkinHelpers(parent),0);
});
test('Nombres duplicados genuinos no se resuelven arbitrariamente',async()=>{
 const {nameFBXSkinHelpers}=await import('./fbx-skin-helpers.js');const a=new Bone(),b=new Bone();a.name=b.name='Hips';a.ID=1;b.ID=2;a.add(b);assert.equal(nameFBXSkinHelpers(a),0);b.ID=1;b.position.x=1;assert.equal(nameFBXSkinHelpers(a),0);assert.equal(sceneBindings(a).nodes.get('Hips'),null);
});

test('Cadenas de auxiliares Mixamo múltiples mantienen referencias y un único nombre animable',async()=>{
 const {nameFBXSkinHelpers}=await import('./fbx-skin-helpers.js');const root=new Bone();root.name='mixamorig7Spine2';root.ID=42;
 const nodes=[root];for(let i=0;i<4;i++){const n=new Bone();n.name=root.name;n.ID=42;nodes.at(-1).add(n);nodes.push(n)}
 assert.equal(nameFBXSkinHelpers(root),4);assert.equal(sceneBindings(root).nodes.get('mixamorig7Spine2'),root);
 for(let i=1;i<nodes.length;i++)assert.equal(nodes[i].parent,nodes[i-1]);
 assert.equal(new Set(nodes.map(n=>n.name)).size,5);assert.equal(nameFBXSkinHelpers(root),0);
});
