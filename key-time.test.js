import test from 'node:test';
import assert from 'node:assert/strict';
import {shiftKeyTimes,retimeKeys} from './key-time.js';
const config={enabled:false,start:.2,pose:{head:[0,0,1]},poseKeys:{head:[{time:.5,angles:[0,0,0],mode:'smooth'},{time:1,angles:[0,30,0]}]},ik:{arm_l:{enabled:true,target:[0,0,0],pole:[0,1,0],keys:[{time:.5,target:[1,2,3],weight:.4,pole:[1,0,0]}]}}};
test('Desplaza pose e IK juntos sin cambiar valores, capas ni original',()=>{const before=structuredClone(config),r=shiftKeyTimes(config,.25,2);assert.equal(r.count,3);assert.equal(r.composition.poseKeys.head[0].time,.75);assert.equal(r.composition.ik.arm_l.keys[0].time,.75);assert.deepEqual(r.composition.ik.arm_l.keys[0].target,[1,2,3]);assert.equal(r.composition.start,.2);assert.equal(r.composition.poseKeys.head[0].mode,'smooth');assert.deepEqual(config,before)});
test('Desplazamiento negativo admite frontera exacta y rechaza pérdida de claves',()=>{assert.equal(shiftKeyTimes(config,-.5,2).composition.poseKeys.head[0].time,0);for(const offset of [-.51,1.1,NaN,Infinity])assert.throws(()=>shiftKeyTimes(config,offset,2));assert.equal(config.poseKeys.head[0].time,.5)});
test('Rechaza ausencia de claves y colisión Float32 al desplazar',()=>{assert.throws(()=>shiftKeyTimes({},1,2));const c={poseKeys:{head:[{time:0},{time:1e-8}]}};assert.throws(()=>shiftKeyTimes(c,1,2))});


test('Escala alrededor del punto fijo antes de desplazar',()=>{const r=retimeKeys(config,.25,3,2,.5);assert.deepEqual(r.composition.poseKeys.head.map(k=>k.time),[.75,1.75]);assert.equal(r.composition.ik.arm_l.keys[0].time,.75);assert.deepEqual(r.composition.ik.arm_l.keys[0].pole,[1,0,0]);assert.equal(r.composition.ik.arm_l.keys[0].weight,.4);assert.equal(r.composition.start,.2)});
test('Comprime tiempos sin cambiar orden y revierte con factor inverso',()=>{const fast=retimeKeys(config,0,2,.5,0).composition;assert.deepEqual(fast.poseKeys.head.map(k=>k.time),[.25,.5]);assert.deepEqual(retimeKeys(fast,0,2,2,0).composition,config)});
test('Rechaza factores y puntos fijos inválidos o resultados fuera de rango',()=>{for(const factor of [0,-1,.09,11,Infinity,NaN])assert.throws(()=>retimeKeys(config,0,2,factor,0));for(const anchor of [-1,3,NaN])assert.throws(()=>retimeKeys(config,0,2,1,anchor));assert.throws(()=>retimeKeys(config,0,2,4,0));assert.equal(config.poseKeys.head[1].time,1)});
import {poseKeyRotation} from './pose-keys.js';
import {ikTargetAt,ikWeightAt,ikPoleAt} from './ik.js';
test('Retime conserva curvas de pose, objetivo, influencia y dirección al tiempo equivalente',()=>{
 const source=structuredClone(config);source.ik.arm_l.keys.push({time:1,target:[3,1,2],weight:.9,pole:[0,1,0]});source.ik.arm_l.keys[0].mode='smooth';
 const next=retimeKeys(source,.1,3,2,0).composition;
 for(let i=0;i<=20;i++){const time=.5+i/40,mapped=time*2+.1;assert.ok(poseKeyRotation(source.poseKeys.head,time).angleTo(poseKeyRotation(next.poseKeys.head,mapped))<1e-7);for(const evaluate of [ikTargetAt,ikPoleAt]){const a=evaluate(source.ik.arm_l,time),b=evaluate(next.ik.arm_l,mapped);a.forEach((v,j)=>assert.ok(Math.abs(v-b[j])<1e-12))}assert.ok(Math.abs(ikWeightAt(source.ik.arm_l,time)-ikWeightAt(next.ik.arm_l,mapped))<1e-12)}
});
