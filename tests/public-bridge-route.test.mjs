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
test('registry source advertises the dedicated free public remote',()=>{
  const s=JSON.parse(readFileSync(new URL('../server.json',import.meta.url),'utf8'));
  assert.deepEqual(s.remotes,[{type:'streamable-http',url:'https://api.creatordeskai.com/mcp/verify-live-state'}]);
  assert.match(s.description,/separate authenticated endpoint/);
});
