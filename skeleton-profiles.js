// Naming hints, not engine Avatar/Control Rig import. Ambiguities stay unassigned.
const body={root:['root'],hips:['hips','pelvis'],spine:['spine','spine01'],chest:['spine1','spine02','chest'],upperChest:['spine2','spine03','upperchest'],neck:['neck','neck01'],head:['head']};
for(const [side,long] of [['l','left'],['r','right']]){
 for(const [role,aliases] of Object.entries({shoulder:['clavicle'+side,long+'shoulder','shoulder'+side],upperArm:['upperarm'+side,long+'arm',long+'upperarm'],lowerArm:['lowerarm'+side,long+'forearm',long+'lowerarm','forearm'+side],hand:['hand'+side,long+'hand'],upperLeg:['thigh'+side,long+'upleg',long+'upperleg'],lowerLeg:['calf'+side,long+'leg',long+'lowerleg','shin'+side],foot:['foot'+side,long+'foot'],toes:['ball'+side,'toe'+side,long+'toebase',long+'toes']}))body[role+'_'+side]=aliases;
 for(const finger of ['thumb','index','middle','ring','pinky'])for(let n=1;n<=3;n++)body[finger+n+'_'+side]=[finger+'0'+n+side,finger+n+side,long+'hand'+finger+n,long+(finger==='pinky'?'little':finger)+['','proximal','intermediate','distal'][n]];
}
const normalize=name=>name.split(/[|:]/).at(-1).replace(/^mixamorig\d*/i,'').replace(/^DEF-/i,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function humanoidRoles(bindings){
 const roles={},ambiguous=[],used=new Set();
 for(const [role,aliases] of Object.entries(body)){const candidates=[...(bindings?.nodes||[])].filter(([name,node])=>node?.isBone&&aliases.includes(normalize(name))).map(([name])=>name);if(candidates.length===1&&!used.has(candidates[0])){roles[role]=candidates[0];used.add(candidates[0])}else if(candidates.length>1)ambiguous.push(role)}
 return {roles,ambiguous};
}
export function suggestHumanoidMapping(from,to){const source=humanoidRoles(from),target=humanoidRoles(to),mapping={},missing=[];for(const [role,name] of Object.entries(source.roles)){if(target.roles[role])mapping[name]=target.roles[role];else missing.push(role)}return {mapping,missing,ambiguous:[...new Set([...source.ambiguous,...target.ambiguous])],sourceCount:Object.keys(source.roles).length,targetCount:Object.keys(target.roles).length};}
const chains={arm_l:['upperArm_l','lowerArm_l','hand_l'],arm_r:['upperArm_r','lowerArm_r','hand_r'],leg_l:['upperLeg_l','lowerLeg_l','foot_l'],leg_r:['upperLeg_r','lowerLeg_r','foot_r']},cache=new WeakMap();
export function humanoidIKChains(bindings){if(!bindings)return {};if(cache.has(bindings))return cache.get(bindings);const {roles}=humanoidRoles(bindings),result={};for(const [id,keys] of Object.entries(chains)){const names=keys.map(role=>roles[role]),nodes=names.map(name=>bindings.nodes.get(name));if(nodes.every(n=>n?.isBone)&&nodes[1].parent===nodes[0]&&nodes[2].parent===nodes[1])result[id]=names}cache.set(bindings,result);return result;}

const roleRegion=role=>['head','neck'].includes(role)?'head':/^(root|hips|upperLeg_|lowerLeg_|foot_|toes_)/.test(role)?'lower':'upper';
const regionAliases=new Map(Object.entries(body).flatMap(([role,aliases])=>aliases.map(alias=>[alias,roleRegion(role)])));
export function humanoidRegion(name){const n=normalize(name);if(regionAliases.has(n))return regionAliases.get(n);if(/^(head|neck)/.test(n))return 'head';if(/^(spine|chest|clavicle|upperarm|lowerarm|hand|index|middle|pinky|ring|thumb)/.test(n))return 'upper';if(/^(root|pelvis|thigh|calf|foot|ball)/.test(n))return 'lower';return null;}
export function skeletonCompatibility(bindings){const {roles,ambiguous}=humanoidRoles(bindings),chains=humanoidIKChains(bindings),regions={head:0,upper:0,lower:0,other:0},unclassified=[];for(const [name,node] of bindings.nodes){if(!node?.isBone)continue;const region=bindings.regions.get(name)||'other';regions[region]++;if(region==='other')unclassified.push(name)}return {recognized:Object.keys(roles).length,ambiguous,chains:Object.keys(chains),regions,unclassified};}

