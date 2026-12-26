// Strict local validator for the Make public-check guide. No network or action.
import {pathToFileURL} from 'node:url';
const stop=reason=>({verdict:'HALT_AND_RECHECK',allow_human_review:false,action_performed:false,reason});
const reject=reason=>({verdict:'FAIL',allow_human_review:false,action_performed:false,reason});
const CAP=65536;
export function validTarget(target){
 if(typeof target!=='string'||target.length>2048||/[?#\\\s]/.test(target))return false;
 try{const u=new URL(target);return u.href===target&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.hostname.includes('.')&&!u.hostname.endsWith('.')&&!/^(?:\d+\.){3}\d+$/.test(u.hostname)&&! /\.(?:local|localhost|internal|test|invalid|example|onion)$/.test(u.hostname)}catch{return false}
}
export function validWords(value){
 return typeof value==='string'&&value===value.trim()&&value.length>0&&value.length<=200&&!/[\x00-\x1f\x7f]/.test(value)&&!/(?:https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:password|passcode|secret|api[ _-]?key|token|authorization)\b)/i.test(value)&&!/(?:\+?\d{1,3}[ .-]?)?(?:\(\d{3}\)|\b\d{3})[ .-]?\d{3}[ .-]?\d{4}\b|\b\d{3}[- .]\d{4}\b/.test(value)
}
export function request(target,words){
 if(!validTarget(target)||!validWords(words))throw Error('Use a canonical public HTTPS link and short public text, without private data.');
 return {target_url:target,phase:'final',checks:[{type:'url_status',expected:200},{type:'output_contains',expected:words}]};
}
function iso(value){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value))return NaN;
 const t=Date.parse(value);
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,19)===value.slice(0,19)?t:NaN;
}
function parse(text){
 if(typeof text!=='string'||Buffer.byteLength(text,'utf8')>CAP)throw Error('body');
 const parsed=JSON.parse(text),stack=[];
 for(const m of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)){
  const token=m[0];
  if(token==='{'||token==='['){if(stack.length>=64)throw Error('depth');stack.push(new Set())}
  else if(token==='}'||token===']')stack.pop();
  else{
   let i=m.index+token.length;
   while(i<text.length&&/\s/.test(text[i]))i++;
   if(text[i]!==':')continue;
   const key=JSON.parse(token),seen=stack.at(-1);
   if(!seen||seen.has(key))throw Error('duplicate');
   seen.add(key);
  }
 }
 return parsed;
}
export function evaluate(input,now=Date.now()){
 const {target,words,started_at_utc,statusCode,contentType,body}=input??{};
 if(!input||Object.keys(input).some(k=>!['target','words','started_at_utc','statusCode','contentType','body'].includes(k)))return stop('No complete raw response envelope.');
 try{request(target,words)}catch{return stop('Invalid original public check.')}
 const started=iso(started_at_utc);
 if(!Number.isFinite(now)||!Number.isFinite(started)||started>now+5000||now-started>120000)return stop('Run start is absent, stale or invalid.');
 if(statusCode===402)return stop('Payment required. No payment was attempted.');
 if(statusCode===429)return stop('Rate/quota limit. Do not retry automatically.');
 if(statusCode!==200)return stop('No HTTP 200 verifier response.');
 if(typeof contentType!=='string'||!/^application\/json(?:\s*;|$)/i.test(contentType))return stop('Unexpected response media type.');
 let data;
 try{data=parse(body)}catch{return stop('Malformed, duplicate-key or oversized JSON.')}
 if(!data||typeof data!=='object'||Array.isArray(data))return stop('Invalid response body.');
 const {verdict,receipt_id:id,receipt_url,target_url,phase,checked_at_utc:time,resolved_status:code,check_results:rows}=data;
 const when=iso(time);
 if(target_url!==target||phase!=='final'||!/^vls_[0-9a-f]{32}$/.test(id??'')||receipt_url!=='https://creatordeskai.com/verify/'+id||
    !Number.isFinite(when)||when<started-5000||when>now+5000||now-when>120000||data.drift_detected!==null||
    !(code===null||(Number.isInteger(code)&&code>=100&&code<=599))||!Array.isArray(rows)||rows.length!==2||
    rows.some((r,i)=>r?.index!==i||r.type!== (i===0?'url_status':'output_contains')||!['PASS','FAIL','UNOBSERVED'].includes(r.status)))return stop('Response does not match the fresh requested check.');
 const aggregate=rows.some(r=>r.status==='UNOBSERVED')?'HALT_AND_RECHECK':rows.some(r=>r.status==='FAIL')?'FAIL':'PASS';
 if(verdict!==aggregate||(rows[0].status==='PASS'&&code!==200)||(rows[0].status==='FAIL'&&(code===null||code===200))||(rows[0].status!=='PASS'&&rows[1].status!=='UNOBSERVED'))return stop('Conflicting evidence.');
 if(verdict==='FAIL')return reject('Expected public evidence did not match.');
 if(verdict!=='PASS')return stop('Not all evidence could be checked.');
 return {verdict:'PASS',allow_human_review:true,action_performed:false,target_url:target,checked_at_utc:time,receipt_id:id,checks:rows.map(r=>({type:r.type,status:r.status})),reason:'Raw provider summary matched the selected check and run. Review separately; no action authorized. The provider receipt reference is not independent signature verification.'};
}
async function main(){
 const [target,words,started_at_utc,status,contentType,...extra]=process.argv.slice(2);
 let result;
 try{
  if(extra.length||!/^\d{3}$/.test(status??''))throw Error('arguments');
  const chunks=[];let length=0;
  for await(const chunk of process.stdin){length+=chunk.length;if(length>CAP)throw Error('size');chunks.push(chunk)}
  const body=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
  result=evaluate({target,words,started_at_utc,statusCode:Number(status),contentType,body});
 }catch{result=stop('Provide the exact raw public response, status, media type and this run start; invalid or oversized input.')}
 console.log(JSON.stringify(result,null,2));process.exitCode=result.allow_human_review?0:2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
