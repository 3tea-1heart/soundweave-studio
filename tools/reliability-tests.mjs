import assert from 'node:assert/strict';
import { StudioProcessor } from '../src/audio/studio-processor.js';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
async function load(file) {
 const b=await build({entryPoints:[file],bundle:true,write:false,format:'esm',platform:'node'});
 return import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
}
let failed = 0;
function test(name, fn) { try { fn(); console.log('PASS', name); } catch(e) { failed++; console.error('FAIL', name, e.message); } }
test('large ordered plan retains every event', () => {
 const s=new StudioProcessor({sampleRate:48000});
 for(let i=0;i<8200;i++) s.handleMessage({type:'note',track:0,pitch:60,velocity:.5,when:1+i*.01,dur:.01,id:String(i)});
 assert.equal(s.events.length,8200); assert.equal(s.events[0].id,'0');
 const seen=[];s.applyEvent=e=>seen.push(e.id);s.renderSegment=()=>0;
 const out=[new Float32Array(128),new Float32Array(128)];while(s.events.length)s.processBlock(out);
 assert.equal(seen.length,8200);assert.equal(seen[0],'0');assert.equal(seen.at(-1),'8199');
});
test('note starts at exact intra-block offset', () => {
 const s=new StudioProcessor({sampleRate:48000});
 s.handleMessage({type:'note',track:0,pitch:60,velocity:.5,when:100/48000,dur:1,id:'x'});
 const l=new Float32Array(128);s.processBlock([l,new Float32Array(128)]);
 assert.equal(s.tracks[0].voices[0].samples,28);assert.ok(l.slice(0,100).every(v=>v===0));
});
test('block-end event belongs to next block', () => {
 const s=new StudioProcessor({sampleRate:48000});
 s.handleMessage({type:'note',track:0,pitch:60,velocity:.5,when:128/48000,dur:1,id:'x'});
 s.processBlock([new Float32Array(128),new Float32Array(128)]);assert.equal(s.tracks[0].voices.length,0);
 s.processBlock([new Float32Array(128),new Float32Array(128)]);assert.equal(s.tracks[0].voices[0].samples,128);
});
const {plannedAudioStarts,plannedNoteStarts}=await load('src/core/session.ts');
const {createEmptyProject,createClip,createNote}=await load('src/core/project.ts');
const {exportAssets}=await load('src/core/export-assets.ts');
const {History}=await load('src/core/history.ts');
const {Scheduler}=await load('src/core/scheduler.ts');
globalThis.window={setInterval:()=>1,clearInterval:()=>{}};
test('seek into audio resumes correct source offset only once',()=>{
 const p=createEmptyProject(); p.tempo=120;p.loop.enabled=false;
 const c=createClip(p.tracks[0].id,0,8); c.audio={assetId:'a',offsetSec:3,gain:1};p.clips=[c];
 assert.equal(plannedAudioStarts(p,2,2.1,Infinity,true)[0].offsetSec,4);
 assert.equal(plannedAudioStarts(p,2,2.1).length,0);
 const log=[]; const engine={ctx:{currentTime:0},audio:(...a)=>log.push(a),note:()=>{},post:()=>{},resetSource:()=>{}};
 const s=new Scheduler(engine,()=>p);s.playing=true;s.seek(2);
 assert.equal(log.length,1); assert.equal(log[0][3],4);assert.equal(log[0][4],3);
 engine.ctx.currentTime=.025;s.tick();assert.equal(log.length,1);
});
test('chased notes preserve remaining duration and ignore ended notes',()=>{
 const p=createEmptyProject(); const c=createClip(p.tracks[0].id,0,8);c.notes=[createNote(60,0,4),createNote(62,0,1)];p.clips=[c];
 const n=plannedNoteStarts(p,2,2.1,Infinity,true);assert.equal(n.length,1);assert.equal(n[0].endBeat-n[0].startBeat,2);
});
test('export rejects missing audible PCM but ignores muted dependency',()=>{
 const p=createEmptyProject(); const c=createClip(p.tracks[0].id,0,8);c.audio={assetId:'missing',offsetSec:0,gain:1};p.clips=[c];
 assert.throws(()=>exportAssets(p),/missing/);p.tracks[0].mute=true;assert.equal(exportAssets(p).assets.length,0);
});
test('generated replacement can undo and redo including uncommitted edits',()=>{
 const h=new History(),p=createEmptyProject();h.reset(p);p.name='unsaved edit';h.push(p);
 const generated=createEmptyProject();generated.name='generated';h.push(generated);
 assert.equal(h.undo().name,'unsaved edit');assert.equal(h.redo().name,'generated');
});
test('out of order events and same-frame events retain order and contents',()=>{
 const s=new StudioProcessor({sampleRate:48000});
 for(const [id,frame] of [['late',90],['first',10],['second',10]])s.handleMessage({type:'note',track:0,pitch:60,velocity:.5,when:frame/48000,dur:1,id});
 const order=[];s.applyEvent=e=>order.push(e.id);s.processBlock([new Float32Array(128),new Float32Array(128)]);
 assert.deepEqual(order,['first','second','late']);
});
// Exercise the actual async export entry point, before any browser context allocation.
const engineBundle=await build({entryPoints:['src/core/audio-engine.ts'],bundle:true,write:false,format:'esm',platform:'node',plugins:[{name:'raw-worklet',setup(b){b.onResolve({filter:/\?raw$/},args=>({path:args.path,namespace:"raw"}));b.onLoad({filter:/.*/,namespace:"raw"},()=>({contents:'export default ""',loader:'js'}));}}]});
const {AudioEngine}=await import('data:text/javascript;base64,'+Buffer.from(engineBundle.outputFiles[0].text).toString('base64'));
try {
 const p=createEmptyProject();p.tracks[0].instrument.sampleBank='unavailable';
 const e=new AudioEngine();e.ensureBank=async()=>false;
 await assert.rejects(()=>e.renderOffline(p),/采样库 unavailable 加载失败/);
 console.log('PASS actual offline export rejects failed sample bank before context allocation');
} catch(e){failed++;console.error('FAIL offline bank check',e.message);}
const {fetchBank,bankById}=await load('src/core/sample-bank.ts');
const originalFetch=globalThis.fetch;
try {
 globalThis.fetch=async path=>{
  const url=new URL(path,'https://local.invalid/');
  assert.equal(url.hash,'','sample filename must not become URL fragment');
  const bytes=await readFile('public'+decodeURIComponent(url.pathname));
  return new Response(bytes);
 };
 const bank=await fetchBank(bankById('piano-kw'));
 assert.equal(bank.samples.length,63);assert.ok(bank.samples.every(s=>s.data.length>0));
 console.log('PASS entire piano bank loads through URL semantics including sharp filenames');
}catch(e){failed++;console.error('FAIL bank URL loading',e.message);}finally{globalThis.fetch=originalFetch;}
if(failed) process.exitCode=1;
