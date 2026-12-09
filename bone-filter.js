export function filterBoneNames(names,query='',hideAuxiliary=false){
 const needle=query.trim().toLocaleLowerCase();
 return names.filter(name=>(!hideAuxiliary||!(/^(ik_|socket_)/i.test(name)||/_leaf(?:_|$)/i.test(name)))&&name.toLocaleLowerCase().includes(needle));
}

// Preserve scene traversal order and skip non-bone intermediary nodes.
export function boneHierarchy(nodes){
 const rows=[];
 for(const [name,node] of nodes){if(!node?.isBone)continue;let parent=node.parent,parentName=null,depth=0;const seen=new Set([node]);
  while(parent&&!seen.has(parent)){seen.add(parent);if(parent.isBone){depth++;if(parentName===null&&nodes.get(parent.name)===parent)parentName=parent.name}parent=parent.parent}
  rows.push({name,parent:parentName,depth});
 }
 return rows;
}
