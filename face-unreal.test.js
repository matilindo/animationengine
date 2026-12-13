import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FACE_NAMES} from './face-motion.js';
import {UNREAL_FACE_CHANNELS,unrealFaceCSV,unrealFaceImporter} from './face-unreal.js';

const take=()=>({version:1,names:['jawOpen','eyeBlinkLeft','mouthSmileRight'],frames:[[0,0,1,0],[1,1,0,.5]]});
const parse=text=>text.trim().split('\r\n').map(line=>line.split(','));
test('Unreal CSV covers 51 captured expressions, tongue and 9 unsupported rotations',()=>{
 assert.equal(UNREAL_FACE_CHANNELS.length,61);assert.equal(new Set(UNREAL_FACE_CHANNELS).size,61);
 for(const name of FACE_NAMES)assert.ok(UNREAL_FACE_CHANNELS.includes(name[0].toUpperCase()+name.slice(1)));
 const rows=parse(unrealFaceCSV(take()));assert.equal(rows[0][0],'Timecode');assert.equal(rows[0][1],'BlendShapeCount');assert.ok(rows.every(row=>row.length===63));
 assert.ok(rows.slice(1).every(row=>row[1]==='61'));
 for(const name of ['TongueOut','HeadYaw','HeadPitch','HeadRoll','LeftEyeYaw','LeftEyePitch','LeftEyeRoll','RightEyeYaw','RightEyePitch','RightEyeRoll'])assert.ok(rows.slice(1).every(row=>Number(row[rows[0].indexOf(name)])===0));
});
test('CSV resamples in time without mirroring sides, changing the source, or scaling expressions',()=>{
 const source=take(),before=JSON.stringify(source),rows=parse(unrealFaceCSV(source)),header=rows[0];
 assert.equal(rows.length,62);assert.equal(rows[31][0],'00:00:00:30.000');assert.equal(rows[61][0],'00:00:01:00.000');
 assert.equal(Number(rows[31][header.indexOf('JawOpen')]),.5);assert.equal(Number(rows[31][header.indexOf('EyeBlinkLeft')]),.5);
 assert.equal(Number(rows[31][header.indexOf('EyeBlinkRight')]),0);assert.equal(Number(rows[31][header.indexOf('MouthSmileRight')]),.25);
 assert.equal(JSON.stringify(source),before);
});
test('CSV bounds durations and holds the final sample to the next 60 fps frame',()=>{
 const t=take();t.frames[1][0]=.021;let rows=parse(unrealFaceCSV(t));assert.equal(rows.length,4);assert.equal(rows.at(-1)[0],'00:00:00:02.000');assert.equal(Number(rows.at(-1)[rows[0].indexOf('JawOpen')]),1);
 t.frames[1][0]=1e-10;assert.equal(parse(unrealFaceCSV(t)).length,3);
 t.frames[1][0]=60;rows=parse(unrealFaceCSV(t));assert.equal(rows.length,3602);assert.equal(rows.at(-1)[0],'00:01:00:00.000');
 assert.throws(()=>unrealFaceCSV(null));t.frames[1][1]=Infinity;assert.throws(()=>unrealFaceCSV(t));
});
test('downloaded importer embeds exactly the CSV and retains no template marker',()=>{
 const template=readFileSync(new URL('./unreal/import_face_take.py',import.meta.url),'utf8'),script=unrealFaceImporter(take(),template);
 assert.ok(!script.includes('__ANIMATIONENGINE_CSV__'));const line=script.split('\n').find(l=>l.startsWith('CSV_TEXT = '));assert.equal(JSON.parse(line.slice(11)),unrealFaceCSV(take()));
 assert.throws(()=>unrealFaceImporter(take(),'missing marker'));
});
