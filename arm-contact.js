import {Vector3} from 'three';
// Closest points on two finite segments, including parallel/zero-length cases.
export function segmentContact(a,b,c,d,radius,fallback){
 const u=b.clone().sub(a),v=d.clone().sub(c),w=a.clone().sub(c);
 const A=u.dot(u),B=u.dot(v),C=v.dot(v),D=u.dot(w),E=v.dot(w),clamp=x=>Math.max(0,Math.min(1,x));
 let s=0,t=0;
 if(A<1e-16)t=C?clamp(E/C):0;
 else if(C<1e-16)s=clamp(-D/A);
 else{const denom=A*C-B*B;s=denom>1e-12*A*C?clamp((B*E-C*D)/denom):0;t=(B*s+E)/C;if(t<0){t=0;s=clamp(-D/A)}else if(t>1){t=1;s=clamp((B-D)/A)}}
 const delta=a.clone().addScaledVector(u,s).sub(c.clone().addScaledVector(v,t)),distance=delta.length();
 if(distance>=radius)return new Vector3();
 if(distance>1e-8)return delta.multiplyScalar((radius-distance)/distance);
 delta.crossVectors(u,v);
 if(delta.lengthSq()<1e-12)delta.copy(fallback);
 if(delta.dot(fallback)<0)delta.negate();
 return delta.normalize().multiplyScalar(radius);
}
