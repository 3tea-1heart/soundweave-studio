import {build} from 'esbuild';
import assert from 'node:assert/strict';
const b=await build({entryPoints:['src/core/history.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {History}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const p={name:'before',audioAssets:[{id:'a',data:'x'.repeat(1000000)}]};
const h=new History();h.reset(p);p.name='after';h.push(p);
assert.ok(h.stack.every(s=>!s.audioAssets[0].data));assert.equal(h.data.size,1);
assert.equal(h.undo().audioAssets[0].data.length,1000000);assert.equal(h.redo().name,'after');
console.log('PASS history snapshots exclude audio payload and restore it across undo/redo');
