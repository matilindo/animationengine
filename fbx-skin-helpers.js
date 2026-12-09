// FBXLoader creates identity child bones when several skins share a FBX bone ID.
// Keep those nodes and skin references, but give their animation parent a unique name.
export function nameFBXSkinHelpers(root){
 const used=new Set();root.traverse(n=>{if(n.name)used.add(n.name)});let count=0;
 const candidates=[];
 root.traverse(node=>{const p=node.parent;
  if(!node.isBone||!p?.isBone||!node.name||node.name!==p.name||!Number.isFinite(node.ID)||node.ID!==p.ID)return;
  // Multiple skins can produce a chain of identity copies, not just a leaf.
  if(node.children.some(child=>!child.isBone||child.ID!==node.ID))return;
  if(node.position.lengthSq()>1e-20||Math.abs(node.quaternion.x)+Math.abs(node.quaternion.y)+Math.abs(node.quaternion.z)>1e-10||Math.abs(Math.abs(node.quaternion.w)-1)>1e-10||node.scale.toArray().some(v=>Math.abs(v-1)>1e-10))return;
  candidates.push(node);
 });
 // Collect first: renaming a parent must not hide its duplicate descendants.
 for(const node of candidates){let i=1,name;do{name=node.name+'_skinHelper'+i++}while(used.has(name));node.name=name;used.add(name);count++}
 return count;
}
