import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {sceneBindings} from './animation-tools.js';
import {capsulePush,correctArmClearance} from './arm-clearance.js';
async function fixture(){const b=readFileSync(new URL('./public/modelo-propio.glb',import.meta.url));return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');}
test('Capsule projection is zero outside, finite on center, and reaches surface',()=>{
 const a=new Vector3(0,0,0),b=new Vector3(0,2,0),side=new Vector3(1,0,0);
 assert.equal(capsulePush(new Vector3(2,1,0),a,b,1,side).length(),0);
 assert.deepEqual(capsulePush(new Vector3(0,1,0),a,b,1,side).toArray(),[1,0,0]);
 const p=new Vector3(.2,1,0);assert.ok(Math.abs(p.add(capsulePush(p,a,b,1,side)).x-1)<1e-9);
});
test('Clearance keeps source and scene intact; finite samples, non-arm tracks unchanged',async()=>{
 const {scene,animations}=await fixture(),clip=animations[0],bindings=sceneBindings(scene),original=JSON.stringify(clip.toJSON()),pose=JSON.stringify(scene.toJSON());
 const result=correctArmClearance(clip,bindings);
 assert.equal(JSON.stringify(clip.toJSON()),original);assert.equal(JSON.stringify(scene.toJSON()),pose);
 assert.ok(result.tracks.every(t=>Array.from(t.values).every(Number.isFinite)));
 assert.ok(result.clearanceReport.afterMax<=result.clearanceReport.beforeMax+1e-7);
 for(const track of clip.tracks.filter(t=>!/^(upperarm|lowerarm|hand)_[lr]\.quaternion$/.test(t.name)))assert.deepEqual(result.tracks.find(t=>t.name===track.name).values,track.values);
 assert.throws(()=>correctArmClearance(clip,bindings,{radiusRatio:NaN}));
 assert.equal(correctArmClearance(clip,bindings,{strength:0}).clearanceReport.correctedSamples,0);
});
import {Bone,Group,AnimationClip,QuaternionKeyframeTrack} from 'three';
test('Detects fingers inside torso even with wrist and forearm outside',()=>{
 const root=new Group();const add=(name,parent,p)=>{const n=new Bone();n.name=name;n.position.fromArray(p);parent.add(n);return n;};
 const hips=add('hips',root,[0,0,0]);add('chest',hips,[0,1,0]);
 for(const [side,sign] of [['l',1],['r',-1]]){
  const a=add('upperarm_'+side,hips,[sign,1,0]);const b=add('lowerarm_'+side,a,[sign*.3,0,.5]);const h=add('hand_'+side,b,[-sign*.2,0,-.5]);
  add('index1_'+side,h,[-sign*.6,0,0]);
 }
 const map=sceneBindings(root),clip=new AnimationClip('test',1,[new QuaternionKeyframeTrack('hips.quaternion',[0,1],[0,0,0,1,0,0,0,1])]);
 const result=correctArmClearance(clip,map);
 assert.equal(result.clearanceReport.handSegments,2);
 assert.ok(result.clearanceReport.beforeMax>.3);
 assert.ok(result.clearanceReport.correctedSamples>0);
 assert.ok(result.clearanceReport.afterMax<result.clearanceReport.beforeMax);
 for(const side of ['l','r'])assert.equal(map.nodes.get('index1_'+side).position.x,side==='l'?-.6:.6);
});
import {segmentContact} from './arm-contact.js';
test('Inter-arm capsule contact handles crossing, parallel, separated and degenerate segments',()=>{
 const v=(x,y,z)=>new Vector3(x,y,z),f=v(0,0,1);
 assert.ok(Math.abs(segmentContact(v(-1,0,0),v(1,0,0),v(0,-1,0),v(0,1,0),.2,f).length()-.2)<1e-9);
 assert.equal(segmentContact(v(-1,0,0),v(1,0,0),v(-1,2,0),v(1,2,0),.2,f).length(),0);
 assert.ok(segmentContact(v(0,0,0),v(1,0,0),v(0,.1,0),v(1,.1,0),.2,f).y<0);
 assert.deepEqual(segmentContact(v(0,0,0),v(0,0,0),v(0,0,0),v(0,0,0),.2,f).toArray(),[0,0,.2]);
});
test('Inter-arm pass never increases sampled pair depth; zero influence makes no corrections',async()=>{
 const {scene,animations}=await fixture(),map=sceneBindings(scene);
 const result=correctArmClearance(animations[0],map);
 assert.ok(result.clearanceReport.armPairSamples.every(s=>s.after<=s.before+1e-8));
 const zero=correctArmClearance(animations[0],map,{strength:0});assert.equal(zero.clearanceReport.armPairCorrected,0);
});
test('Body and inter-arm corrections can be selected independently',async()=>{
 const {scene,animations}=await fixture(),map=sceneBindings(scene);
 const body=correctArmClearance(animations[0],map,{betweenArms:false});
 assert.equal(body.clearanceReport.armPairSamples.length,0);
 assert.match(body.name,/separación del cuerpo$/);
 const pair=correctArmClearance(animations[0],map,{againstTorso:false});
 assert.equal(pair.clearanceReport.correctedSamples,0);
 assert.match(pair.name,/separación entre brazos$/);
});
