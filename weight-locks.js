// Protect aggregate weights per bone, including zero weights, while retaining four slots.
export function validateWeightLocks(locks,boneCount=61){
 if(!Array.isArray(locks)||locks.some(i=>!Number.isInteger(i)||i<0||i>=boneCount))throw Error('Protecciones de pesos inválidas.');return new Set(locks);
}
const aggregate=(indices,weights)=>{const map=new Map();indices.forEach((bone,j)=>map.set(bone,(map.get(bone)||0)+weights[j]));return map};
export function preserveLockedWeights(oldIndices,oldWeights,newIndices,newWeights,locks){
 const old=aggregate(oldIndices,oldWeights),proposed=aggregate(newIndices,newWeights),fixed=[...old].filter(([bone,w])=>locks.has(bone)&&w>0),remaining=Math.max(0,1-fixed.reduce((sum,[,w])=>sum+w,0)),slots=4-fixed.length;
 if(!slots||remaining<1e-8)return {indices:[...oldIndices],weights:[...oldWeights]};
 let free=[...proposed].filter(([bone,w])=>!locks.has(bone)&&w>0).sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,slots);
 if(!free.length)free=[...old].filter(([bone,w])=>!locks.has(bone)&&w>0).sort((a,b)=>b[1]-a[1]).slice(0,slots);
 if(!free.length)return {indices:[...oldIndices],weights:[...oldWeights]};
 const total=free.reduce((sum,[,w])=>sum+w,0),entries=[...fixed,...free.map(([bone,w])=>[bone,w/total*remaining])];while(entries.length<4)entries.push([0,0]);
 return {indices:entries.map(([bone])=>bone),weights:entries.map(([,w])=>w)};
}
export function weightDraft(mesh){return {...mesh,isSkinnedMesh:true,geometry:{...mesh.geometry,attributes:{...mesh.geometry.attributes,skinIndex:mesh.geometry.attributes.skinIndex.clone(),skinWeight:mesh.geometry.attributes.skinWeight.clone()}}};}
export function applyProtectedRows(mesh,rows,locks){
 const indices=mesh.geometry.attributes.skinIndex,weights=mesh.geometry.attributes.skinWeight,result=[];
 for(const [v,newIndices,newWeights] of rows){const oldIndices=Array.from(indices.array.slice(v*4,v*4+4)),oldWeights=Array.from(weights.array.slice(v*4,v*4+4)),next=preserveLockedWeights(oldIndices,oldWeights,newIndices,newWeights,locks);
 if(next.indices.every((bone,j)=>bone===oldIndices[j]&&Math.abs(next.weights[j]-oldWeights[j])<1e-8))continue;
 indices.array.set(next.indices,v*4);weights.array.set(next.weights,v*4);result.push([v,next.indices,next.weights]);
 }indices.needsUpdate=true;weights.needsUpdate=true;return result;
}
