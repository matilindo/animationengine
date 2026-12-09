import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {makeProject,validateProject} from './project.js';
const file=readFileSync(new URL('./public/modelo-propio.glb',import.meta.url));const buffer=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);const state={clip:0,time:1.2,speed:1.5,loop:true,bones:false,wire:false,grid:true,camera:[1,2,3],target:[0,1,0]};
test('Proyecto portable conserva bytes GLB y estado',()=>{const p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',state)));assert.deepEqual(new Uint8Array(validateProject(p)),new Uint8Array(buffer));assert.deepEqual(p.state,state)});
test('Rechaza versión incompatible antes de cargar',()=>{const p=makeProject(buffer,'propio.glb',state);p.version=99;assert.throws(()=>validateProject(p),/incompatible/)});
test('Rechaza estado no finito y contenido dañado',()=>{const p=makeProject(buffer,'propio.glb',{...state,camera:[null,2,3]});assert.throws(()=>validateProject(p),/dañado/);p.state=state;p.model='invalid!';assert.throws(()=>validateProject(p),/dañado/)})


test('Ediciones por clip sobreviven al proyecto portable',()=>{const state2={...state,title:'Recorte',edits:{0:{start:.5,end:1.5,speed:2,reverse:true}}};const p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',state2)));validateProject(p);assert.deepEqual(p.state.edits,state2.edits)});
test('Proyecto rechaza edición con velocidad cero',()=>{const p=makeProject(buffer,'propio.glb',{...state,edits:{0:{start:0,end:1,speed:0,reverse:false}}});assert.throws(()=>validateProject(p),/Ediciones/)})

test('La versión2 sigue abriendo proyectos versión1',()=>{const p=makeProject(buffer,'propio.glb',state);p.version=1;assert.equal(validateProject(p).byteLength,buffer.byteLength)});

test('Versiones 1 y 2 y capas temporizadas sobreviven al formato actual',()=>{const composition={enabled:true,layer:0,region:'upper',weight:1,mode:'hold',layers:[{layer:0,region:'head',weight:.5,mode:'loop',start:.5,length:1.5,fadeIn:.25,fadeOut:.5}]};const p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,composition})));assert.equal(p.version,20);validateProject(p);assert.deepEqual(p.state.composition,composition);for(const version of [1,2]){p.version=version;assert.equal(validateProject(p).byteLength,buffer.byteLength)}});

test('El proyecto conserva pose y admite versión 3',()=>{const pose={Head:[0,30,0]},p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,composition:{enabled:false,layer:0,region:'upper',weight:1,mode:'loop',pose}})));validateProject(p);assert.equal(p.version,20);assert.deepEqual(p.state.composition.pose,pose);p.version=3;assert.equal(validateProject(p).byteLength,buffer.byteLength)});

test('Proyecto formato 5 conserva claves y lee formato 4',()=>{const poseKeys={Head:[{time:0,angles:[0,0,0]},{time:1,angles:[0,60,0]}]},p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,composition:{poseKeys}})));validateProject(p);assert.deepEqual(p.state.composition.poseKeys,poseKeys);p.version=4;assert.equal(validateProject(p).byteLength,buffer.byteLength)});

test('Formato 6 conserva modos y sigue leyendo formato 5',()=>{const poseKeys={Head:[{time:0,angles:[0,0,0],mode:'smooth'},{time:1,angles:[0,60,0],mode:'step'}]},p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,composition:{poseKeys}})));assert.equal(p.version,20);validateProject(p);assert.deepEqual(p.state.composition.poseKeys,poseKeys);p.version=5;assert.equal(validateProject(p).byteLength,buffer.byteLength)});
test('Formato 7 conserva objetivos IK arrastrados y lee formato 6',()=>{const ik={arm_l:{enabled:true,target:[.21276411462636036,1.187526,.315789],pole:[0,0,1]}},p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,composition:{ik}})));validateProject(p);assert.equal(p.version,20);assert.deepEqual(p.state.composition.ik,ik);p.version=6;assert.equal(validateProject(p).byteLength,buffer.byteLength)});
test('Formato 8 conserva claves IK y lee formato 7',()=>{const ik={arm_l:{enabled:true,target:[1,1,0],pole:[0,0,1],keys:[{time:0,target:[1,1,0],mode:'smooth'},{time:1,target:[0,1,0],mode:'linear'}]}},p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,composition:{ik}})));validateProject(p);assert.equal(p.version,20);assert.deepEqual(p.state.composition.ik,ik);p.version=7;assert.equal(validateProject(p).byteLength,buffer.byteLength)});
test('Formato 9 conserva influencia IK y lee formato 8',()=>{const ik={arm_l:{enabled:true,target:[1,1,0],pole:[0,0,1],weight:.5}},p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,composition:{ik}})));validateProject(p);assert.equal(p.version,20);assert.equal(p.state.composition.ik.arm_l.weight,.5);p.version=8;assert.equal(validateProject(p).byteLength,buffer.byteLength)});
test('Formato 10 conserva influencia por clave y lee formato 9',()=>{const ik={arm_l:{enabled:true,target:[1,1,0],pole:[0,0,1],keys:[{time:0,target:[1,1,0],weight:0},{time:1,target:[1,1,0],weight:1}]}},p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,composition:{ik}})));validateProject(p);assert.equal(p.version,20);assert.deepEqual(p.state.composition.ik,ik);p.version=9;assert.equal(validateProject(p).byteLength,buffer.byteLength)});
test('Formato 11 conserva polo por clave y lee formato 10',()=>{const ik={arm_l:{enabled:true,target:[1,1,0],pole:[0,0,1],keys:[{time:0,target:[1,1,0],pole:[1,0,0]}]}},p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,composition:{ik}})));validateProject(p);assert.equal(p.version,20);assert.deepEqual(p.state.composition.ik,ik);p.version=10;assert.equal(validateProject(p).byteLength,buffer.byteLength)});
test('Formato 12 conserva edición en el lugar y lee formato 11',()=>{const edits={0:{start:0,end:2,speed:1,reverse:false,inPlace:'root.position'}},p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,edits})));validateProject(p);assert.equal(p.version,20);assert.deepEqual(p.state.edits,edits);p.version=11;assert.equal(validateProject(p).byteLength,buffer.byteLength);p.state.edits[0].inPlace=42;assert.throws(()=>validateProject(p))});
test('Formato 13 conserva origen y lee formato 12',()=>{const edits={0:{start:0,end:2,speed:1,reverse:false,inPlace:'root.position',travelMode:'origin'}},p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,edits})));validateProject(p);assert.equal(p.version,20);assert.equal(p.state.edits[0].travelMode,'origin');p.version=12;assert.equal(validateProject(p).byteLength,buffer.byteLength)});

test('Formato14 conserva receta de montaje y admite proyectos13',()=>{const montage={first:0,second:0,overlap:.5,mode:'smooth',alignTrack:'root.position'},p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,composition:{montage}})));validateProject(p);assert.equal(p.version,20);assert.deepEqual(p.state.composition.montage,montage);p.version=13;assert.equal(validateProject(p).byteLength,buffer.byteLength)});

test('Formato15 conserva varios tramos y lee formato14',()=>{const montage={first:0,second:0,overlap:.5,mode:'smooth',alignTrack:'',tail:[{second:0,overlap:.25,mode:'linear',alignTrack:''}]};const p=JSON.parse(JSON.stringify(makeProject(buffer,'propio.glb',{...state,composition:{montage}})));validateProject(p);assert.equal(p.version,20);assert.deepEqual(p.state.composition.montage,montage);p.version=14;assert.equal(validateProject(p).byteLength,buffer.byteLength)});
import {encodeBuffer,decodeBuffer} from './project.js';
test('Decodifica varios bloques y residuos sin cambiar bytes',()=>{
 for(const length of [0,1,2,3,49151,49152,49153,200003]){
  const bytes=new Uint8Array(length);for(let i=0;i<length;i++)bytes[i]=(i*37)%256;
  const encoded=encodeBuffer(bytes.buffer);
  assert.deepEqual(new Uint8Array(decodeBuffer(encoded)),bytes);
  assert.deepEqual(new Uint8Array(decodeBuffer(encoded.replace(/=+$/,''))),bytes);
 }
 assert.deepEqual([...new Uint8Array(decodeBuffer(' Y W\nJ j\r '))],[97,98,99]);
 for(const bad of ['A','A===','AA=A','!!!!','AA==AAAA','AAA=='])assert.throws(()=>decodeBuffer(bad),/dañado/);
});
