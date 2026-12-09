import {nameFBXSkinHelpers} from './fbx-skin-helpers.js';
import {LoadingManager,Texture,TextureLoader} from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';

// Only embedded images: never resolve paths from an imported file on the network.
export function embeddedTextureHandler(loader=new TextureLoader()){
 const pending=[],urls=new Set(),textures=new Set();let omitted=0;
 const handler={path:'',setPath(path){this.path=path;return this},load(url){
  if(typeof url!=='string'||!(/^(blob:|data:image\/)/.test(url))){omitted++;return new Texture()}
  if(url.startsWith('blob:'))urls.add(url);
  let resolve;pending.push(new Promise(done=>{resolve=done}));
  try{const texture=loader.load(url,()=>resolve(),undefined,()=>{omitted++;resolve()});textures.add(texture);return texture}catch{omitted++;resolve();return new Texture()}
 }};
 return {handler,async ready(){await Promise.all(pending)},get omitted(){return omitted},dispose(){for(const url of urls)URL.revokeObjectURL(url);for(const texture of textures)texture.dispose()}};
}

export async function parseFBXCharacter(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<20||buffer.byteLength>100*1024*1024)throw Error('FBX vacío o mayor de 100 MB.');
 const images=embeddedTextureHandler(),manager=new LoadingManager();manager.addHandler(/.*/,images.handler);
 try{const root=new FBXLoader(manager).parse(buffer,'');nameFBXSkinHelpers(root);await images.ready();return {root,images}}catch(error){await images.ready();images.dispose();throw error}
}

