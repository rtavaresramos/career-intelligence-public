import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import test from 'node:test';
import {SqliteStorageRepository} from '../server/db.mjs';
import {importJobs,validateJobs,main} from '../scripts/import-jobs-json.mjs';
test('JSON import: validation, dedupe, pending approval and isolated dry run',()=>{
const dir=mkdtempSync(tmpdir()+'/ci-test-'); let r;
try { r=new SqliteStorageRepository({dataDir:dir}); const jobs=[{company:'Test',role:'Test role',jobDescription:'Test description',sourceUrl:'https://example.com/job/1'}];
assert.equal(importJobs(r,jobs).added,1); assert.equal(importJobs(r,jobs).added,0); assert.equal(r.listApplications()[0].status,'Para avaliar'); assert.equal(r.listApplications()[0].appliedAt,null); assert.throws(()=>validateJobs([{...jobs[0],status:'Aplicado'}])); assert.throws(()=>validateJobs([{}]));
writeFileSync(dir+'/jobs.json',JSON.stringify([...jobs,{...jobs[0],sourceUrl:'https://example.com/job/2',role:'Other'}])); main(['--file',dir+'/jobs.json','--data-dir',dir,'--dry-run']); assert.equal(r.listApplications().length,1);
} finally {r?.close();rmSync(dir,{recursive:true,force:true});}
});
