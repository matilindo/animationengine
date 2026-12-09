import {validateWeightLocks,weightDraft,applyProtectedRows} from './weight-locks.js';
import * as T from 'three';
import {ALL_RIG_JOINTS as RIG_JOINTS,rigJoints,validateRigMarkers,inspectUnrigged} from './rigging.js';
export function validateWeightEdits(edits,counts,boneCount=RIG_JOINTS.length){
 if(!Array.isArray(edits)||edits.length!==counts.length)throw Error('Correcciones de pesos incompatibles con las mallas.');
 return edits.map((rows,m)=>{if(!Array.isArray(rows)||rows.length>counts[m])throw Error('Demasiadas correcciones de pesos.');const seen=new Set();return rows.map(row=>{if(!Array.isArray(row)||row.length!==3)throw Error('Corrección de peso inválida.');const [vertex,indices,weights]=row;if(!Number.isInteger(vertex)||vertex<0||vertex>=counts[m]||seen.has(vertex)||!Array.isArray(indices)||indices.length!==4||indices.some(i=>!Number.isInteger(i)||i<0||i>=boneCount)||!Array.isArray(weights)||weights.length!==4||weights.some(w=>!Number.isFinite(w)||w<0||w>1)||Math.abs(weights.reduce((a,b)=>a+b,0)-1)>1e-5)throw Error('Pesos o índices inválidos.');seen.add(vertex);return [vertex,[...indices],[...weights]]})});
}
function paintWeightsRaw(mesh,bone,center,radius,strength,target){
 if(!Number.isInteger(bone)||bone<0||bone>=RIG_JOINTS.length||!Number.isFinite(radius)||radius<=0||![strength,target].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||!center.isVector3||!center.toArray().every(Number.isFinite))throw Error('Pincel de pesos inválido.');
 const p=mesh.geometry.attributes.position,indices=mesh.geometry.attributes.skinIndex,weights=mesh.geometry.attributes.skinWeight,changed=[],point=new T.Vector3();
 for(let v=0;v<p.count;v++){point.fromBufferAttribute(p,v);const distance=point.distanceTo(center);if(distance>=radius)continue;const amount=strength*(1-distance/radius);if(!amount)continue;const map=new Map();for(let j=0;j<4;j++){const index=indices.array[v*4+j],weight=weights.array[v*4+j];map.set(index,(map.get(index)||0)+weight)}const old=map.get(bone)||0,next=old+(target-old)*amount;if(Math.abs(next-old)<1e-8)continue;map.delete(bone);let others=[...map].filter(([,w])=>w>0).sort((a,b)=>b[1]-a[1]).slice(0,next>0?3:4);if(!others.length&&next<1)continue;const total=others.reduce((s,[,w])=>s+w,0),entries=others.map(([i,w])=>[i,w/total*(1-next)]);if(next>0)entries.unshift([bone,next]);while(entries.length<4)entries.push([bone,0]);const ids=entries.map(([i])=>i),values=entries.map(([,w])=>w);ids.forEach((i,j)=>indices.array[v*4+j]=i);values.forEach((w,j)=>weights.array[v*4+j]=w);changed.push([v,ids,values]);}
 indices.needsUpdate=true;weights.needsUpdate=true;return changed;
}
export function mergeWeightEdits(existing,changed){const map=new Map(existing.map(row=>[row[0],row]));for(const row of changed)map.set(row[0],row);return [...map.values()].sort((a,b)=>a[0]-b[0])}
export function applyWeightEdits(root,edits){const meshes=[];root.traverse(n=>{if(n.isSkinnedMesh)meshes.push(n)});const clean=validateWeightEdits(edits,meshes.map(m=>m.geometry.attributes.position.count),meshes[0]?.skeleton?.bones.length ?? RIG_JOINTS.length);meshes.forEach((mesh,m)=>{for(const [v,indices,weights] of clean[m]){indices.forEach((i,j)=>mesh.geometry.attributes.skinIndex.array[v*4+j]=i);weights.forEach((w,j)=>mesh.geometry.attributes.skinWeight.array[v*4+j]=w)}mesh.geometry.attributes.skinIndex.needsUpdate=true;mesh.geometry.attributes.skinWeight.needsUpdate=true});}
export function rigRecipe(markers,edits,counts){validateRigMarkers(markers);return {version:rigJoints(markers).length>21?2:1,markers:structuredClone(markers),weights:validateWeightEdits(edits,counts,rigJoints(markers).length)}}
export function recoverRigSource(root){
 let owner;root.traverse(n=>{if(n.userData?.actionforgeRig){if(owner)throw Error('Más de una receta de rig.');owner=n}});if(!owner)return null;
 const recipe=owner.userData.actionforgeRig;if(![1,2].includes(recipe.version))throw Error('Versión de receta de rig no compatible.');validateRigMarkers(recipe.markers);root.updateMatrixWorld(true,true);if(!owner.matrixWorld.equals(new T.Matrix4()))throw Error('La receta requiere el modelo sin transformaciones externas.');
 const source=new T.Group();owner.traverse(n=>{if(n.isSkinnedMesh){const geometry=n.geometry.clone();geometry.deleteAttribute('skinIndex');geometry.deleteAttribute('skinWeight');geometry.applyMatrix4(n.matrixWorld);const mesh=new T.Mesh(geometry,Array.isArray(n.material)?n.material.map(m=>m.clone()):n.material.clone());mesh.name=n.name;source.add(mesh)}});inspectUnrigged(source);const clean=rigRecipe(recipe.markers,recipe.weights,source.children.map(n=>n.geometry.attributes.position.count));return {source,recipe:clean};
}
// Optional virtual welding affects weights only: geometry, UVs and normals stay intact.
function smoothWeightsRaw(mesh,strength=.5,center=null,radius=Infinity,{weldSeams=false,iterations=1}={}){
 if(!Number.isFinite(strength)||strength<0||strength>1||typeof weldSeams!=='boolean'||!Number.isInteger(iterations)||iterations<1||iterations>10||(center&&(!center.isVector3||!center.toArray().every(Number.isFinite)||!Number.isFinite(radius)||radius<=0)))throw Error('Suavizado inválido.');
 const g=mesh.geometry,p=g.attributes.position,idx=g.attributes.skinIndex,w=g.attributes.skinWeight,index=g.index,count=index?index.count:p.count;
 if(count%3||idx.count!==p.count||w.count!==p.count)throw Error('El suavizado requiere triángulos y pesos completos.');
 const groups=[],membership=new Int32Array(p.count),lookup=new Map();
 for(let v=0;v<p.count;v++){const xyz=[p.getX(v),p.getY(v),p.getZ(v)];if(!xyz.every(Number.isFinite))throw Error('Posición de vértice inválida.');const key=weldSeams?xyz.join(','):String(v);let id=lookup.get(key);if(id===undefined){id=groups.length;lookup.set(key,id);groups.push({vertices:[],edges:new Set()})}groups[id].vertices.push(v);membership[v]=id}
 for(let i=0;i<count;i+=3){const tri=[0,1,2].map(j=>index?index.getX(i+j):i+j);if(tri.some(v=>!Number.isInteger(v)||v<0||v>=p.count))throw Error('Índice de geometría inválido.');for(const a of tri)for(const b of tri)if(membership[a]!==membership[b])groups[membership[a]].edges.add(membership[b])}
 const originalIndices=idx.array.slice(),originalWeights=w.array.slice();let oldIndices=originalIndices,oldWeights=originalWeights;const point=new T.Vector3();
 for(let pass=0;pass<iterations;pass++){
  const averages=groups.map(group=>{const map=new Map();for(const v of group.vertices)for(let j=0;j<4;j++){const bone=oldIndices[v*4+j];map.set(bone,(map.get(bone)||0)+oldWeights[v*4+j]/group.vertices.length)}return map}),nextIndices=oldIndices.slice(),nextWeights=oldWeights.slice();
  for(let id=0;id<groups.length;id++){const group=groups[id];if(!group.edges.size)continue;const factor=strength*(center?Math.max(0,1-point.fromBufferAttribute(p,group.vertices[0]).distanceTo(center)/radius):1);if(!factor)continue;
   const map=new Map(),add=(weights,amount)=>{for(const [bone,weight] of weights)map.set(bone,(map.get(bone)||0)+weight*amount)};add(averages[id],1-factor);for(const neighbour of group.edges)add(averages[neighbour],factor/group.edges.size);
   const entries=[...map].filter(([,weight])=>weight>0).sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,4),sum=entries.reduce((s,[,value])=>s+value,0);if(!sum)continue;while(entries.length<4)entries.push([0,0]);
   for(const v of group.vertices)entries.forEach(([bone,value],j)=>{nextIndices[v*4+j]=bone;nextWeights[v*4+j]=value/sum});
  }oldIndices=nextIndices;oldWeights=nextWeights;
 }
 const changed=[];for(let v=0;v<p.count;v++){const indices=Array.from(oldIndices.slice(v*4,v*4+4)),values=Array.from(oldWeights.slice(v*4,v*4+4));if(indices.some((bone,j)=>bone!==originalIndices[v*4+j]||Math.abs(values[j]-originalWeights[v*4+j])>=1e-7))changed.push([v,indices,values])}
 for(const [v,indices,values] of changed){indices.forEach((bone,j)=>idx.array[v*4+j]=bone);values.forEach((value,j)=>w.array[v*4+j]=value)}idx.needsUpdate=true;w.needsUpdate=true;return changed;
}
function mirrorWeightEditsRaw(meshes,sourceIndex,rows,axisX,tolerance){
 if(!Number.isInteger(sourceIndex)||!meshes[sourceIndex]||!Number.isFinite(axisX)||!Number.isFinite(tolerance)||tolerance<=0)throw Error('Simetría de pesos inválida.');
 const counts=meshes.map(m=>m.geometry.attributes.position.count);validateWeightEdits(meshes.map((_,i)=>i===sourceIndex?rows:[]),counts);
 const buckets=new Map(),key=(x,y,z)=>[x,y,z].join(','),point=new T.Vector3(),result=meshes.map(()=>new Map());
 meshes.forEach((mesh,m)=>{const p=mesh.geometry.attributes.position;for(let v=0;v<p.count;v++){point.fromBufferAttribute(p,v);const cell=point.toArray().map(n=>Math.floor(n/tolerance)),k=key(...cell);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push({m,v,p:point.clone()})}});
 const pairs=RIG_JOINTS.map(([name],i)=>{if(!/_[lr]$/.test(name))return i;return RIG_JOINTS.findIndex(([other])=>other===name.slice(0,-1)+(name.endsWith('l')?'r':'l'))});let unmatched=0,matched=0;
 for(const [v,indices,weights] of rows){point.fromBufferAttribute(meshes[sourceIndex].geometry.attributes.position,v);if(Math.abs(point.x-axisX)<=tolerance)continue;point.x=2*axisX-point.x;const cell=point.toArray().map(n=>Math.floor(n/tolerance));let found=false;for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)for(const candidate of buckets.get(key(cell[0]+x,cell[1]+y,cell[2]+z))||[]){if(candidate.p.distanceTo(point)>tolerance)continue;result[candidate.m].set(candidate.v,[candidate.v,indices.map(i=>pairs[i]),[...weights]]);found=true}if(found)matched++;else unmatched++}
 const edits=result.map(map=>[...map.values()]);applyWeightEdits({traverse(fn){for(const mesh of meshes)fn(mesh)}},edits);return {edits,matched,unmatched};
}

export function paintWeights(mesh,bone,center,radius,strength,target,lockedBones=[]){
 const locks=validateWeightLocks(lockedBones);if(!locks.size)return paintWeightsRaw(mesh,bone,center,radius,strength,target);
 const draft=weightDraft(mesh),rows=paintWeightsRaw(draft,bone,center,radius,strength,target);if(locks.has(bone))return [];return applyProtectedRows(mesh,rows,locks);
}
export function smoothWeights(mesh,strength=.5,center=null,radius=Infinity,options={}){
 const {lockedBones=[],...settings}=options,locks=validateWeightLocks(lockedBones);if(!locks.size)return smoothWeightsRaw(mesh,strength,center,radius,settings);
 const iterations=settings.iterations??1;if(!Number.isInteger(iterations)||iterations<1||iterations>10)throw Error('Suavizado inválido.');
 const working=weightDraft(mesh);let rows=[];
 for(let pass=0;pass<iterations;pass++){const draft=weightDraft(working),changed=smoothWeightsRaw(draft,strength,center,radius,{...settings,iterations:1});rows=mergeWeightEdits(rows,applyProtectedRows(working,changed,locks))}
 return applyProtectedRows(mesh,rows,locks);
}
export function mirrorWeightEdits(meshes,sourceIndex,rows,axisX,tolerance,lockedBones=[]){
 const locks=validateWeightLocks(lockedBones);if(!locks.size)return mirrorWeightEditsRaw(meshes,sourceIndex,rows,axisX,tolerance);
 const drafts=meshes.map(weightDraft),result=mirrorWeightEditsRaw(drafts,sourceIndex,rows,axisX,tolerance);return {...result,edits:result.edits.map((changes,i)=>applyProtectedRows(meshes[i],changes,locks))};
}
