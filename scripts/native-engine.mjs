import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {checkedArtifact} from './stage-kernel.mjs';
export async function nativeEngine(name,operations){
 await checkedArtifact(name);
 return {invoke(req){
  const id=req.domain+'.'+req.command;
  if(req.command!=='capabilities'&&!operations.includes(id))throw Error('Operation outside the local recipe: '+id);
  const args=req.command==='capabilities'?['capabilities']:[req.domain,req.command,'-'];
  const p=spawnSync(resolve('runtime',name),args,{input:req.command==='capabilities'?undefined:JSON.stringify(req.arguments),encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:32*1024*1024});
  if(p.error)throw p.error;
  if(p.status!==0)throw Error('Compute refused: '+(p.stderr||String(p.status)));
  return JSON.parse(p.stdout);
 }};
}
