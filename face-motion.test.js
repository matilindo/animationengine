import test from 'node:test';
import assert from 'node:assert/strict';
import {AnimationMixer} from 'three';
import {validateFaceTake,sampleFace,faceBindings,applyFace,faceAnimation,FACE_NAMES,separateFacialAnimation} from './face-motion.js';
import {makeFaceDemo} from './face-demo.js';

const take=()=>({version:1,names:['jawOpen','eyeBlinkLeft'],frames:[[0,0,1],[1,1,0]]});
test('facial takes interpolate coefficients and hold the last expression after their range',()=>{
 const t=validateFaceTake(take());assert.deepEqual(sampleFace(t,.25),{jawOpen:.25,eyeBlinkLeft:.75});assert.deepEqual(sampleFace(t,1),{jawOpen:1,eyeBlinkLeft:0});assert.deepEqual(sampleFace(t,1.01),{jawOpen:1,eyeBlinkLeft:0});assert.deepEqual(sampleFace(t,-1),{});
});
test('facial validation rejects malformed or unbounded recordings',()=>{
 for(const mutate of [t=>t.frames[1][0]=0,t=>t.frames[1][0]=61,t=>t.frames[1][1]=NaN,t=>t.frames[1][1]=2,t=>t.names[0]='__proto__',t=>t.names[0]='eyeBlinkLeft',t=>t.frames[0][0]=.1,t=>t.frames.pop()]){const t=take();mutate(t);assert.throws(()=>validateFaceTake(t));}
 assert.equal(FACE_NAMES.length,51);assert.equal(validateFaceTake(undefined),null);
});
test('procedural demo accepts expressions on all matching meshes and restores rest',()=>{
 const {root}=makeFaceDemo(),bindings=faceBindings(root);for(const name of ['jawOpen','eyeBlinkLeft','eyeBlinkRight','mouthSmileLeft','mouthFrownRight','mouthPucker','eyeLookUpLeft','browInnerUp'])assert.ok(bindings.some(b=>b.name===name));
 applyFace(bindings,{eyeBlinkLeft:1});assert.ok(bindings.filter(b=>b.name==='eyeBlinkLeft').length>=2);
 for(const b of bindings.filter(b=>b.name==='eyeBlinkLeft'))assert.equal(b.node.morphTargetInfluences[b.index],1);
 applyFace(bindings,{});assert.ok(bindings.every(b=>b.node.morphTargetInfluences[b.index]===0));
});
test('facial export produces playable scalar morph tracks without replacing body tracks',()=>{
 const {root,clip}=makeFaceDemo(),facial=faceAnimation(root,take());assert.equal(facial.tracks.length,faceBindings(root).filter(b=>take().names.includes(b.name)).length);assert.equal(clip.tracks.length,1);
 const mixer=new AnimationMixer(root);mixer.clipAction(facial).play();mixer.setTime(.5);
 for(const b of faceBindings(root).filter(b=>take().names.includes(b.name)))assert.equal(b.node.morphTargetInfluences[b.index],.5);
});
test('facial GLB round trip preserves expressions and a body timeline',async()=>{
 const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js'),{GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.();});}};
 const {root,clip}=makeFaceDemo();clip.tracks.push(...faceAnimation(root,take()).tracks);
 const buffer=await new GLTFExporter().parseAsync(root,{binary:true,animations:[clip]});
 const reopened=separateFacialAnimation(await new GLTFLoader().parseAsync(buffer,''));
 assert.equal(reopened.animations.length,1);assert.equal(reopened.animations[0].tracks.length,1);assert.equal(reopened.animations[0].duration,60);
 assert.equal(reopened.faceTake.frames.at(-1)[0],1);assert.equal(sampleFace(reopened.faceTake,.5).jawOpen,.5);
 assert.equal(faceBindings(reopened.scene).length,faceBindings(root).length);
});
test('human demo has finite unique geometry and additive blink/squint do not invert the eyes',()=>{
 const {root}=makeFaceDemo(),names=new Set();
 root.traverse(n=>{if(!n.isMesh)return;assert.ok(!names.has(n.name));names.add(n.name);for(const attr of [n.geometry.attributes.position,...n.geometry.morphAttributes.position])assert.ok([...attr.array].every(Number.isFinite));});
 const eye=root.getObjectByName('OjoLeft'),g=eye.geometry,base=g.attributes.position,blink=g.morphAttributes.position[eye.morphTargetDictionary.eyeBlinkLeft],squint=g.morphAttributes.position[eye.morphTargetDictionary.eyeSquintLeft];
 for(let i=0;i<base.count;i++)if(base.getY(i)>.01)assert.ok(blink.getY(i)+squint.getY(i)-base.getY(i)>0);
});
