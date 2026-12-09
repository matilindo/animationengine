// Suggestions only: lowest observed height is not a known floor.
export function suggestFootContacts(samples,{heightTolerance=.03,speedThreshold=.08,minDuration=.15}={}){
 if(!Array.isArray(samples)||samples.length<2||samples.length>1801||![heightTolerance,speedThreshold,minDuration].every(n=>Number.isFinite(n)&&n>0))throw Error('Muestras o umbrales de apoyo inválidos.');
 for(let i=0;i<samples.length;i++){const s=samples[i];if(!s||!Number.isFinite(s.time)||s.time<0||(i&&s.time<=samples[i-1].time)||!Array.isArray(s.position)||s.position.length!==3||!s.position.every(Number.isFinite))throw Error('Trayectoria del pie inválida.');}
 const floor=Math.min(...samples.map(s=>s.position[1])),distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),active=samples.map((s,i)=>{const before=samples[Math.max(0,i-1)],after=samples[Math.min(samples.length-1,i+1)],speed=Math.max(i?distance(before.position,s.position)/(s.time-before.time):0,i<samples.length-1?distance(s.position,after.position)/(after.time-s.time):0);return s.position[1]<=floor+heightTolerance&&speed<=speedThreshold});
 const intervals=[];let start=-1;
 for(let i=0;i<=samples.length;i++){if(i<samples.length&&active[i]){if(start<0)start=i}else if(start>=0){const end=i-1;if(samples[end].time-samples[start].time>=minDuration)intervals.push({start:samples[start].time,end:samples[end].time,captureTime:(samples[start].time+samples[end].time)/2});start=-1}}
 return {floor,intervals};
}
