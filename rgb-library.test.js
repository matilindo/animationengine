import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateRGBLibrary} from './rgb-library.js';
const entry={id:'one',name:'Captura',seconds:12.9,model:'exmr',result:'corrected_initial',file:'rgb-library/one.fbx'};
test('local library distinguishes exported and pending captures',()=>assert.equal(validateRGBLibrary({version:1,items:[entry,{...entry,id:'two',file:null}]}).length,2));
test('library rejects remote paths, traversal and duplicate identities',()=>{
 for(const file of ['https://example.com/a.fbx','../a.fbx','rgb-library/../../a.fbx'])assert.throws(()=>validateRGBLibrary({version:1,items:[{...entry,file}]}));
 assert.throws(()=>validateRGBLibrary({version:1,items:[entry,entry]}));
});
