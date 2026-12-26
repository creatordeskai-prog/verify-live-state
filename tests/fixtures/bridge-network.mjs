import assert from 'node:assert/strict';
// Hermetic transport fixture. There is never a real network request.
const key=process.env.VLS_API_KEY?.trim();
let seen=0;
const endpoint=key?'https://creatordeskai.com/mcp':'https://api.creatordeskai.com/mcp/verify-live-state';
const tool=name=>({name,description:name,inputSchema:{type:'object'}});
const json=(id,result)=>new Response(JSON.stringify({jsonrpc:'2.0',id,result}),{status:200,headers:{'Content-Type':'application/json'}});
globalThis.fetch=async (input,init={})=>{
  const url=String(input instanceof Request?input.url:input);
  assert.equal(url,endpoint);
  const h=new Headers(init.headers);
  assert.equal(h.get('authorization'),key?'Bearer '+key:null);
  for(const name of ['payment-signature','x-payment','payment-response','x-api-key','cookie'])assert.equal(h.has(name),false);
  assert.equal(init.redirect,'error');
  seen++;
  if(process.env.FIXTURE_CONNECT_FAIL==='1')return new Response(null,{status:403});
  if(init.method==='GET'||init.method==='DELETE')return new Response(null,{status:405});
  const rpc=JSON.parse(init.body);
  if(rpc.method==='initialize')return json(rpc.id,{protocolVersion:rpc.params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'fixture',version:'1.0.0'}});
  if(rpc.method.startsWith('notifications/'))return new Response(null,{status:202});
  if(rpc.method==='tools/list')return json(rpc.id,{tools:['verify_live_state','verify_receipt','unrelated_paid_tool'].map(tool)});
  if(rpc.method==='tools/call'){
    assert.ok(['verify_live_state','verify_receipt'].includes(rpc.params.name));
    return json(rpc.id,{content:[{type:'text',text:'TEST FIXTURE: request forwarded; no live proof'}]});
  }
  throw Error('Unexpected fixture RPC method');
};
process.on('exit',()=>{if(process.env.FIXTURE_EXPECT_NETWORK==='1')assert.ok(seen>0);});
