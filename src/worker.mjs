import { loadCompute,verifyCapabilities } from './compute.mjs';
import { executePipeline } from './pipeline.mjs';
try {
  const [mesh,texture]=await Promise.all(['mesh.wasm','texture.wasm'].map(async name=>{
    const res=await fetch('./runtime/'+name);
    if(!res.ok)throw Error('Kernel missing; stage pinned Compute SDK');
    return loadCompute(await res.arrayBuffer());
  }));
  const capabilities=[...await verifyCapabilities(mesh,['mesh.curve-sweep','mesh.decimate']),...await verifyCapabilities(texture,['texture.pixels'])];
  self.postMessage({ready:true,capabilities});
  self.onmessage=async({data})=>{
    try {
      const result=await executePipeline(data.plan,data.material,mesh,texture,progress=>self.postMessage({progress}),data.revision);
      self.postMessage({done:result,revision:data.revision});
    }catch(e){self.postMessage({error:String(e)})}
  };
}catch(e){self.postMessage({error:String(e)})}
