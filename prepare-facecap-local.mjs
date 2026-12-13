import fs from 'node:fs';
import {createHash} from 'node:crypto';
const source='public/face-model/facecap-source.glb';
const b=fs.readFileSync(source),n=b.readUInt32LE(12),json=JSON.parse(b.subarray(20,20+n));
// Local adaptation of the Face Cap example supplied to Three.js PR #22514.
// Keep geometry and embedded texture unchanged; remove the example performance.
json.animations=[];
const skin=structuredClone(json.materials[0]);skin.name='FaceCap skin · local tint';skin.pbrMetallicRoughness.baseColorFactor=[1,.72,.56,1];json.materials.push(skin);for(const primitive of json.meshes[2].primitives)primitive.material=json.materials.length-1;
json.scenes=[{name:'FaceCap',nodes:[10]}];json.scene=0;
json.nodes[8].rotation=[0,0,0,1];
for(const mesh of json.meshes){if(mesh.extras?.targetNames){mesh.extras.targetNames=mesh.extras.targetNames.map(name=>name.replace(/_L$/,'Left').replace(/_R$/,'Right'));mesh.weights=mesh.extras.targetNames.map(()=>0);}}
json.asset.extras={source:'https://github.com/mrdoob/three.js/pull/22514',author:'Face Cap / Bannaflak',usage:'Local evaluation; redistribution license not independently established',sourceSHA256:createHash('sha256').update(b).digest('hex')};
const text=Buffer.from(JSON.stringify(json)),padding=(4-text.length%4)%4,chunk=Buffer.concat([text,Buffer.alloc(padding,32)]),tail=b.subarray(20+n),header=Buffer.alloc(20);
header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(20+chunk.length+tail.length,8);header.writeUInt32LE(chunk.length,12);header.writeUInt32LE(0x4e4f534a,16);
fs.writeFileSync('public/face-model/facecap-local.glb',Buffer.concat([header,chunk,tail]));
console.log(json.asset.extras);
