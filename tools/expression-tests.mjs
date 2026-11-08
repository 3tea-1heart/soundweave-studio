import assert from 'node:assert/strict';
import {StudioProcessor,defaultParams} from '../src/audio/studio-processor.js';
import {writeFileSync} from 'node:fs';
import {build} from 'esbuild';
const sr=48000;
function setup(legato=1){const s=new StudioProcessor({sampleRate:sr});s.handleMessage({type:'track',track:0,instrumentType:'synth',params:{...defaultParams('synth'),legato,glide:.1}});return s;}
function note(s,pitch,id='a',src='live'){s.handleMessage({type:'note',track:0,pitch,velocity:.8,id,src,gen:1,dur:2});}
function render(s,blocks=1){const l=new Float32Array(128),r=new Float32Array(128);for(let i=0;i<blocks;i++)s.processBlock([l,r]);return l;}
const s=setup();note(s,60);render(s,10);const v=s.tracks[0].voices[0],env=v.env.v,phase=v.oscP[0];
note(s,72,'b');render(s);assert.equal(s.tracks[0].voices.length,1);assert.equal(s.tracks[0].voices[0],v);assert.ok(v.glidePitch>60&&v.glidePitch<72);assert.ok(v.env.v>0);assert.notEqual(v.oscP[0],phase);
s.handleMessage({type:'noteOff',track:0,id:'a'});render(s);assert.equal(v.released,false);
render(s,40);assert.ok(Math.abs(v.glidePitch-72)<1e-6);s.handleMessage({type:'noteOff',track:0,id:'b'});render(s);assert.equal(v.released,true);
console.log('PASS legato reuses voice, glides to target, ignores old key release, releases current key');
const poly=setup(0);note(poly,60);note(poly,72,'b');render(poly);assert.equal(poly.tracks[0].voices.length,2);console.log('PASS legacy presets remain polyphonic');
const isolated=setup();note(isolated,60);note(isolated,72,'b','transport');render(isolated);assert.equal(isolated.tracks[0].voices.length,2);console.log('PASS live and transport do not steal each other during legato');
const held=setup();
for(const [pitch,id] of [[60,'root'],[64,'middle'],[67,'top']])held.handleMessage({type:'note',track:0,pitch,velocity:0.3+pitch/200,id,src:'live',dur:0});
render(held);const hv=held.tracks[0].voices[0];
held.handleMessage({type:'noteOff',track:0,id:'top'});render(held);assert.equal(hv.noteId,'middle');assert.equal(hv.released,false);
held.handleMessage({type:'noteOff',track:0,id:'middle'});render(held);assert.equal(hv.noteId,'root');
held.handleMessage({type:'noteOff',track:0,id:'root'});render(held);assert.equal(hv.released,true);assert.equal(hv.heldNotes.length,0);
console.log('PASS held-key stack returns in order and releases when final key lifts');
const expired=setup();expired.handleMessage({type:'note',track:0,pitch:60,velocity:.5,id:'short',src:'live',dur:.01});
expired.handleMessage({type:'note',track:0,pitch:72,velocity:1,id:'long',src:'live',dur:0});render(expired,10);
const ev=expired.tracks[0].voices[0];expired.handleMessage({type:'noteOff',track:0,id:'long'});render(expired);assert.equal(ev.released,true);
console.log('PASS expired scheduled notes never resurrect on key release');
const stop=setup();note(stop,60);note(stop,72,'b');render(stop);const stopped=stop.tracks[0].voices[0];stop.handleMessage({type:'resetSource',src:'live',gen:2});assert.equal(stopped.heldNotes.length,0);assert.equal(stopped.released,true);
console.log('PASS source cancellation clears held state');
const dyn=setup();note(dyn,60);render(dyn);const dv=dyn.tracks[0].voices[0],oldAmp=dv.ampScale;dyn.tracks[0].noteOn(72,.1,'soft','normal',0,1,'live',1);assert.equal(dv.ampScale,oldAmp);render(dyn);assert.ok(dv.ampScale<oldAmp&&dv.ampScale>dv.ampTarget);
console.log('PASS legato velocity changes ramp instead of jumping');
const rate=setup();note(rate,60);render(rate);rate.tracks[0].p.glideRate=1;rate.tracks[0].p.glide=.1;rate.tracks[0].noteOn(84,.8,'two-octaves','normal',0,1,'live',1);assert.equal(rate.tracks[0].voices[0].glideRemaining,9600);
console.log('PASS constant-rate glide scales duration with musical interval');
function sampler(fade,curve=1){
 const sp=new StudioProcessor({sampleRate:sr});
 sp.handleMessage({type:'sbank',bankId:'test',kind:'pitched',sampleRate:sr,samples:[{pitch:60,velMin:0,velMax:1,loopStart:.01,loopEnd:.03,data:Int16Array.from({length:2400},(_,i)=>i<960?-16000:16000)}]});
 sp.handleMessage({type:'track',track:0,instrumentType:'piano',sampleBank:'test',params:{...defaultParams('piano'),loopFade:fade,sampleRelease:.4,velocityCurve:curve}});
 note(sp,60);return sp;
}
const sam=sampler(.005);render(sam,20);const sv=sam.tracks[0].voices[0];assert.ok(sv.crossfade>0);assert.ok(sv.pos>=sv.loopStart&&sv.pos<sv.loopEnd);assert.ok(render(sam).every(Number.isFinite));
sam.handleMessage({type:'noteOff',track:0,id:'a'});render(sam,30);assert.equal(sv.done,false);render(sam,2000);assert.equal(sv.done,true);console.log('PASS loop blend stays inside valid region, release respects instrument setting and ends');
const low=sampler(0,2);render(low);assert.ok(low.tracks[0].voices[0].velocity<.8);console.log('PASS velocity curve reaches sample voice');
const b=await build({entryPoints:['src/core/wav.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {encodeWav}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
if(process.argv.includes('--render-held')) {
 const sp=setup(),total=sr*5,L=new Float32Array(total),R=new Float32Array(total);
 [[60,0,'C'],[64,.7,'E'],[67,1.4,'G']].forEach(([pitch,when,id])=>sp.receive({type:'note',track:0,pitch,velocity:.65,when,id,src:'live',gen:1,dur:0}));
 [['G',2.1],['E',2.8],['C',3.5]].forEach(([id,when])=>sp.receive({type:'noteOff',track:0,id,when,src:'live',gen:1}));
 for(let i=0;i<total;i+=128){const l=new Float32Array(128),r=new Float32Array(128);sp.processBlock([l,r]);L.set(l.subarray(0,Math.min(128,total-i)),i);R.set(r.subarray(0,Math.min(128,total-i)),i);}
 assert.ok(L.some(v=>Math.abs(v)>.01));assert.ok(L.every(Number.isFinite));
 writeFileSync('outputs/0.7.6-按键回退-C-E-G-E-C.wav',Buffer.from(encodeWav([L,R],sr)));
}
if(process.argv.includes('--render')){
 for(const mode of [0,1]){
  const sp=setup(mode),total=sr*8,L=new Float32Array(total),R=new Float32Array(total);
  [60,64,67,72,71,67,64,60].forEach((pitch,i)=>sp.receive({type:'note',track:0,pitch,velocity:.7,when:i*.65,dur:.85,id:'n'+i,src:'transport',gen:1}));
  for(let i=0;i<total;i+=128){const l=new Float32Array(128),r=new Float32Array(128);sp.processBlock([l,r]);L.set(l.subarray(0,Math.min(128,total-i)),i);R.set(r.subarray(0,Math.min(128,total-i)),i);}
  const wav=encodeWav([L,R],sr);
  writeFileSync(`outputs/0.7.5-${mode?'连奏滑音':'原始多音'}-同乐句.wav`,Buffer.from(wav));
 }
}
