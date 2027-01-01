import {createServer} from 'node:http';
import {createHmac,createHash,createPublicKey,timingSafeEqual,verify} from 'node:crypto';
import {slackCommand,discordCommand,telegramCommand} from './adapter.mjs';

const MAX_BODY=16_384, MAX_REPLAY=256, SKEW=300, TTL=600, RATE=5;
const hold='Could not verify within this request. No payment or retry attempted.';
const plain=(a,b)=>typeof a==='string' && typeof b==='string' && Buffer.byteLength(a)===Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a),Buffer.from(b));
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,128}$/.test(x);
const now=()=>Math.floor(Date.now()/1000);
const recent=(s,t)=>typeof s==='string'&&/^\d{10}$/.test(s)&&Math.abs(Number(s)-t)<=SKEW;
const hex=(s,n)=>typeof s==='string'&&new RegExp('^[a-fA-F0-9]{'+n+'}$').test(s);

function oneHeader(req,name){
 const raw=req.rawHeaders;
 const values=[];
 for(let i=0;i<raw.length;i+=2)if(raw[i].toLowerCase()===name)values.push(raw[i+1]);
 return values.length===1?values[0]:null;
}
function json(res,status,data=null){
 res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 res.end(data===null?'':JSON.stringify(data));
}
async function rawBody(req){
 const parts=[];let len=0;
 for await(const chunk of req){len+=chunk.length;if(len>MAX_BODY)throw Error('size');parts.push(chunk);}
 return Buffer.concat(parts);
}
function cleanForm(raw){
 const entries=new URLSearchParams(raw.toString('utf8'));
 const out=Object.create(null);
 for(const [k,v] of entries){if(Object.hasOwn(out,k))throw Error('duplicate');out[k]=v;}
 return out;
}
function within(promise, fallback){
 let timer;
 return Promise.race([promise,new Promise(resolve=>{timer=setTimeout(()=>resolve(fallback),1700);})]).finally(()=>clearTimeout(timer));
}

// One local, explicitly allowlisted installation per platform. No config is
// loaded from env/disk, no default fetch, and no public binding or callbacks.
// In production a persistent atomic claim store and provider-approved host
// transport must be independently reviewed; this intentionally isn't one.
export async function startLocalFixture({slack,discord,telegram,fetchImpl}){
 if(typeof fetchImpl!=='function'||fetchImpl===globalThis.fetch)throw Error('offline fixture transport required');
 if(!slack||!discord||!telegram||typeof slack.secret!=='string'||slack.secret.length<16||
   !hex(discord.publicKey,64)||typeof telegram.secret!=='string'||!/^[-_A-Za-z0-9]{16,256}$/.test(telegram.secret)||
   ![slack.app,slack.team,slack.channel,slack.user,discord.app,discord.guild,discord.channel,discord.user,discord.role,telegram.username].every(validId)||
   !Number.isSafeInteger(telegram.chat)||telegram.chat>=0||!Number.isSafeInteger(telegram.user)||telegram.user<=0)throw Error('fixture configuration');
 const key=createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),Buffer.from(discord.publicKey,'hex')]),format:'der',type:'spki'});
 const replay=new Map(), rates=new Map();
 function claim(platform,id,t){
  for(const [k,v] of replay)if(v<=t)replay.delete(k);
  const h=createHash('sha256').update(platform+':'+id).digest('hex');
  if(replay.has(h)||replay.size>=MAX_REPLAY)return false;
  replay.set(h,t+TTL);
  const prev=rates.get(platform);
  const bucket=prev&&prev.until>t?prev:{until:t+60,count:0};
  if(bucket.count>=RATE)return false;
  bucket.count++;rates.set(platform,bucket);return true;
 }
 const opts={fetchImpl,timeoutMs:1200};
 const slackHold={response_type:'ephemeral',text:hold,unfurl_links:false,unfurl_media:false};
 const discordHold={content:hold,flags:64,allowed_mentions:{parse:[]}};
 const server=createServer({maxHeaderSize:8192,requestTimeout:2500,headersTimeout:2000},async(req,res)=>{
  try{
   if(req.method!=='POST'||!['/slack/verify','/discord/verify','/telegram/verify'].includes(req.url))return json(res,404);
   const content=oneHeader(req,'content-type');
   if(content!== (req.url==='/slack/verify'?'application/x-www-form-urlencoded':'application/json'))return json(res,415);
   if(req.headers['content-encoding']||Number(req.headers['content-length'])>MAX_BODY)return json(res,413);
   const raw=await rawBody(req),t=now();
   if(req.url==='/slack/verify'){
    const stamp=oneHeader(req,'x-slack-request-timestamp'),sig=oneHeader(req,'x-slack-signature');
    if(!recent(stamp,t)||typeof sig!=='string'||!/^v0=[a-f0-9]{64}$/.test(sig)||
       !plain(sig,'v0='+createHmac('sha256',slack.secret).update('v0:'+stamp+':').update(raw).digest('hex')))return json(res,401);
    const f=cleanForm(raw);
    if(f.api_app_id!==slack.app||f.team_id!==slack.team||f.channel_id!==slack.channel||f.user_id!==slack.user||f.command!=='/verify'||!validId(f.trigger_id)||typeof f.text!=='string')return json(res,403);
    if(!claim('slack',f.trigger_id,t))return json(res,200);
    return json(res,200,await within(slackCommand(f,opts),slackHold));
   }
   if(req.url==='/discord/verify'){
    const stamp=oneHeader(req,'x-signature-timestamp'),sig=oneHeader(req,'x-signature-ed25519');
    if(!recent(stamp,t)||!hex(sig,128)||!verify(null,Buffer.concat([Buffer.from(stamp),raw]),key,Buffer.from(sig,'hex')))return json(res,401);
    const i=JSON.parse(raw.toString('utf8'));
    if(i?.type===1)return json(res,200,{type:1});
    const o=i?.data?.options;
    if(i?.type!==2||i.application_id!==discord.app||i.guild_id!==discord.guild||i.channel_id!==discord.channel||
       i.member?.user?.id!==discord.user||i.member.user.bot===true||!Array.isArray(i.member.roles)||!i.member.roles.includes(discord.role)||
       !validId(i.id)||i.data?.name!=='verify'||!Array.isArray(o)||o.length!==1||o[0].name!=='check'||o[0].type!==3||typeof o[0].value!=='string')return json(res,403);
    if(!claim('discord',i.id,t))return json(res,200);
    return json(res,200,{type:4,data:await within(discordCommand(i,opts),discordHold)});
   }
   if(!plain(oneHeader(req,'x-telegram-bot-api-secret-token'),telegram.secret))return json(res,401);
   const u=JSON.parse(raw.toString('utf8')),m=u?.message;
   if(!Number.isSafeInteger(u?.update_id)||u.update_id<0||!m||!['group','supergroup'].includes(m.chat?.type)||
      m.chat.id!==telegram.chat||m.from?.id!==telegram.user||m.from.is_bot!==false||
      !Number.isSafeInteger(m.date)||Math.abs(m.date-t)>SKEW||!Number.isSafeInteger(m.message_id)||m.message_id<=0||
      m.entities?.[0]?.type!=='bot_command'||m.entities[0].offset!==0||!Number.isSafeInteger(m.entities[0].length)||
      typeof m.text!=='string'||m.text.slice(0,m.entities[0].length)!=='/verify@'+telegram.username||
      m.text[m.entities[0].length]!==' ')return json(res,200);
   if(!claim('telegram',String(u.update_id),t))return json(res,200);
   const fallback={method:'sendMessage',chat_id:telegram.chat,text:hold,reply_parameters:{message_id:m.message_id},link_preview_options:{is_disabled:true}};
   return json(res,200,await within(telegramCommand(u,telegram.username,opts),fallback));
  }catch{if(!res.headersSent)json(res,400);else res.end();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);})};
}
