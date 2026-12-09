import * as C from 'cannon-es';
const vector=(v,limit=20)=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<=limit);
export function validatePhysicsEffects({wind=[0,0,0],impact=null,obstacle=null}={},duration){
 if(!vector(wind))throw Error('Viento: componentes entre -20 y 20.');
 if(impact){if(!['hit','pulse'].includes(impact.type)||!Number.isFinite(impact.time)||impact.time<0||impact.time>=duration||!Number.isFinite(impact.strength)||impact.strength<0||impact.strength>20||!vector(impact.direction)||Math.hypot(...impact.direction)<1e-8||!vector(impact.center)||!Number.isFinite(impact.radius)||impact.radius<=0||impact.radius>20||!['hips','head','hand_l','hand_r'].includes(impact.target))throw Error('Impacto inválido: tiempo dentro del clip, fuerza 0–20 y radio positivo.');}
 if(obstacle&&(!vector(obstacle.position)||!vector(obstacle.size)||obstacle.size.some(n=>n<=0)))throw Error('Obstáculo: posición -20–20 y tamaño positivo hasta 20.');
 return {wind,impact,obstacle};
}
export function createPhysicsEffects(world,entries,unit,origin,floorY,settings,duration){
 const {wind,impact,obstacle}=validatePhysicsEffects(settings,duration),report={impactApplied:false,affectedBodies:0,obstacleContacts:0,obstacle:null};let solid;
 if(obstacle){const position=new C.Vec3(origin.x+obstacle.position[0]*unit,floorY+obstacle.position[1]*unit,origin.z+obstacle.position[2]*unit),size=obstacle.size.map(v=>v*unit);solid=new C.Body({mass:0,shape:new C.Box(new C.Vec3(...size.map(v=>v/2))),position,collisionFilterGroup:1,collisionFilterMask:-1});world.addBody(solid);report.obstacle={position:position.toArray(),size};}
 return {report,step(time){
 for(const {body} of entries)body.applyForce(new C.Vec3(...wind.map(v=>v*unit*body.mass)));
 if(impact&&!report.impactApplied&&time+1e-9>=impact.time){report.impactApplied=true;const center=new C.Vec3(origin.x+impact.center[0]*unit,floorY+impact.center[1]*unit,origin.z+impact.center[2]*unit);
 for(const {body,role} of entries){let direction,falloff=1;if(impact.type==='hit'){if(role!==impact.target)continue;direction=new C.Vec3(...impact.direction);direction.normalize()}else{direction=body.position.vsub(center);const distance=direction.length();if(distance>impact.radius*unit)continue;falloff=1-distance/(impact.radius*unit);if(distance<1e-8){direction=new C.Vec3(...impact.direction);direction.normalize()}else direction.scale(1/distance,direction)}body.applyImpulse(direction.scale(impact.strength*unit*body.mass*falloff));report.affectedBodies++}
 }},afterStep(){if(solid)for(const contact of world.contacts)if(contact.bi===solid||contact.bj===solid)report.obstacleContacts++}};
}
