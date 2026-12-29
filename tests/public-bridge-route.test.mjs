import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
const root=fileURLToPath(new URL('..',import.meta.url));
const fixture=fileURLToPath(new URL('fixtures/bridge-network.mjs',import.meta.url));
const synthetic='vls_'+'A'.repeat(43);
const configured=async (key='',failed=false)=>{
  const transport=new StdioClientTransport({command:process.execPath,args:['--import',fixture,'index.mjs'],cwd:root,env:{VLS_API_KEY:key,FIXTURE_CONNECT_FAIL:failed?'1':'0',FIXTURE_EXPECT_NETWORK:'1'},stderr:'pipe'});
  const client=new Client({name:'bridge-test',version:'0.0.0'});
  try {await client.connect(transport,{timeout:8000});}
  catch(error){await client.close();throw error;}
  return client;
};
for(const [name,key] of [['anonymous',''],['authenticated',synthetic],['blank key','   ']]) {
  test(name+' local stdio routes to the exact expected HTTP profile, and filters paid tools',async()=>{
    const c=await configured(key);
    try {
      const listed=await c.listTools();
      assert.deepEqual(listed.tools.map(t=>t.name),['verify_live_state','verify_receipt']);
      const reply=await c.callTool({name:'verify_live_state',arguments:{target_url:'https://example.com',preset:'http_healthy'}});
      assert.match(reply.content[0].text,/TEST FIXTURE/);
      const rejected=await c.callTool({name:'unrelated_paid_tool',arguments:{}});
      assert.equal(rejected.isError,true);
    } finally {await c.close();}
  });
}
test('invalid key fails instead of attempting an alternate endpoint',async()=>{await assert.rejects(configured('not-a-key'));});
test('anonymous connection failure is not retried using the shared endpoint',async()=>{await assert.rejects(configured('',true));});
test('authenticated connection failure cannot fall back to the public endpoint',async()=>{await assert.rejects(configured(synthetic,true));});
function validateRegistryMetadata(s){
 if(!s||typeof s!=='object'||Array.isArray(s))throw Error('metadata object required');
 const allowed=['$schema','name','title','description','version','websiteUrl','repository','icons','remotes'];
 if(Object.keys(s).some(k=>!allowed.includes(k)))throw Error('unexpected public metadata field');
 if(s.name!=='io.github.creatordeskai-prog/verify-live-state')throw Error('registry name mismatch');
 if(typeof s.description!=='string'||s.description.trim()!==s.description||Array.from(s.description).length<1||Array.from(s.description).length>100)throw Error('description length');
 // Project policy: public-only claim wording; not a general semantic validator.
 if(!/\bpublic\b/i.test(s.description)||/\b(?:private|owner-scoped|gmail|calendar|drive|oauth|credential|authenticated)\b/i.test(s.description))throw Error('public-only description required');
 if(typeof s.version!=='string'||! /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(s.version))throw Error('stable project release version required');
 if(!Array.isArray(s.remotes)||s.remotes.length!==1||!s.remotes[0]||Object.keys(s.remotes[0]).length!==2||s.remotes[0].type!=='streamable-http'||s.remotes[0].url!=='https://api.creatordeskai.com/mcp/verify-live-state')throw Error('canonical anonymous remote required');
 return true;
}
test('registry source advertises the dedicated free public remote',()=>{
  const s=JSON.parse(readFileSync(new URL('../server.json',import.meta.url),'utf8'));
  assert.equal(validateRegistryMetadata(s),true);
});

test('public registry metadata rejects malformed or misleading variants',()=>{
 const s=JSON.parse(readFileSync(new URL('../server.json',import.meta.url),'utf8'));
 for(const description of ['', ' ', 'public '+ 'a'.repeat(101), 'Check private email with public evidence','Check public and owner-scoped receipts','Prove all tasks'])assert.throws(()=>validateRegistryMetadata({...s,description}));
 for(const version of ['', 'latest','01.1.0','1.0','1.1.0-rc.1'])assert.throws(()=>validateRegistryMetadata({...s,version}));
 assert.equal(validateRegistryMetadata({...s,version:'2.3.4'}),true);
 for(const remotes of [[], [{type:'streamable-http',url:'https://creatordeskai.com/mcp'}],[...s.remotes,...s.remotes],[{...s.remotes[0],headers:[]}],[{...s.remotes[0],url:s.remotes[0].url+'?x=1'}]])assert.throws(()=>validateRegistryMetadata({...s,remotes}));
 assert.throws(()=>validateRegistryMetadata({...s,packages:[]}));
 assert.throws(()=>validateRegistryMetadata({...s,authentication:{}}));
});

test('CLI help, version and invalid options never connect to the network',async()=>{
  const {spawnSync}=await import('node:child_process');
  const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
  const guard='data:text/javascript,'+encodeURIComponent("globalThis.fetch=()=>{process.stderr.write('UNEXPECTED_NETWORK\\n');throw Error('blocked');};");
  
  for(const key of ['', 'invalid-fixture-key'])for(const [args,status,pattern] of [
    [['--help'],0,/Usage: verify-live-state/],
    [['-h'],0,/Usage: verify-live-state/],
    [['--version'],0,new RegExp('^'+version.replaceAll('.','\\.')+'\\s*$')],
    [['-v'],0,new RegExp('^'+version.replaceAll('.','\\.')+'\\s*$')],
    [['--not-a-real-option'],2,/Usage: verify-live-state/],
    [['--help','extra'],2,/Usage: verify-live-state/],
  ]){
    const r=spawnSync(process.execPath,['--import',guard,'index.mjs',...args],{cwd:root,env:{...process.env,VLS_API_KEY:key},encoding:'utf8',timeout:5000});
    assert.equal(r.error,undefined,args.join(' '));
    assert.equal(r.status,status,args.join(' ')+': '+r.stderr);
    assert.doesNotMatch(r.stderr,/UNEXPECTED_NETWORK|invalid-fixture-key/);
    assert.match(status===0?r.stdout:r.stderr,pattern);
    if(status!==0)assert.equal(r.stdout,'');
  }
});
