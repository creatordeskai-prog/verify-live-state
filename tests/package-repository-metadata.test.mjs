import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
const current=process.cwd();
const base=resolve(process.env.PACKAGE_METADATA_BASE || 'metadata-base');
const read=(dir)=>JSON.parse(readFileSync(join(dir,'package.json'),'utf8'));
const source=read(base), candidate=read(current);
const expected={type:'git',url:'git+https://github.com/creatordeskai-prog/verify-live-state.git'};
const withoutRepository=({repository,...rest})=>rest;
test('only repository metadata is added (version, dependencies, exports, license and other fields unchanged)',()=>{
 assert.deepEqual(candidate.repository,expected);
 assert.deepEqual(withoutRepository(candidate),withoutRepository(source));
});
test('entry points and runtime code remain byte-for-byte identical and valid syntax',()=>{
 for(const file of candidate.files.filter(x=>x.endsWith('.mjs'))){
   assert.deepEqual(readFileSync(join(current,file)),readFileSync(join(base,file)));
   execFileSync(process.execPath,['--check',join(current,file)]);
 }
 assert.deepEqual(candidate.bin,source.bin);
 assert.equal(candidate.type,source.type);
 assert.deepEqual(candidate.exports,source.exports);
});
test('real offline npm packs retain exact file list and all payload except package metadata',()=>{
 const out=mkdtempSync(join(tmpdir(),'vls-package-metadata-'));
 try{
  const pack=(dir,dest)=>{
   const report=JSON.parse(execFileSync('npm',['pack','--offline','--ignore-scripts','--json','--pack-destination',dest],{cwd:dir,encoding:'utf8'}))[0];
   assert.equal(report.name,candidate.name);
   assert.equal(report.version,candidate.version);
   const archive=join(dest,report.filename);
   const files=execFileSync('tar',['-tzf',archive],{encoding:'utf8'}).trim().split('\n').sort();
   return {archive,files};
  };
  const old=pack(base,out);
  const snapshots=new Map(old.files.map(f=>[f,execFileSync('tar',['-xOf',old.archive,f])]));
  const next=pack(current,out);
  assert.deepEqual(next.files,old.files);
  assert.ok(next.files.includes('package/LICENSE'));
  assert.ok(next.files.includes('package/package.json'));
  for(const file of next.files){
   const payload=execFileSync('tar',['-xOf',next.archive,file]);
   if(file==='package/package.json'){
    const parsed=JSON.parse(payload);
    assert.deepEqual(parsed.repository,expected);
    assert.deepEqual(withoutRepository(parsed),withoutRepository(JSON.parse(snapshots.get(file))));
   }else assert.deepEqual(payload,snapshots.get(file),file);
  }
  console.log('Offline archive files:',next.files.join(', '));
 } finally {rmSync(out,{recursive:true,force:true});}
});
