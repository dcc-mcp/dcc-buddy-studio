import { validatePlan } from './pipeline.mjs';
const clone=structuredClone;
const editableKeys=['height_mm','target_ratio','sections'];
export function createDocument(plan,assetId='stone-pillar') {
  validatePlan(plan);
  if(!/^[a-z][a-z0-9-]{0,63}$/.test(assetId))throw Error('Invalid asset ID');
  return {schema_version:1,asset_id:assetId,next_revision:2,cursor:0,revisions:[{revision:1,previous_revision:null,recipe:clone(plan)}]};
}
export function readDocument(raw) {
  const d=clone(raw);
  if(d?.schema_version!==1||typeof d.asset_id!=='string'||!/^[a-z][a-z0-9-]{0,63}$/.test(d.asset_id)
    ||!Array.isArray(d.revisions)||!d.revisions.length||!Number.isInteger(d.cursor)||d.cursor<0||d.cursor>=d.revisions.length
    ||!Number.isSafeInteger(d.next_revision))throw Error('Invalid scene document');
  for(let i=0;i<d.revisions.length;i++){
    const item=d.revisions[i];
    validatePlan(item.recipe);
    if(!Number.isSafeInteger(item.revision)||item.revision <= (d.revisions[i-1]?.revision??0)
      ||item.previous_revision!==(d.revisions[i-1]?.revision??null))throw Error('Invalid revision lineage');
  }
  if(d.next_revision<=d.revisions.at(-1).revision)throw Error('Invalid next revision');
  return d;
}
export const activeRevision=doc=>doc.revisions[doc.cursor];
export const sourceRevision=doc=>doc.asset_id+'-r'+activeRevision(doc).revision;
export function editDocument(doc,expectedRevision,patch) {
  const active=activeRevision(doc);
  if(active.revision!==expectedRevision)throw Error('Revision conflict; reload before editing');
  if(!patch||Object.keys(patch).some(k=>!editableKeys.includes(k)))throw Error('Unsupported scene edit');
  const recipe={...active.recipe,...clone(patch)};
  validatePlan(recipe);
  if(JSON.stringify(recipe)===JSON.stringify(active.recipe))return doc;
  return {...doc,next_revision:doc.next_revision+1,cursor:doc.cursor+1,revisions:[...doc.revisions.slice(0,doc.cursor+1),{revision:doc.next_revision,previous_revision:active.revision,recipe}]};
}
export function undo(doc){return doc.cursor===0?doc:{...doc,cursor:doc.cursor-1}}
export function redo(doc){return doc.cursor===doc.revisions.length-1?doc:{...doc,cursor:doc.cursor+1}}
export async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')}
export async function buildHandoff(doc,entries,metadata,expectedPreviousRevision=null) {
  const active=activeRevision(doc);
  return {schema_version:1,asset_id:doc.asset_id,source_revision:sourceRevision(doc),expected_previous_revision:expectedPreviousRevision,parent_source_revision:active.previous_revision===null?null:doc.asset_id+'-r'+active.previous_revision,
    recipe_sha256:await digest(new TextEncoder().encode(JSON.stringify(active.recipe))),
    artifacts:await Promise.all(entries.map(async({name,bytes,format,unit,up_axis})=>({name,format,unit,up_axis,sha256:await digest(bytes),bytes:bytes.byteLength}))),
    computation:metadata};
}
