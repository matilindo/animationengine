import {Matrix4,Quaternion,Vector3} from 'three';

// Read stored rest transforms without posing either live character.
function restFrames(bindings){
 const frames=new Map();
 bindings.root.traverse(node=>{
  const read=key=>bindings.rest.get(node.name+'.'+key)||node[key].toArray();
  const p=read('position'),q=read('quaternion'),s=read('scale');
  if([...p,...q,...s].some(v=>!Number.isFinite(v))||s.some(v=>v<=0)||Math.max(...s)-Math.min(...s)>1e-4)throw Error('La estimación requiere escalas positivas y uniformes.');
  const matrix=new Matrix4().compose(new Vector3().fromArray(p),new Quaternion().fromArray(q).normalize(),new Vector3().fromArray(s));
  const parent=frames.get(node.parent);if(parent)matrix.premultiply(parent.matrix);
  frames.set(node,{matrix,position:new Vector3().setFromMatrixPosition(matrix),scale:(parent?.scale||1)*s[0]});
 });return frames;
}
export function estimateRetargetScale(from,to,mapping,translationBone){
 if(!mapping||typeof mapping!=='object'||Array.isArray(mapping))throw Error('Correspondencias inválidas.');
 if(!translationBone||!Object.hasOwn(mapping,translationBone))throw Error('Elegí y asigná el hueso de desplazamiento primero.');
 const pairs=new Map(),targets=new Set();
 for(const [a,b] of Object.entries(mapping)){const source=from.nodes.get(a),target=to.nodes.get(b);if(!source?.isBone||!target?.isBone||targets.has(target))throw Error('Correspondencias ausentes o repetidas.');pairs.set(source,target);targets.add(target)}
 const a=restFrames(from),b=restFrames(to),ratios=[];
 for(const [source,target] of pairs){let parent=source.parent;while(parent&&!pairs.has(parent))parent=parent.parent;if(!parent)continue;
  let targetParent=target.parent;while(targetParent&&!targets.has(targetParent))targetParent=targetParent.parent;
  if(targetParent!==pairs.get(parent))throw Error('La estimación requiere cadenas de correspondencias equivalentes.');
  const sourceLength=a.get(source).position.distanceTo(a.get(parent).position),targetLength=b.get(target).position.distanceTo(b.get(targetParent).position);
  if(sourceLength>1e-6&&targetLength>1e-6)ratios.push(targetLength/sourceLength);
 }
 if(!ratios.length)throw Error('Asigná al menos dos articulaciones separadas de una misma cadena.');
 ratios.sort((x,y)=>x-y);const middle=Math.floor(ratios.length/2),worldScale=ratios.length%2?ratios[middle]:(ratios[middle-1]+ratios[middle])/2;
 const origin=from.nodes.get(translationBone),target=pairs.get(origin),scale=worldScale*(a.get(origin.parent)?.scale||1)/(b.get(target.parent)?.scale||1);
 if(!Number.isFinite(scale)||scale<.001||scale>1000)throw Error('La escala estimada queda fuera del intervalo admitido.');
 return {scale,segments:ratios.length,spread:ratios[ratios.length-1]/ratios[0]};
}

