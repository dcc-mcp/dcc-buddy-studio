import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
export const provenance=JSON.parse(await readFile(join(root,'compute-provenance.json'),'utf8'));
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function checkedArtifact(name,base=join(root,'runtime')){
  const spec=provenance.artifacts[name];
  if(!spec)throw Error('Unknown locked artifact');
  const data=await readFile(join(base,name));
  if(sha256(data)!==spec.sha256)throw Error('Digest mismatch: '+name);
  return data;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [source,mode='all']=process.argv.slice(2);
  if(!source||!['all','wasm','native'].includes(mode))throw Error('Usage: npm run stage:kernel -- <proof root> [all|wasm|native]');
  const selected=Object.entries(provenance.artifacts).filter(([name])=>mode==='all'||name.endsWith(mode==='wasm'?'.wasm':'.exe'));
  // Check all requested inputs before writing any staged artifact.
  const files=await Promise.all(selected.map(async([name,spec])=>{
    const bytes=await readFile(resolve(source,spec.path));
    if(sha256(bytes)!==spec.sha256)throw Error('Digest mismatch: '+name);
    return [name,bytes];
  }));
  await mkdir(join(root,'runtime'),{recursive:true});
  for(const [name,bytes] of files){await writeFile(join(root,'runtime',name),bytes);console.log(name,bytes.length,sha256(bytes))}
}
