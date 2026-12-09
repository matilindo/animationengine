import {nameFBXSkinHelpers} from './fbx-skin-helpers.js';
import {LoadingManager,Texture} from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
// Animation import does not require textures. Do not fetch any referenced files.
export function parseFBXAnimation(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<20||buffer.byteLength>100*1024*1024)throw Error('FBX vacío o mayor de 100 MB.');
 const manager=new LoadingManager(),urls=[];
 manager.addHandler(/.*/,{path:'',setPath(path){this.path=path;return this},load(url){if(typeof url==='string'&&url.startsWith('blob:'))urls.push(url);return new Texture()}});
 try{const root=new FBXLoader(manager).parse(buffer,'');nameFBXSkinHelpers(root);return root}finally{for(const url of urls)URL.revokeObjectURL(url)}
}

