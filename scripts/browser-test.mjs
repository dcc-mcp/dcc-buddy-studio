import fs from 'node:fs';
import {spawn} from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const out=path.resolve('out/browser'),prof=path.resolve('.browser-tests',Date.now().toString());fs.mkdirSync(prof,{recursive:true});fs.mkdirSync(out,{recursive:true});
const server=spawn(process.execPath,['scripts/serve.mjs'],{windowsHide:true,stdio:['ignore','pipe','inherit']});
let chrome,ws;
try {
 const origin=await new Promise((resolve,reject)=>{server.once('error',reject);server.stdout.once('data',data=>resolve(String(data).trim()));server.once('exit',()=>reject(Error('Server exited')))});
 assert(origin.startsWith('http://127.0.0.1:'));const url=origin+'/';
 chrome=spawn(process.env.STUDIO_CHROME||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+prof,'--window-size=1440,900',url],{windowsHide:true,stdio:'ignore'});
 let port;
 for(let i=0;i<100;i++){try{port=fs.readFileSync(path.join(prof,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0];break}catch{await delay(150)}}
 assert(port,'Chrome CDP unavailable');let info;
 for(let i=0;i<30;i++){let a=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();info=a.find(x=>x.type==='page'&&x.url.startsWith(url));if(info)break;await delay(200)}
 assert(info,'page missing');ws=new WebSocket(info.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});
 let id=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id&&pending.has(x.id)){const p=pending.get(x.id);pending.delete(x.id);x.error?p.reject(x.error):p.resolve(x.result)}else if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails.text+': '+(x.params.exceptionDetails.exception?.description??''));};
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{const i=++id;pending.set(i,{resolve,reject});ws.send(JSON.stringify({id:i,method,params}))});
 await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 async function ev(expression){const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 async function wait(expression){for(let i=0;i<200;i++){const r=await ev(expression);if(r)return r;await delay(150)}throw Error(JSON.stringify({expression,status:await ev('document.getElementById("status")?.textContent'),errors}))}
 await wait('!!document.getElementById("run")&&!document.getElementById("run").disabled&&!!window.studioSnapshot');
 async function compute(){
  await ev('document.getElementById("run").click()');
  await wait('!document.getElementById("run").disabled&&!document.getElementById("export").disabled');
  const result=await ev('window.fullExport()');assert(result.receipt.faces>0);
  for(const artifact of result.handoff.artifacts){
   const bytes=artifact.format==='glb'?Buffer.from(result.glb,'base64'):artifact.format==='usda'?Buffer.from(result.usd):Buffer.from(result.png[artifact.name.replace('.png','')],'base64');
   assert.equal(createHash('sha256').update(bytes).digest('hex'),artifact.sha256);
  }
  return result;
 }
 const v1=await compute();
 assert.equal(v1.handoff.source_revision,'stone-pillar-r1');assert.equal(v1.receipt.faces,266);assert(v1.receipt.base_map&&v1.receipt.normal_map&&v1.receipt.roughness_map);
 await ev('(()=>{const x=document.getElementById("radius");x.value="0.45";x.dispatchEvent(new Event("change"));const h=document.getElementById("height");h.value="35";h.dispatchEvent(new Event("change"))})()');
 assert.equal(await ev('document.getElementById("export").disabled'),true);
 const v2=await compute();
 assert.equal(v2.handoff.source_revision,'stone-pillar-r3');assert.equal(v2.receipt.faces,254);
 const normal=e=>e.handoff.artifacts.find(x=>x.name==='normal.png').sha256;
 assert.notEqual(normal(v1),normal(v2));
 await ev('document.getElementById("undo").click();document.getElementById("undo").click()');assert.equal(await ev('window.studioSnapshot().cursor'),0);
 const rolled=await compute();assert.equal(rolled.handoff.source_revision,v1.handoff.source_revision);assert.equal(rolled.receipt.faces,v1.receipt.faces);assert.equal(normal(rolled),normal(v1));assert.equal(rolled.handoff.recipe_sha256,v1.handoff.recipe_sha256);
 await ev('document.getElementById("redo").click();document.getElementById("redo").click()');
 const redo=await compute();assert.equal(normal(redo),normal(v2));assert.equal(redo.receipt.faces,v2.receipt.faces);

 const downloadDir=path.join(prof,'downloads');fs.mkdirSync(downloadDir);
 await cdp('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir});
 await ev('document.getElementById("save-recipe").click()');
 const saved=path.join(downloadDir,'scene-recipe.json');
 for(let i=0;i<100&&!fs.existsSync(saved);i++)await delay(100);
 assert(fs.existsSync(saved),'Recipe download did not finish');
 const savedDoc=JSON.parse(fs.readFileSync(saved,'utf8'));
 assert.deepEqual(savedDoc,await ev('window.studioSnapshot()'));
 await ev('document.getElementById("undo").click()');assert.notEqual(await ev('window.studioSnapshot().cursor'),savedDoc.cursor);
 const {root}=await cdp('DOM.getDocument');
 const {nodeId}=await cdp('DOM.querySelector',{nodeId:root.nodeId,selector:'#load-recipe'});
 await cdp('DOM.setFileInputFiles',{nodeId,files:[saved]});
 await wait('window.studioSnapshot().cursor==='+savedDoc.cursor);
 assert.deepEqual(await ev('window.studioSnapshot()'),savedDoc);
 assert.equal(await ev('document.getElementById("export").disabled'),true);
 const reopened=await compute();assert.equal(normal(reopened),normal(redo));assert.equal(reopened.receipt.faces,redo.receipt.faces);
 fs.copyFileSync(saved,path.join(out,'scene-recipe.json'));
const shot=await cdp('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,'studio-viewport.png'),Buffer.from(shot.data,'base64'));
 const gpu=await ev('document.getElementById("gpu").textContent');
 const receipt={gpu,v1:{glb:v1.receipt,handoff:v1.handoff},v2:{glb:v2.receipt,handoff:v2.handoff},rollback:{glb:rolled.receipt,handoff:rolled.handoff},redo:{glb:redo.receipt,handoff:redo.handoff},reopened:{glb:reopened.receipt,handoff:reopened.handoff},recipe_saved_reopened:true,errors};
 assert.equal(errors.length,0);
 fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2));
 fs.writeFileSync(path.join(out,'limestone-pillar.glb'),Buffer.from(redo.glb,'base64'));fs.writeFileSync(path.join(out,'limestone-pillar.usda'),redo.usd);
 for(const [name,bytes] of Object.entries(redo.png))fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(bytes,'base64'));
 console.log(JSON.stringify({gpu,source:v1.receipt.faces,edited:v2.receipt.faces,rollback:rolled.receipt.faces,redo:redo.receipt.faces,normalChanged:normal(v1)!==normal(v2),recipeSavedReopened:true,errors}));
}catch(e){console.error(e);process.exitCode=1}
finally{ws?.close();chrome?.kill();server.kill()}
