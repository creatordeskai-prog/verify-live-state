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
const homepage='https://verifylivestate.com/';
const withoutWebsiteMetadata=({repository,homepage,...rest})=>rest;
const websiteLinks={"https://creatordeskai.com/verify/check/":"https://verifylivestate.com/verify/check/","https://creatordeskai.com/verify-live-state/developers/":"https://verifylivestate.com/verify-live-state/developers/","https://creatordeskai.com/install/":"https://verifylivestate.com/install/","https://creatordeskai.com/#proof-before-done":"https://verifylivestate.com/"};
const migrateDoc=(text)=>Object.entries(websiteLinks).reduce((value,[from,to])=>value.replaceAll(from,to),text);
const docPaths=['README.md','docs/prove-it.md','docs/verify-rules.md','examples/accountability-v1/README.md','plugins/verify-accountability/README.md'];
const doc=(dir,path)=>readFileSync(join(dir,path),'utf8');
const json=(dir,path)=>JSON.parse(doc(dir,path));
test('only repository and human-facing homepage metadata may differ (version, dependencies, exports, license unchanged)',()=>{
 assert.deepEqual(candidate.repository,expected);
 assert.equal(candidate.homepage,homepage);
 assert.deepEqual(withoutWebsiteMetadata(candidate),withoutWebsiteMetadata(source));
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
test('real offline npm packs retain exact file list; only mapped README links and website metadata may differ',()=>{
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
    assert.equal(parsed.homepage,homepage);
    assert.deepEqual(withoutWebsiteMetadata(parsed),withoutWebsiteMetadata(JSON.parse(snapshots.get(file))));
   }else if(file==='package/README.md') assert.equal(payload.toString('utf8'),migrateDoc(snapshots.get(file).toString('utf8')));
   else assert.deepEqual(payload,snapshots.get(file),file);
  }
  console.log('Offline archive files:',next.files.join(', '));
 } finally {rmSync(out,{recursive:true,force:true});}
});

test('only explicit site links change in human-facing docs, assisted setup and machine product stay on Creator Desk',()=>{
 for(const path of docPaths)assert.equal(doc(current,path),migrateDoc(doc(base,path)),path);
 const readme=doc(current,'README.md');
 for(const url of ['https://creatordeskai.com/fix-your-ai/#pricing','https://creatordeskai.com/repair-loop/product.json','https://api.creatordeskai.com/mcp/verify-live-state','https://api.creatordeskai.com/v1/verify-live-state'])assert.ok(readme.includes(url),url);
});
test('server registry source only changes website URL; MCP remote and stable identity stay byte-equivalent as data',()=>{
 const before=json(base,'server.json'),after=json(current,'server.json');
 assert.deepEqual(after,{...before,websiteUrl:'https://verifylivestate.com/install/'});
 assert.equal(after.name,before.name);
 assert.equal(after.version,before.version);
 assert.deepEqual(after.remotes,before.remotes);
});
test('documented first-check example changes only website and browser pointers',()=>{
 const before=json(base,'examples/agent-first-check.json'),after=json(current,'examples/agent-first-check.json');
 assert.deepEqual(after,{...before,discover:{...before.discover,website:'https://verifylivestate.com/'},choose:{...before.choose,browser:{...before.choose.browser,url:'https://verifylivestate.com/verify/check/#test'}}});
});
test('runtime entrypoint, workflow source, receipt URL validation and tagged release acceptance remain unchanged',()=>{
 for(const path of ['bridge.mjs','workflow-source.mjs','scripts/action-gate.mjs','action.yml','.github/workflows/vls-tagged-release-acceptance.yml','SECURITY.md','plugins/verify-accountability/mcp.json'])assert.equal(doc(current,path),doc(base,path),path);
});
