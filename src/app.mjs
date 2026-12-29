import * as THREE from 'three';import {geometry,material,canvasFor,assetBundle,usda} from './full-export.mjs';import {channelBytes} from './pipeline.mjs';import {createDocument,readDocument,activeRevision,sourceRevision,editDocument,undo,redo,buildHandoff} from './document.mjs';
const $=id=>document.getElementById(id),plan=await(await fetch('./fixtures/full-plan.json')).json(),materialInput=await(await fetch('./fixtures/material.json')).json();let doc=createDocument(plan),computedRevision=null,busy=false,ready=false,viewReady=false,result=null,mat=null,views=[],angle=.45,tilt=.22,zoom=1,drag=null;
$('planInfo').textContent=plan.sections.length+' 截面 · 2 m · '+plan.samples+' 环向采样';$('height').value=plan.height_mm;$('ratio').value=plan.target_ratio*100;$('heightText').textContent=plan.height_mm+' mm';$('ratioText').textContent=plan.target_ratio*100+'%';
function mark(id,text){$(id).classList.add('done');$(id).querySelector('.dot').textContent='✓';$(id).querySelector('.detail').textContent=text}
function status(text,err){$('status').textContent=text;$('status').classList.toggle('error',!!err)}
async function view(id){const canvas=$(id),renderer=new THREE.WebGPURenderer({canvas,antialias:true});await renderer.init();renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));const scene=new THREE.Scene();scene.background=new THREE.Color(0x22272d);const camera=new THREE.PerspectiveCamera(36,1,.01,100);camera.position.set(3.4,2.15,4.9);camera.lookAt(0,1,0);const root=new THREE.Group();scene.add(root);
 scene.add(new THREE.HemisphereLight(0xf4f5ff,0x6e6a62,1.8));const key=new THREE.DirectionalLight(0xfff1d9,3.4);key.position.set(-3,4,4);scene.add(key);const fill=new THREE.DirectionalLight(0x91cce3,1.3);fill.position.set(3,2,-3);scene.add(fill);
 const floor=new THREE.Mesh(new THREE.CircleGeometry(1.15,48),new THREE.MeshStandardMaterial({color:0x353b40,metalness:.06,roughness:.84}));floor.rotation.x=-Math.PI/2;floor.position.y=-.008;scene.add(floor);const g=new THREE.GridHelper(2.3,12,0x4e626b,0x38444b);g.position.y=-.012;scene.add(g);
 const v={canvas,renderer,scene,camera,root,mesh:null,wire:null};views.push(v);new ResizeObserver(()=>render(v)).observe(canvas);canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(!drag)return;angle+=(e.clientX-drag.x)*.01;tilt=Math.max(-.4,Math.min(.4,tilt+(e.clientY-drag.y)*.004));drag={x:e.clientX,y:e.clientY};renderAll()};canvas.onpointerup=canvas.onpointercancel=()=>drag=null;canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(.7,Math.min(1.8,zoom*Math.exp(e.deltaY*.001)));renderAll()};return v;}
function render(v){const w=v.canvas.clientWidth,h=v.canvas.clientHeight;if(!w||!h)return;v.renderer.setSize(w,h,false);v.camera.aspect=w/h;v.camera.position.set(Math.sin(angle)*5.0*zoom,2.2+tilt*4,Math.cos(angle)*5.0*zoom);v.camera.lookAt(0,1,0);v.camera.updateProjectionMatrix();v.renderer.render(v.scene,v.camera)}
const renderAll=()=>views.forEach(render);
function setMesh(v,o,surface){if(v.mesh){v.root.remove(v.mesh,v.wire);v.mesh.geometry.dispose();v.wire.geometry.dispose();v.wire.material.dispose()}const geo=geometry(o,surface);v.mesh=new THREE.Mesh(geo,mat);v.wire=new THREE.LineSegments(new THREE.WireframeGeometry(geo),new THREE.LineBasicMaterial({color:0x233533,transparent:true,opacity:.8}));v.mesh.rotation.x=v.wire.rotation.x=-Math.PI/2;v.wire.visible=$('wire').checked;v.root.add(v.mesh,v.wire);render(v)}
function maps(m){const ch=channelBytes(m.data);for(const [id,k] of [['base','base'],['normal','normal'],['rough','rough'],['heightMap','height']]){const c=$(id),src=canvasFor(ch[k]);c.width=c.height=128;c.getContext('2d').drawImage(src,0,0)}}
const w=new Worker('./worker.mjs',{type:'module'});w.onerror=e=>{busy=false;refresh();status(e.message,true)};w.onmessage=({data})=>{if(data.ready){ready=true;$('wasm').textContent='Rust · WASM Worker';refresh();return}if(data.error){busy=false;refresh();status(data.error,true);return}if(data.progress){const s=data.progress;if(s.stage==='material'){mat=material(s.material).mat;maps(s.material);mark('p1','4 maps · '+s.ms.toFixed(1)+' ms')}if(s.stage==='sweep'){mark('p2',s.sweep.mesh.triangles.length+' tris · '+s.ms.toFixed(1)+' ms');$('before').textContent=s.sweep.mesh.triangles.length+' tris'}if(s.stage==='lod')mark('p3',s.lod.object.faces.length+' tris · '+s.lod.stop_reason);return}
 if(data.done){busy=false;computedRevision=data.revision;result=data.done;const a=result.lodReq,b=result.lod;setMesh(views[0],a.object,a.attributes.surface);setMesh(views[1],b.object,b.attributes.fields.surface);$('after').textContent=b.object.faces.length+' tris';$('target').textContent=b.target_faces;$('reduction').textContent=((1-b.object.faces.length/a.object.faces.length)*100).toFixed(1)+'%';$('deviation').textContent=(b.attributes.quality.rest.max_m*1000).toFixed(3)+' mm';$('stop').textContent=b.stop_reason==='target_reached'?'✓ 目标达到':'未达目标：'+b.stop_reason;$('receipt').textContent=JSON.stringify({source_faces:a.object.faces.length,requested:b.target_faces,actual:b.object.faces.length,stop:b.stop_reason,uv_retained:!!b.attributes.fields.surface,rest_max_mm:b.attributes.quality.rest.max_m*1000,max_density_change:b.attributes.quality.max_density_change,timings_ms:result.timings},null,2);refresh();status('已完成实际计算');window.fullReceipt=result;}};
function refresh(){
 const a=activeRevision(doc),r=a.recipe;
 $('height').value=r.height_mm;$('ratio').value=r.target_ratio*100;$('radius').value=r.sections[1].radius_m;
 $('heightText').textContent=r.height_mm+' mm';$('ratioText').textContent=r.target_ratio*100+'%';$('radiusText').textContent=r.sections[1].radius_m.toFixed(3)+' m';
 $('revision').textContent=sourceRevision(doc);$('computed').textContent=computedRevision===null?'暂无计算结果':computedRevision+(computedRevision===sourceRevision(doc)?' · 当前':' · 旧结果，需重算');$('undo').disabled=busy||doc.cursor===0;$('redo').disabled=busy||doc.cursor===doc.revisions.length-1;
 $('run').disabled=busy||!ready||!viewReady;$('export').disabled=busy||!result||computedRevision!==sourceRevision(doc);
 for(const id of ['height','ratio','radius','save-recipe','load-recipe'])$(id).disabled=busy;
}
function apply(patch){try{const next=editDocument(doc,activeRevision(doc).revision,patch);if(next!==doc){doc=next;status('Recipe updated; run to compute this revision')}refresh()}catch(e){refresh();status(String(e),true)}}
$('height').oninput=()=>$('heightText').textContent=$('height').value+' mm';
$('ratio').oninput=()=>$('ratioText').textContent=$('ratio').value+'%';
$('radius').oninput=()=>$('radiusText').textContent=Number($('radius').value).toFixed(3)+' m';
$('height').onchange=()=>apply({height_mm:Number($('height').value)});
$('ratio').onchange=()=>apply({target_ratio:Number($('ratio').value)/100});
$('radius').onchange=()=>{const sections=structuredClone(activeRevision(doc).recipe.sections);sections[1].radius_m=Number($('radius').value);apply({sections})};
$('undo').onclick=()=>{doc=undo(doc);refresh();status('Undo: '+sourceRevision(doc))};
$('redo').onclick=()=>{doc=redo(doc);refresh();status('Redo: '+sourceRevision(doc))};
function download(name,bytes,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
$('save-recipe').onclick=()=>download('scene-recipe.json',JSON.stringify(doc,null,2),'application/json');
$('load-recipe').onchange=async()=>{try{const f=$('load-recipe').files[0];if(!f)return;if(f.size>1024*1024)throw Error('Recipe exceeds 1 MiB');doc=readDocument(JSON.parse(await f.text()));result=null;computedRevision=null;refresh();status('Recipe loaded; run to compute')}catch(e){status(String(e),true)}finally{$('load-recipe').value=''}};
$('wire').onchange=()=>{views.forEach(v=>{if(v.wire)v.wire.visible=$('wire').checked});renderAll()};
$('run').onclick=()=>{
 busy=true;result=null;computedRevision=null;refresh();
 for(const [i,n] of [['p1',2],['p2',3],['p3',4],['p4',5]]){$(i).classList.remove('done');$(i).querySelector('.dot').textContent=n;$(i).querySelector('.detail').textContent='Running'};
 status('Computing');w.postMessage({plan:activeRevision(doc).recipe,material:materialInput,revision:sourceRevision(doc)});
};
window.studioSnapshot=()=>structuredClone(doc);
window.fullExport=async()=>{
 if(!result||computedRevision!==sourceRevision(doc))throw Error('Run current revision before export');
 const exported=await assetBundle(result),usd=usda(result),revision=sourceRevision(doc),bytes=b64=>Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
 const entries=[{name:'limestone-pillar.glb',bytes:bytes(exported.glb),format:'glb',unit:'m',up_axis:'Y'},
 {name:'limestone-pillar.usda',bytes:new TextEncoder().encode(usd),format:'usda',unit:'m',up_axis:'Z'},
 ...Object.entries(exported.png).map(([id,b64])=>({name:id+'.png',bytes:bytes(b64),format:'png',unit:null,up_axis:null}))];
 const handoff=await buildHandoff(doc,entries,{backend:'wasm',source_faces:result.lodReq.object.faces.length,target_faces:result.lod.target_faces,actual_faces:result.lod.object.faces.length,stop_reason:result.lod.stop_reason});
 mark('p4',exported.receipt.faces+' tris · GLB re-open ✓');status('GLB verified · '+revision);return {...exported,usd,handoff};
};
$('export').onclick=async()=>{busy=true;refresh();try{const e=await window.fullExport();const bytes=b64=>Uint8Array.from(atob(b64),c=>c.charCodeAt(0));download('limestone-pillar.glb',bytes(e.glb),'model/gltf-binary');for(const [id,data] of Object.entries(e.png))download(id+'.png',bytes(data),'image/png');download('limestone-pillar.usda',e.usd,'text/plain');download('asset-handoff.json',JSON.stringify(e.handoff,null,2),'application/json')}catch(e){status(String(e),true)}finally{busy=false;refresh()}};
refresh();

try{await view('a');await view('b');viewReady=true;$('gpu').textContent='Three.js r'+THREE.REVISION+' · '+(views.every(v=>v.renderer.backend.isWebGPUBackend)?'WebGPU':'WebGL2');refresh()}catch(e){status(String(e),true)}
