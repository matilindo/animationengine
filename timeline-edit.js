export function adjustLayerTiming(layer,delta,mode,duration){
  if(!Number.isFinite(delta)||!Number.isFinite(duration)||duration<=0||!['move','start','end'].includes(mode))throw Error('Ajuste temporal inválido.');
  const minimum=Math.min(1/30,duration),start=layer.start??0,length=layer.length??duration;
  const end=Math.min(duration,Math.max(minimum,start+length));
  let nextStart=Math.max(0,Math.min(start,duration-minimum)),nextEnd=end;
  if(mode==='move'){const size=Math.min(length,duration);nextStart=Math.max(0,Math.min(start+delta,duration-size));nextEnd=nextStart+size}
  if(mode==='start')nextStart=Math.max(0,Math.min(start+delta,end-minimum));
  if(mode==='end')nextEnd=Math.max(nextStart+minimum,Math.min(duration,start+length+delta));
  return {...layer,start:nextStart,length:nextEnd-nextStart};
}
