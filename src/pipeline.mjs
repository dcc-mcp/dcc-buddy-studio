const sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,s)=>a.map(x=>x*s),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>mul(a,1/Math.hypot(...a));
export function validatePlan(p){
 if(!p||typeof p.asset_name!=='string'||!p.asset_name.trim()||!Number.isFinite(p.height_mm)||!Number.isFinite(p.target_ratio)||!Number.isFinite(p.max_deviation_m)||p.samples!==12||!Array.isArray(p.sections)||p.sections.length<8||p.sections.length>13||p.sections.some((s,i)=>!Number.isFinite(s.z_m)||!Number.isFinite(s.radius_m)||s.radius_m<.15||s.radius_m>.55||i>0&&s.z_m<=p.sections[i-1].z_m)||Math.abs(p.sections[0].z_m)>1e-8||Math.abs(p.sections.at(-1).z_m-2)>1e-8||!(p.height_mm>=8&&p.height_mm<=50)||!(p.target_ratio>=.55&&p.target_ratio<=.85)||!(p.max_deviation_m>=.005&&p.max_deviation_m<=.05)) throw Error('invalid plan');
 return p;
}
function unwrap(res,label){if(!res?.ok)throw Error(label+': '+JSON.stringify(res));return res.report}
function quantize(v){return Math.max(0,Math.min(255,Math.round(v*255)))}
export function channelBytes(b){
 const make=(arr,fn)=>{const out=new Uint8Array(arr.length*4);arr.forEach((v,i)=>out.set([...fn(v).map(quantize),255],i*4));return out};
 return {base:make(b.base_color,v=>v),normal:make(b.normals,v=>v.map(x=>(x+1)*.5)),rough:make(b.roughness,v=>[v,v,v]),height:make(b.height,v=>Array(3).fill((v+.01)/.09))};
}
async function hash(b){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('')}
export function createLodRequest(sweep,plan,textureDigests){
 const m=sweep.mesh,vertices=m.vertices.map((position,i)=>({id:'v'+i,position})),faces=m.triangles.map((vertices,i)=>({id:'f'+i,vertices})),face_materials={},surfaceFaces={};
 for(let i=0;i<faces.length;i++){
  const f=faces[i],pr=m.face_provenance[i],cap=pr.is_cap;face_materials[f.id]='stone';
  const chart=cap?'cap-'+pr.section_id_a:'side';
  const uv=m.corner_uvs[i],points=f.vertices.map(j=>m.vertices[j]),d1=sub(points[1],points[0]),d2=sub(points[2],points[0]),u1=uv[1][0]-uv[0][0],v1=uv[1][1]-uv[0][1],u2=uv[2][0]-uv[0][0],v2=uv[2][1]-uv[0][1],det=u1*v2-u2*v1;
  if(Math.abs(det)<1e-12)throw Error('invalid source UV '+i);
  const dU=mul(sub(mul(d1,v2),mul(d2,v1)),1/det),dV=mul(sub(mul(d2,u1),mul(d1,u2)),1/det);
  surfaceFaces[f.id]={charts:[chart],corners:f.vertices.map((j,k)=>{
   const n=norm(m.corner_normals[i][k]),p=m.vertices[j],axis=cap?dU:[-p[1],p[0],0];
   let t=norm(sub(axis,mul(n,dot(n,axis))));if(dot(t,dU)<0)t=mul(t,-1);
   return {uv:[uv[k]],normal:n,tangent:[...t,dot(cross(n,t),dV)>=0?1:-1]};
  })};
 }
 return {schema_version:1,unit:'meters',object:{id:'stone-relic',transform_determinant:1,vertices,faces},target_ratio:plan.target_ratio,max_collapses:150,max_deviation_m:plan.max_deviation_m,feature_angle_deg:55,face_materials,attributes:{surface:{sets:[{name:'UVMap',size_px:[128,128]}],textures:{stone:Object.entries(textureDigests).filter(([k])=>k!=='height').map(([id,sha256])=>({id,uv_set:'UVMap',sha256}))},faces:surfaceFaces,max_density_change:.20,max_normal_deg:15,texel_weight_m:.00005}}};
}
export async function executePipeline(plan,materialInput,mesh,texture,progress=()=>{},revision="pillar-v1"){
 validatePlan(plan);
 let t=performance.now();const texReq=structuredClone(materialInput);texReq.revision=revision+'-material';texReq.bake.recipe.height_amplitude_m=plan.height_mm/1000;const material=unwrap(await texture.invoke({domain:'texture',command:'pixels',arguments:texReq}),'texture');const channel=channelBytes(material.data);const textureDigests=Object.fromEntries(await Promise.all(Object.entries(channel).map(async([k,b])=>[k,await hash(b)])));const tex_ms=performance.now()-t;progress({stage:'material',ms:tex_ms,material,textureDigests});
 t=performance.now();const sweepReq={schema_version:1,revision:revision+'-sweep',unit:'meters',profile:{kind:'circle',samples:plan.samples},initial_normal:[1,0,0],cap_start:true,cap_end:true,sections:plan.sections.map((s,i)=>({section_id:'ring-'+i,position:[0,0,s.z_m],radius:s.radius_m}))};
 const sweep=unwrap(await mesh.invoke({domain:'mesh',command:'curve-sweep',arguments:sweepReq}),'sweep');const geo_ms=performance.now()-t;progress({stage:'sweep',ms:geo_ms,sweep});
 const lodReq=createLodRequest(sweep,plan,textureDigests);lodReq.revision=revision+"-lod";t=performance.now();const lod=unwrap(await mesh.invoke({domain:'mesh',command:'decimate',arguments:lodReq}),'lod');const lod_ms=performance.now()-t;progress({stage:'lod',ms:lod_ms,lod});
 return {plan,material,sweep,lod,lodReq,texReq,sweepReq,textureDigests,timings:{tex_ms,geo_ms,lod_ms}};
}
