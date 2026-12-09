import test from 'node:test';import assert from 'node:assert/strict';import {AnimationClip,Bone,QuaternionKeyframeTrack,VectorKeyframeTrack,Quaternion,Vector3,InterpolateDiscrete} from 'three';import {sceneBindings} from './animation-tools.js';import {retargetClip,retargetBoneInventory} from './retarget.js';
const q=angle=>new Quaternion().setFromAxisAngle(new Vector3(0,0,1),angle);const source=new Bone();source.name='Source';source.quaternion.copy(q(.3));source.position.set(0,1,0);const target=new Bone();target.name='Target';target.quaternion.copy(q(.8));target.position.set(0,2,0);const a=sceneBindings(source),b=sceneBindings(target),clip=new AnimationClip('turn',1,[new QuaternionKeyframeTrack('Source.quaternion',[0,1],[...q(.3).toArray(),...q(.6).toArray()]),new VectorKeyframeTrack('Source.position',[0,1],[0,1,0,1,2,0])]);
test('Transferencia conserva reposo destino y delta local de rotación',()=>{const c=retargetClip(clip,a,b,{Source:'Target'});assert.equal(c.tracks.length,1);for(const [i,angle] of [[0,.8],[4,1.1]])assert.ok(new Quaternion().fromArray(c.tracks[0].values,i).normalize().angleTo(q(angle))<1e-6);assert.equal(clip.tracks[0].name,'Source.quaternion');assert.equal(target.position.y,2)});
test('Desplazamiento opcional adapta offset de reposo y unidades',()=>{const c=retargetClip(clip,a,b,{Source:'Target'},{translationBone:'Source',scale:2});assert.deepEqual([...c.tracks[1].values],[0,2,0,2,4,0]);assert.equal(retargetClip(clip,a,b,{Source:'Target'}).tracks.length,1)});
test('Mantiene salto de claves y rechaza mapeo incompleto o ambiguo',()=>{const copy=clip.clone();copy.tracks[0].setInterpolation(InterpolateDiscrete);assert.equal(retargetClip(copy,a,b,{Source:'Target'}).tracks[0].getInterpolation(),InterpolateDiscrete);for(const mapping of [{},{Missing:'Target'},{Source:'Missing'}])assert.throws(()=>retargetClip(clip,a,b,mapping));assert.throws(()=>retargetClip(clip,a,b,{Source:'Target'},{translationBone:'Missing'}))});

test('Compensación usa orden correcto con ejes de rotación diferentes',()=>{const from=new Bone();from.name='A';from.quaternion.setFromAxisAngle(new Vector3(1,0,0),.5);const to=new Bone();to.name='B';to.quaternion.setFromAxisAngle(new Vector3(0,0,1),.7);const delta=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),.4),animated=from.quaternion.clone().multiply(delta),c=new AnimationClip('axes',1,[new QuaternionKeyframeTrack('A.quaternion',[0,1],[...from.quaternion.toArray(),...animated.toArray()])]);const r=retargetClip(c,sceneBindings(from),sceneBindings(to),{A:'B'}),actual=new Quaternion().fromArray(r.tracks[0].values,4).normalize();assert.ok(actual.angleTo(to.quaternion.clone().multiply(delta))<1e-6)});

test('Dos huesos origen no pueden sobrescribir el mismo destino',()=>{const s=new Bone();s.name='A';const child=new Bone();child.name='B';s.add(child);assert.throws(()=>retargetClip(clip,sceneBindings(s),b,{A:'Target',B:'Target'}),/repetido/)});

test('Cadena de tres articulaciones conserva longitudes y giros locales independientes',()=>{
 const origins=[],destinations=[];
 for(let i=0;i<3;i++){const a=new Bone(),b=new Bone();a.name='S'+i;b.name='T'+i;a.position.set(0,i?1:0,0);b.position.set(0,i?2:0,0);a.quaternion.copy(q(.1*i));b.quaternion.copy(q(.2*i));if(i){origins[i-1].add(a);destinations[i-1].add(b)}origins.push(a);destinations.push(b)}
 const tracks=origins.map((bone,i)=>new QuaternionKeyframeTrack(bone.name+'.quaternion',[0,1],[...bone.quaternion.toArray(),...bone.quaternion.clone().multiply(q(.3*(i+1))).toArray()]));
 const mapping={S0:'T0',S1:'T1',S2:'T2'},result=retargetClip(new AnimationClip('chain',1,tracks),sceneBindings(origins[0]),sceneBindings(destinations[0]),mapping);
 assert.equal(result.tracks.length,3);
 for(let i=0;i<3;i++){const actual=new Quaternion().fromArray(result.tracks[i].values,4).normalize();assert.ok(actual.angleTo(q(.2*i+.3*(i+1)))<1e-6);assert.equal(destinations[i].position.y,i?2:0)}
 destinations[0].updateMatrixWorld(true);assert.ok(Math.abs(destinations[1].getWorldPosition(new Vector3()).distanceTo(destinations[0].getWorldPosition(new Vector3()))-2)<1e-6);
});

test('Animación parcial conserva huesos estáticos en el inventario y reutiliza el mapa completo',()=>{
 const origin=new Bone();origin.name='Root';const child=new Bone();child.name='Arm';origin.add(child);
 const dest=new Bone();dest.name='TargetRoot';const arm=new Bone();arm.name='TargetArm';arm.position.y=2;dest.add(arm);
 const sourceBindings=sceneBindings(origin),targetBindings=sceneBindings(dest);
 const partial=new AnimationClip('arm only',1,[new QuaternionKeyframeTrack('Arm.quaternion',[0,1],[...q(0).toArray(),...q(.5).toArray()])]);
 assert.deepEqual(retargetBoneInventory([partial],sourceBindings),[{name:'Root',animated:false},{name:'Arm',animated:true}]);
 const result=retargetClip(partial,sourceBindings,targetBindings,{Root:'TargetRoot',Arm:'TargetArm'},{translationBone:'Root'});
 assert.deepEqual(result.tracks.map(t=>t.name),['TargetArm.quaternion']);assert.equal(arm.position.y,2);
 assert.throws(()=>retargetBoneInventory([new AnimationClip('bad',1,[new QuaternionKeyframeTrack('Absent.quaternion',[0,1],[...q(0).toArray(),...q(.5).toArray()])])],sourceBindings));
});
test('Inventario reúne huesos animados de varios clips sin duplicarlos',()=>{
 const origin=new Bone();origin.name='Root';const child=new Bone();child.name='Arm';origin.add(child);
 const make=name=>new AnimationClip(name,1,[new QuaternionKeyframeTrack(name+'.quaternion',[0,1],[...q(0).toArray(),...q(.2).toArray()])]);
 assert.deepEqual(retargetBoneInventory([make('Root'),make('Arm')],sceneBindings(origin)),[{name:'Root',animated:true},{name:'Arm',animated:true}]);
 assert.throws(()=>retargetBoneInventory([],sceneBindings(origin)),/pistas/);
});

test('Cambio de base X90 convierte giro Y en Z manteniendo reposo destino',()=>{
 const from=new Bone();from.name='A';const to=new Bone();to.name='B';to.quaternion.copy(q(.4));
 const turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),.6);
 const c=new AnimationClip('basis',1,[new QuaternionKeyframeTrack('A.quaternion',[0,1],[0,0,0,1,...turn.toArray()])]);
 const result=retargetClip(c,sceneBindings(from),sceneBindings(to),{A:'B'},{rotationBasis:'x90'});
 assert.ok(new Quaternion().fromArray(result.tracks[0].values,0).normalize().angleTo(q(.4))<1e-6);
 assert.ok(new Quaternion().fromArray(result.tracks[0].values,4).normalize().angleTo(q(1))<1e-6);
 assert.throws(()=>retargetClip(c,sceneBindings(from),sceneBindings(to),{A:'B'},{rotationBasis:'invalid'}));
});

test('Bases positivas y negativas orientan vectores de giro sin cambiar el ángulo',()=>{
 const cases=[['x90',[0,1,0],[0,0,1]],['x-90',[0,1,0],[0,0,-1]],['y90',[0,0,1],[1,0,0]],['y-90',[0,0,1],[-1,0,0]],['z90',[1,0,0],[0,1,0]],['z-90',[1,0,0],[0,-1,0]]];
 for(const [rotationBasis,axis,expectedAxis] of cases){const a=new Bone(),b=new Bone();a.name='A';b.name='B';const turn=new Quaternion().setFromAxisAngle(new Vector3(...axis),.7),expected=new Quaternion().setFromAxisAngle(new Vector3(...expectedAxis),.7),clip=new AnimationClip('axis',1,[new QuaternionKeyframeTrack('A.quaternion',[0,1],[0,0,0,1,...turn.toArray()])]);const result=retargetClip(clip,sceneBindings(a),sceneBindings(b),{A:'B'},{rotationBasis});assert.ok(new Quaternion().fromArray(result.tracks[0].values,4).normalize().angleTo(expected)<1e-6,rotationBasis)}
});
test('Cambio de ejes conserva interpolación discreta y tratamiento separado del recorrido',()=>{
 const copy=clip.clone();copy.tracks[0].setInterpolation(InterpolateDiscrete);
 const result=retargetClip(copy,a,b,{Source:'Target'},{rotationBasis:'z90',translationBone:'Source',scale:2});
 assert.equal(result.tracks[0].getInterpolation(),InterpolateDiscrete);
 assert.deepEqual([...result.tracks[1].values],[0,2,0,2,4,0]);
});

test('Ajustes por articulación reemplazan base general sin contaminar otros huesos',()=>{
 const source=new Bone(),child=new Bone(),target=new Bone(),other=new Bone();source.name='A';child.name='C';target.name='B';other.name='D';source.add(child);target.add(other);
 const turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),.5);
 const clip=new AnimationClip('two',1,['A','C'].map(name=>new QuaternionKeyframeTrack(name+'.quaternion',[0,1],[0,0,0,1,...turn.toArray()])));
 const map={A:'B',C:'D'},a=sceneBindings(source),b=sceneBindings(target);
 const result=retargetClip(clip,a,b,map,{rotationBasis:'x90',boneBases:{C:'identity'}});
 const actual=i=>new Quaternion().fromArray(result.tracks[i].values,4).normalize();assert.ok(actual(0).angleTo(q(.5))<1e-6);assert.ok(actual(1).angleTo(turn)<1e-6);
 const own=retargetClip(clip,a,b,map,{boneBases:{A:'x-90'}});assert.ok(new Quaternion().fromArray(own.tracks[0].values,4).normalize().angleTo(q(-.5))<1e-6);
 for(const boneBases of [{Missing:'x90'},{A:'bad'},[],null])assert.throws(()=>retargetClip(clip,a,b,map,{boneBases}));
});

import {retargetDiagnostics} from './retarget.js';
function diagnosticFixture(){const s=new Bone(),a=new Bone(),t=new Bone(),b=new Bone();s.name='S';a.name='A';t.name='T';b.name='B';s.add(a);t.add(b);const c=new AnimationClip('test',1,[new QuaternionKeyframeTrack('A.quaternion',[0,1],[0,0,0,1,0,0,0,1])]);return {s,a,t,b,c}}
test('Diagnóstico acepta cadenas equivalentes con auxiliar no asignado',()=>{const {s,a,t,b,c}=diagnosticFixture(),helper=new Bone();helper.name='helper';s.add(helper);helper.add(a);const r=retargetDiagnostics([c],sceneBindings(s),sceneBindings(t),{S:'T',A:'B'});assert.deepEqual(r.issues,[]);assert.deepEqual(r.ignored,[]);assert.equal(r.assigned,2)});
test('Diagnóstico encuentra cadena invertida y destino repetido',()=>{const {s,t,c}=diagnosticFixture();assert.equal(retargetDiagnostics([c],sceneBindings(s),sceneBindings(t),{S:'B',A:'T'}).issues.length,2);assert.ok(retargetDiagnostics([c],sceneBindings(s),sceneBindings(t),{S:'T',A:'T'}).issues.some(x=>x.includes('repetido')))});
test('Diagnóstico informa movimiento omitido sin modificar huesos',()=>{const {s,a,t,c}=diagnosticFixture();const r=retargetDiagnostics([c],sceneBindings(s),sceneBindings(t),{S:'T'});assert.deepEqual(r.ignored,['A']);assert.equal(a.parent,s);assert.equal(c.tracks.length,1);assert.ok(retargetDiagnostics([c],sceneBindings(s),sceneBindings(t),{A:'Missing'}).issues.length)});

test('Modo mundial transfiere ancestro no asignado y compensa auxiliar destino',()=>{
 const s=new Bone(),child=new Bone(),t=new Bone(),helper=new Bone(),end=new Bone();s.name='S';child.name='C';t.name='T';helper.name='H';end.name='E';s.add(child);t.add(helper);helper.add(end);
 helper.quaternion.setFromAxisAngle(new Vector3(1,0,0),.4);end.quaternion.copy(q(.2));
 const from=sceneBindings(s),to=sceneBindings(t),rest=helper.quaternion.clone().multiply(end.quaternion),c=new AnimationClip('ancestor',1,[new QuaternionKeyframeTrack('S.quaternion',[0,1],[...q(0).toArray(),...q(.7).toArray()])]);
 const result=retargetClip(c,from,to,{C:'E'},{rotationMode:'world'}),track=result.tracks[0],local=new Quaternion().fromArray(track.values,track.values.length-4).normalize();
 assert.ok(helper.quaternion.clone().multiply(local).angleTo(q(.7).multiply(rest))<1e-6);assert.equal(track.times.length,31);assert.ok(end.quaternion.angleTo(q(.2))<1e-7);
});
test('Modo mundial usa reposo guardado y no duplica el giro del padre asignado',()=>{
 const s=new Bone(),c=new Bone(),t=new Bone(),d=new Bone();s.name='S';c.name='C';t.name='T';d.name='D';s.add(c);t.add(d);t.quaternion.copy(q(.3));d.quaternion.copy(q(.2));const from=sceneBindings(s),to=sceneBindings(t);
 s.quaternion.copy(q(2));t.quaternion.copy(q(2));const clip=new AnimationClip('chain',1,[new QuaternionKeyframeTrack('S.quaternion',[0,1],[...q(0).toArray(),...q(.6).toArray()])]);const result=retargetClip(clip,from,to,{S:'T',C:'D'},{rotationMode:'world'});
 const last=track=>new Quaternion().fromArray(track.values,track.values.length-4).normalize();assert.ok(last(result.tracks[0]).angleTo(q(.9))<1e-6);assert.ok(last(result.tracks[1]).angleTo(q(.2))<1e-6);assert.ok(t.quaternion.angleTo(q(2))<1e-7);
});
test('Modo mundial rechaza escalas incompatibles, duración excesiva y bases manuales',()=>{
 assert.throws(()=>retargetClip(clip,a,b,{Source:'Target'},{rotationMode:'world',rotationBasis:'x90'}),/ejes/);
 const long=clip.clone();long.duration=121;assert.throws(()=>retargetClip(long,a,b,{Source:'Target'},{rotationMode:'world'}),/120/);
 const scaled=new Bone();scaled.name='Scaled';scaled.scale.set(1,2,1);assert.throws(()=>retargetClip(clip,a,sceneBindings(scaled),{Source:'Scaled'},{rotationMode:'world'}),/uniformes/);
});

test('Modo mundial rechaza pistas de escala animada en lugar de ignorarlas',()=>{const c=clip.clone();c.tracks.push(new VectorKeyframeTrack('Source.scale',[0,1],[1,1,1,2,2,2]));assert.throws(()=>retargetClip(c,a,b,{Source:'Target'},{rotationMode:'world'}),/escalas animadas/);});

test('Modo mundial admite pistas de escala constantes iguales al reposo',()=>{const c=clip.clone();c.tracks.push(new VectorKeyframeTrack('Source.scale',[0,1],[1,1,1,1,1,1]));assert.ok(retargetClip(c,a,b,{Source:'Target'},{rotationMode:'world'}).tracks.length);});

// Imported FBX can store a posed frame on nodes while the skin still binds in T.
import {SkinnedMesh,Skeleton,BufferGeometry,MeshBasicMaterial,Matrix4} from 'three';
test('World transfer uses skin bind pose instead of arbitrary displayed frame',()=>{
 const source=new Bone(),target=new Bone();source.name='S';target.name='T';source.quaternion.copy(q(.8));
 const mesh=new SkinnedMesh(new BufferGeometry(),new MeshBasicMaterial());source.add(mesh);mesh.skeleton=new Skeleton([source],[new Matrix4()]);
 const clip=new AnimationClip('bind',1,[new QuaternionKeyframeTrack('S.quaternion',[0,1],[...q(.2).toArray(),...q(.6).toArray()])]);
 const result=retargetClip(clip,sceneBindings(source),sceneBindings(target),{S:'T'},{rotationMode:'world'});
 assert.ok(new Quaternion().fromArray(result.tracks[0].values).normalize().angleTo(q(.2))<1e-6);
 assert.ok(source.quaternion.angleTo(q(.8))<1e-6);
});

import {Group} from 'three';
test('World root displacement converts Z-up to Y-up with units and bind offset',()=>{
 const sourceParent=new Group(),s=new Bone(),targetParent=new Group(),t=new Bone();s.name='S';t.name='T';sourceParent.rotation.x=-Math.PI/2;sourceParent.add(s);targetParent.add(t);s.position.z=1;t.position.y=100;
 const c=new AnimationClip('root',1,[new VectorKeyframeTrack('S.position',[0,1],[0,0,1,0,0,1.2])]);
 const r=retargetClip(c,sceneBindings(sourceParent),sceneBindings(targetParent),{S:'T'},{rotationMode:'world',translationBone:'S',scale:100});
 const track=r.tracks.find(t=>t.name==='T.position');assert.ok(Math.abs(track.values[4]-120)<.0001);assert.ok(Math.abs(track.values[5])<.0001);assert.equal(track.values[1],100);
});
test('World translation rejects animated parent instead of silently losing its motion',()=>{
 const p=new Group(),s=new Bone(),t=new Bone();p.name='Parent';s.name='S';t.name='T';p.add(s);
 const c=new AnimationClip('parent',1,[new VectorKeyframeTrack('S.position',[0,1],[0,0,0,1,0,0]),new QuaternionKeyframeTrack('Parent.quaternion',[0,1],[0,0,0,1,...q(.5).toArray()])]);
 assert.throws(()=>retargetClip(c,sceneBindings(p),sceneBindings(t),{S:'T'},{rotationMode:'world',translationBone:'S'}),/estáticos/);
});
