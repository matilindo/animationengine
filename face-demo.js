import * as THREE from 'three';

// Original procedural bust: no downloaded character, textures or facial rig.
const clamp=THREE.MathUtils.clamp,skin=0xc78e70,hair=0x302522;
function surface(n,m,point){
 const positions=[],indices=[];
 for(let v=0;v<=m;v++)for(let u=0;u<=n;u++)positions.push(...point(u/n,v/m));
 for(let v=0;v<m;v++)for(let u=0;u<n;u++){const a=v*(n+1)+u,b=a+n+1;indices.push(a,b,a+1,b,b+1,a+1);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();const normal=g.attributes.normal;for(let i=0;i<normal.count;i++){const v=new THREE.Vector3().fromBufferAttribute(normal,i);if(v.lengthSq()<1e-10)normal.setXYZ(i,0,0,1);}return g;
}
export function makeFaceDemo(){
 const root=new THREE.Group();root.name='RostroDemo';
 function mesh(name,geometry,color,position=[0,0,0],morphs={},roughness=.6){
  const base=geometry.attributes.position;geometry.morphAttributes.position=[];
  for(const [key,deform] of Object.entries(morphs)){const attr=base.clone();for(let i=0;i<attr.count;i++){const v=new THREE.Vector3().fromBufferAttribute(base,i);deform(v);attr.setXYZ(i,v.x,v.y,v.z);}attr.name=key;geometry.morphAttributes.position.push(attr);}
  const node=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness,side:THREE.DoubleSide}));node.name=name;node.position.set(...position);root.add(node);return node;
 }
 function oval(name,color,position,size,morphs={},roughness=.6){const g=new THREE.SphereGeometry(1,36,24);g.scale(...size);return mesh(name,g,color,position,morphs,roughness);}
 const lower=v=>clamp((-v.y+.04)/.48,0,1);
 const headGeometry=new THREE.SphereGeometry(1,56,40),headPos=headGeometry.attributes.position;
 for(let i=0;i<headPos.count;i++){
  let x=headPos.getX(i),y=headPos.getY(i),z=headPos.getZ(i);
  x*=.385*(1-.22*Math.pow(Math.max(0,-y),.8));z*=.335;y*=.575;
  if(z>0)z+=.018*Math.exp(-Math.pow((y+.08)/.2,2))*Math.exp(-Math.pow((Math.abs(x)-.23)/.13,2));
  headPos.setXYZ(i,x,y,z);
 }
 headGeometry.computeVertexNormals();const hn=headGeometry.attributes.normal;for(let i=0;i<hn.count;i++)if(Math.hypot(hn.getX(i),hn.getY(i),hn.getZ(i))<.001)hn.setXYZ(i,0,Math.sign(headPos.getY(i))||1,0);
 const headMorphs={jawOpen:v=>{const w=lower(v);v.y-=.095*w;v.z-=.018*w;},jawLeft:v=>v.x+=.045*lower(v),jawRight:v=>v.x-=.045*lower(v),cheekPuff:v=>{if(v.z>0)v.z+=.025*Math.exp(-Math.pow((v.y+.04)/.16,2))*Math.min(1,Math.abs(v.x)/.2);}};
 for(const [side,s] of [['Left',1],['Right',-1]]){
  const cheek=v=>Math.exp(-Math.pow((v.x-s*.22)/.12,2)-Math.pow((v.y+.06)/.13,2))*Math.max(0,v.z)/.34;
  headMorphs['cheekSquint'+side]=v=>v.y+=.018*cheek(v);
  headMorphs['mouthSmile'+side]=v=>{const w=cheek(v);v.y+=.024*w;v.x+=s*.01*w;};
 }
 oval('Cuello',skin,[0,.92,-.025],[.16,.30,.17]);
 oval('Hombros',0x233b4c,[0,.55,-.04],[.68,.27,.28]);
 oval('Camiseta',0x28333a,[0,.76,.015],[.25,.13,.22]);
 const head=mesh('Rostro',headGeometry,skin,[0,1.57,0],headMorphs),colors=[],baseColor=new THREE.Color(skin),blush=new THREE.Color(0xb57267);
 for(let i=0;i<headPos.count;i++){const x=headPos.getX(i),y=headPos.getY(i),z=headPos.getZ(i),w=.24*Math.exp(-Math.pow((Math.abs(x)-.22)/.13,2)-Math.pow((y+.06)/.12,2))*Math.max(0,z)/.34,c=baseColor.clone().lerp(blush,w);colors.push(c.r,c.g,c.b);}
 headGeometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));head.material.vertexColors=true;head.material.color.set(0xffffff);
 for(const [side,s] of [['Left',1],['Right',-1]]){oval('Oreja'+side,skin,[s*.375,1.60,-.015],[.066,.12,.048]);oval('OrejaInterior'+side,0xa96b58,[s*.403,1.60,.021],[.027,.072,.014]);}
 const cap=surface(80,24,(u,v)=>{const phi=u*Math.PI*2,front=Math.max(0,Math.sin(phi)),theta=v*(1.68-.65*front),wave=.008*Math.sin(phi*10+theta*5)*Math.sin(theta);return [(.397+wave)*Math.sin(theta)*Math.cos(phi),1.59+.59*Math.cos(theta),(.352+wave)*Math.sin(theta)*Math.sin(phi)];});
 mesh('Cabello',cap,hair);
 oval('PuenteNariz',skin,[0,1.615,.326],[.042,.12,.060]);oval('PuntaNariz',0xcb9273,[0,1.515,.386],[.063,.049,.059]);
 for(const s of [-1,1]){oval('AlaNariz'+(s>0?'L':'R'),skin,[s*.045,1.495,.361],[.036,.027,.038]);oval('FosaNasal'+(s>0?'L':'R'),0x613a32,[s*.033,1.477,.391],[.014,.008,.008]);}
 for(const [side,s] of [['Left',1],['Right',-1]]){
  const center=[s*.169,1.69,.302],blink='eyeBlink'+side,squint='eyeSquint'+side,wide='eyeWide'+side;
  const eyes={[blink]:v=>v.y*=.12,[squint]:v=>v.y*=.90,[wide]:v=>v.y*=1.22};
  oval('Ojo'+side,0xf0ebe4,center,[.111,.045,.035],eyes,.28);
  const gaze={['eyeLookIn'+side]:v=>v.x-=s*.027,['eyeLookOut'+side]:v=>v.x+=s*.027,['eyeLookUp'+side]:v=>v.y+=.015,['eyeLookDown'+side]:v=>v.y-=.015};
  oval('IrisBorde'+side,0x253c38,[center[0],center[1],.334],[.035,.035,.007],{...eyes,...gaze},.26);
  oval('Iris'+side,0x638274,[center[0],center[1],.338],[.029,.029,.004],{...eyes,...gaze},.26);
  oval('Pupila'+side,0x141b20,[center[0],center[1],.341],[.014,.018,.003],{...eyes,...gaze},.22);
  for(const upper of [true,false]){
   const sign=upper?1:-1,lid=surface(40,5,(u,v)=>{const a=u*Math.PI,arc=Math.sin(a);return [.113*Math.cos(a),sign*(.044+v*.035)*arc,.025+(1-v)*.018*arc];});
   const morphs={[blink]:v=>{const arc=Math.sqrt(Math.max(0,1-(v.x/.113)**2)),w=clamp(1-(Math.abs(v.y)/Math.max(.001,arc)-.044)/.035,0,1);v.y-=sign*.043*arc*w;},[wide]:v=>v.y*=1.18,[squint]:v=>v.y*=.72};
   mesh((upper?'ParpadoSuperior':'ParpadoInferior')+side,lid,skin,center,morphs);
  }
  const brow=surface(32,3,(u,v)=>[(u-.5)*.24,.025*Math.sin(u*Math.PI)+(v-.5)*.025,.012*Math.sin(u*Math.PI)]);
  mesh('Ceja'+side,brow,hair,[s*.17,1.79,.31],{browInnerUp:v=>v.y+=.055*clamp(.5-s*v.x/.24,0,1),['browOuterUp'+side]:v=>v.y+=.05*clamp(.5+s*v.x/.24,0,1),['browDown'+side]:v=>{v.y-=.035;v.x-=s*.012;}});
 }
 const mouthWidth=.145,mouthY=1.337,mouthZ=.317;
 const mouthMorphs={jawOpen:v=>{const h=clamp(v.y/.022,-1,1);v.y+=.065*h-.06;},jawLeft:v=>v.x+=.035,jawRight:v=>v.x-=.035,mouthPucker:v=>{v.x*=.60;v.z+=.035;},mouthFunnel:v=>{v.x*=.75;v.y*=1.9;v.z+=.025;},mouthClose:v=>v.y*=.35,mouthPressLeft:v=>{if(v.x>0)v.y*=.5;},mouthPressRight:v=>{if(v.x<0)v.y*=.5;},mouthLeft:v=>v.x+=.035,mouthRight:v=>v.x-=.035,mouthShrugUpper:v=>{if(v.y>0)v.y+=.018;},mouthShrugLower:v=>{if(v.y<0)v.y+=.015;}};
 for(const [side,s] of [['Left',1],['Right',-1]]){
  const w=v=>clamp(s*v.x/mouthWidth,0,1);
  mouthMorphs['mouthSmile'+side]=v=>{const a=w(v);v.x+=s*.025*a;v.y+=.04*a*a;};mouthMorphs['mouthFrown'+side]=v=>v.y-=.03*w(v)**2;
  mouthMorphs['mouthStretch'+side]=v=>v.x+=s*.035*w(v);mouthMorphs['mouthUpperUp'+side]=v=>{if(v.y>0)v.y+=.022*clamp(.5+s*v.x/mouthWidth,0,1);};mouthMorphs['mouthLowerDown'+side]=v=>{if(v.y<0)v.y-=.03*clamp(.5+s*v.x/mouthWidth,0,1);};
 }
 const cavity=surface(64,8,(u,v)=>{const a=u*Math.PI*2;return [mouthWidth*v*Math.cos(a),.008*v*Math.sin(a),.009];});
 mesh('InteriorBoca',cavity,0x321d23,[0,mouthY,mouthZ],mouthMorphs,.95);
 const lips=surface(64,5,(u,v)=>{const a=u*Math.PI*2,sy=Math.sin(a),outer=sy>0?.027:.032;return [(mouthWidth+.012*v)*Math.cos(a),(.008+(outer-.008)*v)*sy,.012+.012*Math.sin(v*Math.PI)];});
 mesh('Labios',lips,0x9d5052,[0,mouthY,mouthZ],mouthMorphs,.48);
 mesh('DientesSuperiores',new THREE.BoxGeometry(.185,.001,.012,6,1,1),0xe9dfca,[0,mouthY-.002,mouthZ+.011],{jawOpen:v=>v.y=v.y*25-.012},.4);
 const idle=new THREE.AnimationClip('Base facial · 60 s',60,[new THREE.QuaternionKeyframeTrack('RostroDemo.quaternion',[0,60],[0,0,0,1,0,0,0,1])]);
 root.userData.demo='AnimationEngine original stylized facial bust';return {root,clip:idle};
}
