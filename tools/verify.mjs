import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const files=readdirSync(new URL('.',import.meta.url)).filter(f=>f.endsWith('-tests.mjs')).sort();
let failed=0;
for(const file of files){
 const result=spawnSync(process.execPath,[`tools/${file}`],{encoding:'utf8'});
 const lines=(result.stdout||'').trim().split('\n');
 console.log(`${result.status===0?'PASS':'FAIL'} ${file} ${lines.at(-1)||''}`);
 if(result.status!==0){failed++;console.error(result.stdout,result.stderr);}
}
console.log(`${files.length-failed}/${files.length} suites passed`);
if(failed)process.exitCode=1;
