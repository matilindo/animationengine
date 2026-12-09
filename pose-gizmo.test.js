import test from 'node:test';import assert from 'node:assert/strict';
import {Quaternion,Euler} from 'three';
import {draggedPoseAngles} from './pose-gizmo.js';
import {poseKeyRotation} from './pose-keys.js';
const q=(a,b,c)=>new Quaternion().setFromEuler(new Euler(a,b,c));
const fromAngles=a=>q(...a.map(x=>x*Math.PI/180));
test('Viewport rotation converts desired local pose into additive key',()=>{
 const base=q(.6,-.4,.3),desired=base.clone().multiply(q(.2,.3,-.1));
 const key=draggedPoseAngles(base,desired,[],1);
 assert.ok(base.clone().multiply(fromAngles(key)).angleTo(desired)<1e-7);
});
test('Viewport edit preserves animated base and existing interpolated correction',()=>{
 const base=q(.5,.3,-.8),keys=[{time:0,angles:[10,20,30],mode:'smooth'},{time:2,angles:[-20,15,40]}];
 const start=base.clone().multiply(poseKeyRotation(keys,1)),desired=start.clone().multiply(q(-.2,.1,.6));
 const key=draggedPoseAngles(start,desired,keys,1);
 assert.ok(base.clone().multiply(fromAngles(key)).angleTo(desired)<1e-7);
 assert.ok(key.every(x=>Number.isFinite(x)&&Math.abs(x)<=180));
});
