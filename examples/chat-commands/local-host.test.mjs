import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHmac,generateKeyPairSync,sign} from 'node:crypto';
import {startLocalFixture} from './local-host.mjs';

const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const cfg={slack:{secret:'synthetic_slack_fixture_only',app:'A1',team:'T1',channel:'C1',user:'U1'},
 discord:{publicKey:publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('hex'),app:'100',guild:'101',channel:'102',user:'103',role:'104'},
 telegram:{secret:'synthetic_telegram_fixture_only',username:'demo',chat:-100,user:42}};
const raw='https://example.com/ text Example Domain';
const clock=()=>String(Math.floor(Date.now()/1000));
const sf=(patch={})=>new URLSearchParams({api_app_id:'A1',team_id:'T1',channel_id:'C1',user_id:'U1',command:'/verify',trigger_id:'test.trigger.1',text:raw,response_url:'https://never-contact.invalid/',...patch}).toString();
const dc=(patch={})=>JSON.stringify({id:'200',type:2,application_id:'100',guild_id:'101',channel_id:'102',
 member:{user:{id:'103',bot:false},roles:['104']},data:{name:'verify',options:[{type:3,name:'check',value:raw}]},...patch});
const tg=(patch={},msg={})=>JSON.stringify({update_id:1,message:{message_id:7,date:Number(clock()),chat:{type:'group',id:-100},
 from:{id:42,is_bot:false},entities:[{type:'bot_command',offset:0,length:12}],text:'/verify@demo '+raw,...msg},...patch});
function slackHeaders(body,t=clock()){return {'content-type':'application/x-www-form-urlencoded','x-slack-request-timestamp':t,'x-slack-signature':'v0='+createHmac('sha256',cfg.slack.secret).update('v0:'+t+':'+body).digest('hex')};}
function discordHeaders(body,t=clock()){return {'content-type':'application/json','x-signature-timestamp':t,'x-signature-ed25519':sign(null,Buffer.from(t+body),privateKey).toString('hex')};}
const th={'content-type':'application/json','x-telegram-bot-api-secret-token':cfg.telegram.secret};
async function fixture(t,patch={}){
 let calls=[];
 const h=await startLocalFixture({...cfg,fetchImpl:async(url,o)=>{
  const q=JSON.parse(o.body);calls.push({url,o,q});
  assert.equal(url,'https://api.creatordeskai.com/v1/verify-live-state');
  assert.equal(o.method,'POST');assert.deepEqual(o.headers,{'Content-Type':'application/json'});assert.equal(o.redirect,'error');
  if(patch.fail)throw Error('isolated offline mock');
  if(patch.delay)await new Promise(r=>setTimeout(r,patch.delay));
  return {status:patch.status??200,json:async()=>({target_url:q.target_url,phase:'final',resolved_status:200,verdict:'PASS',
   receipt_id:'vls_'+'a'.repeat(32),checked_at_utc:'2027-01-01T00:00:00Z',check_results:q.checks.map((x,index)=>({index,type:x.type,status:'PASS'}))})};
 }});
 t.after(()=>h.close());
 async function send(path,body,headers){const r=await fetch(h.url+path,{method:'POST',body,headers});const b=await r.text();return {status:r.status,body:b?JSON.parse(b):null};}
 return {send,calls};
}
test('Slack signed raw body, explicit command, ephemeral reply; duplicate and concurrent delivery only once',async t=>{
 const f=await fixture(t);const b=sf();const h=slackHeaders(b);
 const results=await Promise.all([f.send('/slack/verify',b,h),f.send('/slack/verify',b,h)]);
 assert.equal(results.filter(r=>r.body?.response_type==='ephemeral').length,1);
 assert.equal(results.filter(r=>r.body===null).length,1);assert.equal(f.calls.length,1);
 assert.equal(results.find(r=>r.body).body.unfurl_links,false);
 assert.equal((await f.send('/slack/verify',b+'x',h)).status,401);
 assert.equal((await f.send('/slack/verify',b,slackHeaders(b,String(Number(clock())-301)))).status,401);
 const wrong=sf({user_id:'U2'});assert.equal((await f.send('/slack/verify',wrong,slackHeaders(wrong))).status,403);
 const wrongCommand=sf({command:'/other'});assert.equal((await f.send('/slack/verify',wrongCommand,slackHeaders(wrongCommand))).status,403);
 const duplicate=sf()+'&text=changed';assert.equal((await f.send('/slack/verify',duplicate,slackHeaders(duplicate))).status,400);
 assert.equal(f.calls.length,1);
});
test('Discord correct PING, signed raw body, exact app/guild/channel/user/role, ephemeral and no mentions',async t=>{
 const f=await fixture(t);const ping=JSON.stringify({type:1});
 assert.deepEqual(await f.send('/discord/verify',ping,discordHeaders(ping)),{status:200,body:{type:1}});
 assert.equal(f.calls.length,0);
 const b=dc(),h=discordHeaders(b);
 const r=await f.send('/discord/verify',b,h);
 assert.equal(r.body.type,4);assert.equal(r.body.data.flags,64);assert.deepEqual(r.body.data.allowed_mentions,{parse:[]});
 assert.equal((await f.send('/discord/verify',b,h)).body,null);
 assert.equal((await f.send('/discord/verify',b+' ',h)).status,401);
 assert.equal((await f.send('/discord/verify',b,discordHeaders(b,String(Number(clock())+301)))).status,401);
 for(const patch of [{guild_id:'999'},{channel_id:'999'},{application_id:'999'},{member:{user:{id:'103'},roles:[]}},{member:{user:{id:'999'},roles:['104']}},{data:{name:'other',options:[]}}]){
  const bad=dc(patch);assert.equal((await f.send('/discord/verify',bad,discordHeaders(bad))).status,403);
 }
 assert.equal(f.calls.length,1);
});
test('Telegram secret, freshness and explicitly addressed group command; no private or duplicate calls',async t=>{
 const f=await fixture(t);const b=tg();
 assert.equal((await f.send('/telegram/verify',b,{...th,'x-telegram-bot-api-secret-token':'wrong'})).status,401);
 const r=await f.send('/telegram/verify',b,th);assert.equal(r.body.method,'sendMessage');assert.equal(r.body.chat_id,-100);
 assert.deepEqual(r.body.reply_parameters,{message_id:7});
 assert.equal((await f.send('/telegram/verify',b,th)).body,null);
 for(const p of [{chat:{id:42,type:'private'}},{from:{id:43,is_bot:false}},{from:{id:42,is_bot:true}},
  {text:'/verify@other '+raw},{entities:[]},{date:Number(clock())-301},{chat:{id:-101,type:'group'}}]){
  assert.equal((await f.send('/telegram/verify',tg({update_id:2},p),th)).body,null);
 }
 assert.equal(f.calls.length,1);
});
test('bounded per-install rate, fixed path and type; no new calls after quota',async t=>{
 const f=await fixture(t,{status:429});
 for(let i=0;i<7;i++){const b=sf({trigger_id:'rate.'+i});const r=await f.send('/slack/verify',b,slackHeaders(b));if(i<5)assert.match(r.body.text,/No payment or retry attempted/);else assert.equal(r.body,null);}
 assert.equal(f.calls.length,5);
 assert.equal((await f.send('/other','{}',th)).status,404);
 assert.equal((await f.send('/slack/verify','{}',th)).status,415);
 assert.equal((await f.send('/telegram/verify','x'.repeat(17000),th)).status,413);
});
test('network failure holds once and no automatic retry; duplicate still consumed',async t=>{
 const f=await fixture(t,{fail:true});const b=sf();const h=slackHeaders(b);
 assert.match((await f.send('/slack/verify',b,h)).body.text,/Could not verify/);
 assert.equal((await f.send('/slack/verify',b,h)).body,null);assert.equal(f.calls.length,1);
});
test('no default real fetch and bounded response even if offline mock ignores signal',async t=>{
 await assert.rejects(startLocalFixture({...cfg,fetchImpl:fetch}),/offline fixture transport required/);
 const f=await fixture(t,{delay:2200});const b=dc();const at=performance.now();
 const r=await f.send('/discord/verify',b,discordHeaders(b));assert.match(r.body.data.content,/No payment or retry attempted/);
 assert(performance.now()-at<2800);assert.equal(f.calls.length,1);
});
