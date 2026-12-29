import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createDocument,readDocument,activeRevision,sourceRevision,editDocument,undo,redo,buildHandoff} from '../src/document.mjs';
const plan=JSON.parse(await readFile('fixtures/full-plan.json','utf8'));
test('edit, immutable revision lineage, undo and redo',()=>{
 const a=createDocument(plan),b=editDocument(a,1,{height_mm:35});
 assert.equal(activeRevision(a).recipe.height_mm,20);assert.equal(sourceRevision(b),'stone-pillar-r2');
 assert.equal(activeRevision(undo(b)).recipe.height_mm,20);assert.deepEqual(redo(undo(b)),b);
 const c=editDocument(undo(b),1,{height_mm:28});
 assert.equal(sourceRevision(c),'stone-pillar-r3');assert.equal(c.revisions.length,2);assert.deepEqual(redo(c),c);
});
test('stale edit, invalid recipe and malformed lineage are rejected',()=>{
 const a=createDocument(plan),b=editDocument(a,1,{height_mm:35});
 assert.throws(()=>editDocument(b,1,{height_mm:30}),/Revision conflict/);
 assert.throws(()=>editDocument(a,1,{height_mm:'30'}));
 assert.throws(()=>editDocument(a,1,{unknown:3}));
 assert.throws(()=>readDocument({...b,next_revision:2}));
 assert.deepEqual(readDocument(JSON.parse(JSON.stringify(b))),b);
});
test('handoff uses stable asset identity and content hash; local lineage differs from destination precondition',async()=>{
 const a=createDocument(plan),b=editDocument(a,1,{height_mm:35}),entries=[{name:'test.glb',bytes:new Uint8Array([1,2]),format:'glb',unit:'m',up_axis:'Y'}];
 const first=await buildHandoff(b,entries,{backend:'wasm'},'stone-pillar-r1'),rollback=await buildHandoff(undo(b),entries,{backend:'wasm'},'stone-pillar-r2');
 assert.equal(first.source_revision,'stone-pillar-r2');assert.equal(first.expected_previous_revision,'stone-pillar-r1');
 assert.equal(rollback.source_revision,'stone-pillar-r1');assert.equal(rollback.expected_previous_revision,'stone-pillar-r2');
 assert.equal(first.artifacts[0].sha256,rollback.artifacts[0].sha256);assert.notEqual(first.recipe_sha256,rollback.recipe_sha256);
});
