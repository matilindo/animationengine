import test from 'node:test';import assert from 'node:assert/strict';import {Bone,Group,AnimationClip,QuaternionKeyframeTrack} from 'three';import {sceneBindings} from './animation-tools.js';import {humanoidRoles,suggestHumanoidMapping,humanoidIKChains} from './skeleton-profiles.js';import {bakeIK,validateIK} from './ik.js';
function chain(names){const root=new Group();let parent=root;for(const name of names){const bone=new Bone();bone.name=name;bone.position.y=1;parent.add(bone);parent=bone}return sceneBindings(root)}
test('Propone Mixamo a Unreal conservando nombres exactos y lados',()=>{const from=chain(['mixamorig:Hips','mixamorig:LeftUpLeg','mixamorig:LeftLeg','mixamorig:LeftFoot']),to=chain(['pelvis','thigh_l','calf_l','foot_l']);assert.deepEqual(suggestHumanoidMapping(from,to).mapping,{'mixamorig:Hips':'pelvis','mixamorig:LeftUpLeg':'thigh_l','mixamorig:LeftLeg':'calf_l','mixamorig:LeftFoot':'foot_l'});assert.equal(humanoidIKChains(from).leg_l.length,3)});
test('Nombres Humanoid y convenciones Blender resuelven extremidades',()=>{assert.deepEqual(humanoidIKChains(chain(['LeftUpperArm','LeftLowerArm','LeftHand'])).arm_l,['LeftUpperArm','LeftLowerArm','LeftHand']);assert.deepEqual(humanoidIKChains(chain(['DEF-upper_arm.L','DEF-forearm.L','DEF-hand.L'])).arm_l,['DEF-upper_arm.L','DEF-forearm.L','DEF-hand.L'])});
test('Ambigüedad y hueso auxiliar intermedio impiden IK automático',()=>{const a=chain(['LeftArm','LeftForeArm','LeftHand','upperarm_l']);assert.ok(humanoidRoles(a).ambiguous.includes('upperArm_l'));assert.equal(humanoidIKChains(a).arm_l,undefined);assert.equal(humanoidIKChains(chain(['LeftArm','helper','LeftForeArm','LeftHand'])).arm_l,undefined)});
test('IK hornea nombres Mixamo sin renombrar el esqueleto',()=>{const b=chain(['mixamorigLeftUpLeg','mixamorigLeftLeg','mixamorigLeftFoot']),c=new AnimationClip('still',1,[new QuaternionKeyframeTrack('mixamorigLeftUpLeg.quaternion',[0,1],[0,0,0,1,0,0,0,1])]),config={leg_l:{enabled:true,target:[.5,2.5,0],pole:[0,0,1],weight:1}};validateIK(config,b);const result=bakeIK(c,config,b);assert.deepEqual(result.tracks.map(t=>t.name),['mixamorigLeftUpLeg.quaternion','mixamorigLeftLeg.quaternion','mixamorigLeftFoot.quaternion']);assert.ok(result.ikReport.maxError<1e-5)});

import {skeletonCompatibility} from './skeleton-profiles.js';
test('Auxiliares heredan región del ancestro reconocido más cercano',()=>{const b=chain(['Hips','Spine','LeftUpperArm','twist_extra']);assert.equal(b.regions.get('twist_extra'),'upper');assert.equal(b.regions.get('Hips'),'lower');const report=skeletonCompatibility(b);assert.equal(report.regions.upper,3);assert.equal(report.regions.lower,1);assert.deepEqual(report.unclassified,[])});
test('Huesos sin referencia reconocida quedan fuera de capas parciales',()=>{const b=chain(['UnknownBase','CustomJoint']);const report=skeletonCompatibility(b);assert.equal(report.regions.other,2);assert.equal(report.recognized,0);assert.equal(report.chains.length,0);assert.deepEqual(report.unclassified,['UnknownBase','CustomJoint'])});

test('Mixamo numbered prefixes retain limb chains and finger segment numbers',()=>{
 const b=chain(['mixamorig1Hips','mixamorig1LeftUpLeg','mixamorig1LeftLeg','mixamorig1LeftFoot','mixamorig1LeftHandIndex1']);
 assert.equal(humanoidRoles(b).roles.index1_l,'mixamorig1LeftHandIndex1');
 assert.deepEqual(humanoidIKChains(b).leg_l,['mixamorig1LeftUpLeg','mixamorig1LeftLeg','mixamorig1LeftFoot']);
 assert.equal(b.regions.get('mixamorig1LeftFoot'),'lower');
});
test('Different numbered Mixamo skeletons remain ambiguous rather than merging',()=>{
 const b=chain(['mixamorig1Hips','mixamorig2Hips']);assert.ok(humanoidRoles(b).ambiguous.includes('hips'));assert.equal(humanoidRoles(b).roles.hips,undefined);
});
