const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {extractImages}=require('../scripts/extract-portfolio-images.cjs');
test('extracting images preserves exact bytes, metadata, unsupported formats and deduplicates files',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'zengzan-images-test-'));
 try{
  const bytes=Buffer.from([0,255,12,127,43,1]),src='data:image/jpeg;base64,'+bytes.toString('base64');
  const original={_syncId:'unchanged',updatedAt:123,fields:{title:'Original'},hero:[{src,title:{zh:'作品',en:'Work'}}],tiles:[{src}],avatar:{src:'data:image/svg+xml;base64,PHN2Zz4='}};
  const snapshot=structuredClone(original),result=extractImages(original,root);
  assert.deepEqual(original,snapshot);assert.equal(result.images,2);assert.equal(result.files,1);
  assert.equal(result.draft._syncId,original._syncId);assert.deepEqual(result.draft.fields,original.fields);
  assert.match(result.draft.hero[0].src,/^portfolio-images\/[a-f0-9]{40}-6\.jpg$/);
  assert.ok(fs.readFileSync(path.join(root,result.draft.hero[0].src)).equals(bytes));
  assert.equal(result.draft.tiles[0].src,result.draft.hero[0].src);assert.equal(result.draft.avatar.src,original.avatar.src);
  assert.equal(extractImages(result.draft,root).images,0);
 }finally{
  assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));assert.ok(path.basename(root).startsWith('zengzan-images-test-'));
  fs.rmSync(root,{recursive:true,force:true});
 }
});
