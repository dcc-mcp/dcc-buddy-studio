export async function loadCompute(bytes) {
  const {instance}=await WebAssembly.instantiate(bytes,{});
  const e=instance.exports;
  if(!e.memory||typeof e.demo_input!=='function'||typeof e.demo_run!=='function'||typeof e.demo_output!=='function')throw Error('Unsupported Compute WASM ABI');
  return {invoke(req){
    const bytes=new TextEncoder().encode(JSON.stringify(req)),p=e.demo_input(bytes.length);
    if(!p)throw Error('Input budget exceeded');
    new Uint8Array(e.memory.buffer,p,bytes.length).set(bytes);
    const len=e.demo_run();
    return JSON.parse(new TextDecoder().decode(new Uint8Array(e.memory.buffer,e.demo_output(),len)));
  }};
}
export async function verifyCapabilities(engine,required) {
  const result=await engine.invoke({command:'capabilities'});
  if(!result.ok||result.report.abi_version!==1)throw Error('Unsupported Compute capability contract');
  const available=result.report.operations.map(o=>o.domain+'.'+o.command);
  for(const id of required)if(!available.includes(id))throw Error('Required feature not compiled: '+id);
  return required;
}
