import {humanoidIKChains} from './skeleton-profiles.js';
import {Vector3,Quaternion} from 'three';
import {IK_CHAINS,validateIK} from './ik.js';
import {suggestFootContacts} from './foot-detect.js';
import {createPairedFootContacts} from './ik-edit.js';

// UI owns suggestions only; project edits go through the existing atomic history.
export function setupPairedContacts({state,pause,restore,commit,status}){
 const $=id=>document.getElementById(id),ids=['leg_l','leg_r'];let suggestions=null;
 const names={leg_l:'Pie izquierdo',leg_r:'Pie derecho'};
 const reset=()=>{suggestions=null;$('feet-review').replaceChildren();$('feet-apply').disabled=true;};
 const nodes=s=>Object.fromEntries(ids.map(id=>{const chain=(humanoidIKChains(s.bindings)[id]||[]).map(name=>s.bindings?.nodes.get(name));if(chain.length!==3||chain.some(node=>!node?.isBone)||chain[1].parent!==chain[0]||chain[2].parent!==chain[1])throw Error('Ambos pies requieren cadenas nativas compatibles.');return [id,chain[2]]}));
 const ensureFree=s=>{for(const id of ids){const c=s.composition.ik?.[id];if(c?.enabled||c?.keys?.length)throw Error(names[id]+': requiere quitar las claves y desactivar IK antes del análisis conjunto.')}};
 const sample=(s,time)=>{s.action.paused=false;s.action.enabled=true;s.mixer.setTime(time);s.model.updateWorldMatrix(true,true)};
 $('feet-detect').onclick=()=>{const s=state();reset();try{
  if(!s.action||s.duration>60)throw Error('Elegí una animación de hasta 60 segundos.');const feet=nodes(s);ensureFree(s);pause();
  const tracks={leg_l:[],leg_r:[]},count=Math.ceil(s.duration*30);
  for(let i=0;i<=count;i++){const time=Math.min(i/30,s.duration);sample(s,time);for(const id of ids)tracks[id].push({time,position:feet[id].getWorldPosition(new Vector3()).toArray()})}
  const options={heightTolerance:Number($('foot-detect-height').value),speedThreshold:Number($('foot-detect-speed').value),minDuration:Number($('foot-detect-duration').value)};
  suggestions=Object.fromEntries(ids.map(id=>[id,suggestFootContacts(tracks[id],options).intervals]));
  for(const id of ids){const title=document.createElement('p');title.textContent=names[id]+' · '+suggestions[id].length+' posibles apoyos';$('feet-review').append(title);
   suggestions[id].forEach((interval,i)=>{const row=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=true;check.dataset.foot=id;check.dataset.interval=String(i);row.append(check,document.createTextNode(names[id]+' '+interval.start.toFixed(2)+'–'+interval.end.toFixed(2)+' s'));const see=document.createElement('button');see.type='button';see.textContent='Ver apoyo';see.setAttribute('aria-label','Ver '+names[id]+' apoyo '+(i+1));see.onclick=()=>{pause();restore(interval.captureTime)};$('feet-review').append(row,see)})
  }
  $('feet-apply').disabled=!ids.some(id=>suggestions[id].length);status('Revisá los apoyos de ambos pies. Desmarcá los que no quieras fijar; el análisis no detecta suelo real.');
 }catch(e){reset();status(e.message,true)}finally{restore(s.time)}};
 $('feet-apply').onclick=()=>{const s=state();try{
  if(!suggestions||!s.action)throw Error('Analizá ambos pies primero.');const feet=nodes(s);ensureFree(s);const batches={};pause();
  for(const check of $('feet-review').querySelectorAll('input:checked')){const id=check.dataset.foot,interval=suggestions[id][Number(check.dataset.interval)];sample(s,interval.captureTime);const contact={...interval,target:feet[id].getWorldPosition(new Vector3()).toArray(),...($('foot-contact-rotation').checked?{rotation:feet[id].getWorldQuaternion(new Quaternion()).normalize().toArray()}: {})};(batches[id]??={pole:s.composition.ik?.[id]?.pole||[0,0,1],contacts:[]}).contacts.push(contact)}
  const count=Object.values(batches).reduce((n,b)=>n+b.contacts.length,0),ik=createPairedFootContacts(s.composition.ik,batches,Number($('foot-contact-fade').value),s.duration);validateIK(ik,s.bindings);commit(ik);status(count+' apoyos aplicados en '+Object.keys(batches).length+' pies. Revisá rodillas y alcance; Deshacer retira todo el lote.');
 }catch(e){status(e.message,true)}finally{restore(s.time)}};
 reset();return reset;
}
