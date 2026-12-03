const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const extensions={jpeg:'jpg',jpg:'jpg',png:'png',webp:'webp',gif:'gif',avif:'avif',bmp:'bmp',apng:'apng','x-icon':'ico',ico:'ico'};
function extractImages(input,root){
 const draft=structuredClone(input),files=new Map();let count=0;
 function visit(value){
  if(!value||typeof value!=='object')return;
  for(const [key,item] of Object.entries(value)){
   if(key==='src'&&typeof item==='string'){
    const match=/^data:image\/([a-z0-9.+-]+);base64,([a-z0-9+/=]+)$/i.exec(item);
    if(!match||!extensions[match[1].toLowerCase()])continue;
    const bytes=Buffer.from(match[2],'base64');
    const sha=crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    const relative=`portfolio-images/${sha}-${bytes.length}.${extensions[match[1].toLowerCase()]}`;
    const file=path.join(root,relative);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    if(fs.existsSync(file)){if(!fs.readFileSync(file).equals(bytes))throw Error('Existing image differs: '+relative)}
    else fs.writeFileSync(file,bytes);
    value[key]=relative;files.set(relative,bytes.length);count++;
   }else visit(item);
  }
 }
 visit(draft);return {draft,images:count,files:files.size,bytes:[...files.values()].reduce((a,b)=>a+b,0)};
}
if(require.main===module){
 const file=path.resolve(process.argv[2]||'portfolio-data.json');
 const before=fs.readFileSync(file),result=extractImages(JSON.parse(before),path.dirname(file));
 const after=JSON.stringify(result.draft)+'\n';fs.writeFileSync(file,after);
 console.log(JSON.stringify({images:result.images,uniqueFiles:result.files,imageBytes:result.bytes,beforeBytes:before.length,afterBytes:Buffer.byteLength(after)}));
}
module.exports={extractImages};
