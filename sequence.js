import {AnimationClip,Quaternion,QuaternionKeyframeTrack,VectorKeyframeTrack,InterpolateDiscrete} from 'three';
import {validateClip,targetOf} from './animation-tools.js';
import {beforeFloat32} from './pose-keys.js';

// Bake two base clips into one independent sequence. Missing channels use rest pose.
export function sequenceClips(first,second,overlap,bindings,mode='smooth',alignTrack=''){
 validateClip(first,bindings);validateClip(second,bindings);
 if(!Number.isFinite(overlap)||overlap<0||overlap>Math.min(first.duration,second.duration)||!['linear','smooth'].includes(mode))throw Error('La transición debe estar entre cero y la duración del clip más corto.');
 const start=first.duration-overlap,duration=start+second.duration;
 if(duration>3600)throw Error('La secuencia supera una hora.');
 const a=new Map(first.tracks.map(t=>[t.name,t])),b=new Map(second.tracks.map(t=>[t.name,t])),names=[...new Set([...a.keys(),...b.keys()])];
 let offset=[0,0,0];
 if(alignTrack){const x=a.get(alignTrack),y=b.get(alignTrack);if(!x||!y||targetOf(alignTrack).propertyName!=='position'||x.ValueTypeName!=='vector'||y.ValueTypeName!=='vector')throw Error('La alineación requiere la misma pista de posición en ambos clips.');const av=Array.from(x.createInterpolant().evaluate(start)),bv=Array.from(y.createInterpolant().evaluate(0));offset=[av[0]-bv[0],0,av[2]-bv[2]]}
 const samples=[0,start,first.duration,duration];
 for(let n=0;n<=Math.ceil(duration*30);n++)samples.push(Math.min(n/30,duration));
 if(!overlap&&start>0)samples.push(beforeFloat32(start));
 for(const [clip,offset] of [[first,0],[second,start]])for(const track of clip.tracks){for(const time of track.times){const at=time+offset;if(at<=duration){samples.push(at);if(track.getInterpolation()===InterpolateDiscrete&&at>0)samples.push(beforeFloat32(at))}}}
 const times=[...new Set(samples.map(Math.fround))].sort((x,y)=>x-y);
 const width=names.reduce((sum,name)=>sum+(targetOf(name).propertyName==='quaternion'?4:3),0);
 if(names.length>2000||times.length>100000||times.length*width>5000000)throw Error('Secuencia demasiado grande; recortá los clips antes de unirlos.');
 const tracks=names.map(name=>{const sourceA=a.get(name),sourceB=b.get(name),ia=sourceA?.createInterpolant(),ib=sourceB?.createInterpolant(),target=targetOf(name),rest=bindings.rest.get(target.nodeName+'.'+target.propertyName),values=[];
  for(const time of times){const av=ia?Array.from(ia.evaluate(Math.min(time,first.duration))):rest,bv=ib?Array.from(ib.evaluate(Math.max(0,time-start))):rest;
   if(name===alignTrack){bv[0]+=offset[0];bv[2]+=offset[2]}
   let weight=overlap?Math.max(0,Math.min(1,(time-start)/overlap)):(time<Math.fround(start)?0:1);if(mode==='smooth')weight=weight*weight*(3-2*weight);
   const value=target.propertyName==='quaternion'?new Quaternion().fromArray(av).slerp(new Quaternion().fromArray(bv),weight).normalize().toArray():av.map((v,i)=>v+(bv[i]-v)*weight);values.push(...value);
  }
  return new (target.propertyName==='quaternion'?QuaternionKeyframeTrack:VectorKeyframeTrack)(name,times,values);
 });
 return new AnimationClip('Secuencia',duration,tracks);
}
