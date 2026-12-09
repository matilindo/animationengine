import {Quaternion,Vector3} from 'three';
import {targetOf} from './animation-tools.js';

// Conservative gate for direct track copying. Matching names alone is insufficient.
// Read captured rest values, never the target's currently animated transforms.
export function directImportIssues(clips,source,target){
 const names=new Set(clips.flatMap(c=>c.tracks.map(t=>targetOf(t.name).nodeName))),issues=[];
 for(const name of names){
  const a=source.nodes.get(name),b=target.nodes.get(name);
  if(!a?.isBone||!b?.isBone)continue; // Missing names remain the clip validator's responsibility.
  const ap=source.rest.get(name+'.position'),bp=target.rest.get(name+'.position');
  const av=new Vector3().fromArray(ap),bv=new Vector3().fromArray(bp);
  const scale=Math.max(av.length(),bv.length(),.001);
  if(av.distanceTo(bv)>scale*.02)issues.push(name+': posición o tamaño distintos');
  const aq=new Quaternion().fromArray(source.rest.get(name+'.quaternion')).normalize(),bq=new Quaternion().fromArray(target.rest.get(name+'.quaternion')).normalize();
  if(aq.angleTo(bq)>.035)issues.push(name+': orientación de reposo distinta');
  const as=source.rest.get(name+'.scale'),bs=target.rest.get(name+'.scale');
  if(as.some((v,i)=>Math.abs(v-bs[i])>Math.max(Math.abs(v),Math.abs(bs[i]),.001)*.001))issues.push(name+': escala distinta');
  if((a.parent?.isBone?a.parent.name:null)!==(b.parent?.isBone?b.parent.name:null))issues.push(name+': jerarquía distinta');
 }
 return issues;
}
