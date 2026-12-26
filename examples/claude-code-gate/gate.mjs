// Owner-operated example. No automatic install, no secrets, no untrusted shell commands.
import {createHash} from 'node:crypto';
import {open,realpath,lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {pathToFileURL} from 'node:url';
export const ENDPOINT='https://api.creatordeskai.com/v1/verify-live-state';
const cap=65536,manifestCap=16384;
const freeze=Object.freeze;
const halt=reason=>freeze({verdict:'HALT_AND_RECHECK',reason,release_permitted:false});
const sha=b=>createHash('sha256').update(b).digest('hex');
export {sha as digest};
export function parseUnique(text){
 const data=JSON.parse(text),stack=[];
 for(const m of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)){
  const token=m[0];if(token==='{'||token==='['){if(stack.length>=64)throw Error('depth');stack.push(new Set())}
  else if(token==='}'||token===']')stack.pop();
  else {let i=m.index+token.length;while(i<text.length&&/\s/.test(text[i]))i++;if(text[i]!==':')continue;const key=JSON.parse(token),seen=stack.at(-1);if(!seen||seen.has(key))throw Error('duplicate');seen.add(key)}
 }return data
}
const exactKeys=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===keys.slice().sort().join('|');
const idLike=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(x);
function iso(v){
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v))return NaN;
 const m=Date.parse(v);return Number.isFinite(m)&&new Date(m).toISOString().slice(0,19)===v.slice(0,19)?m:NaN;
}
function safeTarget(v){
 if(typeof v!=='string'||v.length>2048||/[?#\\\s]/.test(v))return false;
 try{const u=new URL(v),path=decodeURIComponent(u.pathname);return u.href===v&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.hostname.includes('.')&&!u.hostname.endsWith('.')&&!/^(?:\d+\.){3}\d+$/.test(u.hostname)&&!/\.(?:local|localhost|internal|test|invalid|example|onion)$/i.test(u.hostname)&&!/[?#@\\%\x00-\x1f\x7f]/.test(path)&&!/(?:^|\/)(?:private|admin|login|token|secret|reset|invite|session)(?:\/|$)/i.test(path)}catch{return false}
}
function safeWords(v){return typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=200&&!/[\x00-\x1f\x7f]/.test(v)&&!/(?:https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:password|passcode|secret|api[ _-]?key|token|authorization|credential|email|phone)\b|\b\d{9,}\b|\b\d{3}[- .]\d{3}[- .]\d{4}\b|\+\d[\d ().-]{6,}\d)/i.test(v)}
export function approvedManifest(raw,expected,mode,now){
 if(!Buffer.isBuffer(raw)||raw.length>manifestCap||!/^[a-f0-9]{64}$/.test(expected||'')||sha(raw)!==expected)throw Error('manifest digest');
 const m=parseUnique(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 if(!exactKeys(m,['version','task_id','mode','session_id','approved_at','expires_at','target_url','obligations'])||m.version!==1||m.mode!==mode||!['release','hook'].includes(mode)||!idLike(m.task_id)||!safeTarget(m.target_url))throw Error('manifest');
 if(mode==='release'?m.session_id!==null:!idLike(m.session_id))throw Error('session');
 const a=iso(m.approved_at),e=iso(m.expires_at);
 if(!Number.isFinite(a)||!Number.isFinite(e)||a>now||e<=now||e<=a||e-a>86400000)throw Error('expiry');
 if(!Array.isArray(m.obligations)||m.obligations.length<1||m.obligations.length>4)throw Error('obligations');
 const ids=new Set(),words=new Set();
 for(const r of m.obligations){
  if(!r||!idLike(r.id)||ids.has(r.id))throw Error('id');ids.add(r.id);
  if(r.kind==='unsupported'){if(!exactKeys(r,['id','kind']))throw Error('unsupported shape');continue}
  if(r.kind!=='public_text'||!exactKeys(r,['id','kind','expected'])||!safeWords(r.expected)||words.has(r.expected))throw Error('public text');words.add(r.expected);
 }
 return freeze({...m,obligations:freeze(m.obligations.map(freeze)),digest:expected});
}
export function hookSession(raw,manifest){
 if(!Buffer.isBuffer(raw)||raw.length>cap)throw Error('hook input');
 const d=parseUnique(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 // Deliberately ignore last_assistant_message, transcript_path, cwd, prompt text, and all other fields.
 if(!d||typeof d!=='object'||Array.isArray(d)||d.hook_event_name!=='Stop'||d.session_id!==manifest.session_id||d.stop_hook_active!==false)throw Error('wrong or repeated hook');
}
async function rawBody(response,signal){
 const n=response.headers.get('content-length');
 if(n!==null&&(!/^\d+$/.test(n)||Number(n)>cap))throw Error('size');
 if(!response.body||typeof response.body.getReader!=='function')throw Error('stream');
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{for(;;){if(signal.aborted)throw Error('timeout');const {done,value}=await reader.read();if(done)break;if(!ArrayBuffer.isView(value))throw Error('bytes');size+=value.byteLength;if(size>cap)throw Error('cap');chunks.push(Buffer.from(value.buffer,value.byteOffset,value.byteLength))}}
 finally{try{await reader.cancel()}catch{}reader.releaseLock()}
 return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size));
}
export function validate(data,m,started,now){
 if(!data||typeof data!=='object'||Array.isArray(data))return halt('INVALID_EVIDENCE');
 const rows=data.check_results,when=iso(data.checked_at_utc),expected=['url_status',...m.obligations.map(()=> 'output_contains')],v=data.verdict,code=data.resolved_status;
 if(data.target_url!==m.target_url||data.phase!=='final'||!/^vls_[0-9a-f]{32}$/.test(data.receipt_id??'')||data.receipt_url!=='https://creatordeskai.com/verify/'+data.receipt_id||!Number.isFinite(when)||when<started||when>now+5000||now<started||now-when>120000||now-started>120000||data.drift_detected!==null||!(code===null||(Number.isInteger(code)&&code>=100&&code<=599))||!Array.isArray(rows)||rows.length!==expected.length||rows.some((r,i)=>r?.index!==i||r.type!==expected[i]||!['PASS','FAIL','UNOBSERVED'].includes(r.status)))return halt('INVALID_EVIDENCE');
 const agg=rows.some(r=>r.status==='UNOBSERVED')?'HALT_AND_RECHECK':rows.some(r=>r.status==='FAIL')?'FAIL':'PASS';
 if(v!==agg||(rows[0].status==='PASS'&&code!==200)||(rows[0].status==='FAIL'&&(code===null||code===200))||(rows[0].status!=='PASS'&&rows.slice(1).some(r=>r.status!=='UNOBSERVED')))return halt('CONFLICTING_EVIDENCE');
 return freeze({verdict:v,reason:v==='PASS'?'PUBLIC_MATCH':v==='FAIL'?'PUBLIC_MISMATCH':'INCOMPLETE_EVIDENCE',receipt_id:data.receipt_id,checked_at_utc:data.checked_at_utc,check_count:rows.length,release_permitted:v==='PASS'&&m.mode==='release'});
}
export async function checkOnce(m,{fetcher=fetch,claim,now=Date.now,timeoutMs=12000}={}){
 if(m.obligations.some(r=>r.kind==='unsupported'))return halt('UNSUPPORTED_OBLIGATION');
 if(iso(m.expires_at)<=now())return halt('APPROVAL_EXPIRED');
 try{if(typeof claim!=='function'||!await claim(m.digest))return halt('ATTEMPT_ALREADY_USED')}catch{return halt('ATTEMPT_STATE_UNAVAILABLE')}
 const started=now();if(iso(m.expires_at)<=started)return halt('APPROVAL_EXPIRED');
 const controller=new AbortController();let timer;
 const timeout=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(halt('TIMEOUT'))},timeoutMs)});
 const run=async()=>{
 try{
 const response=await fetcher(ENDPOINT,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({target_url:m.target_url,phase:'final',checks:[{type:'url_status',expected:200},...m.obligations.map(r=>({type:'output_contains',expected:r.expected}))]}),credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});
 if(!response||response.redirected||response.url!==ENDPOINT)return halt('INVALID_ORIGIN');
 if(response.status===402)return halt('PAYMENT_REQUIRED_NO_PAYMENT');
 if(response.status===429)return halt('RATE_LIMIT_NO_RETRY');
 if(response.status!==200||!/^application\/json(?:\s*;|$)/i.test(response.headers?.get?.('content-type')||''))return halt('VERIFIER_UNAVAILABLE');
 const data=parseUnique(await rawBody(response,controller.signal)),ended=now();
 if(iso(m.expires_at)<=ended)return halt('APPROVAL_EXPIRED');
 return validate(data,m,started,ended);
 }catch{return halt('VERIFIER_UNAVAILABLE')}
 };
 try{return await Promise.race([run(),timeout])}finally{clearTimeout(timer);controller.abort()}
}
export function hookOutput(result){
 if(result.verdict==='PASS')return {systemMessage:'Verify public evidence matched for this example scope. This does not prove the whole task. A Stop hook is not a release authority.'};
 return {continue:false,stopReason:'Verify could not confirm the approved public scope ('+result.reason+'). Leave work unverified. No automatic retry, payment or repair.'};
}
export function releaseExit(result){return result.verdict==='PASS'&&result.release_permitted===true?0:1}
async function readBounded(path,limit){
 if(!isAbsolute(path)||await realpath(path)!==path)throw Error('absolute regular file required');
 const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const st=await f.stat();if(!st.isFile()||st.size>limit)throw Error('size');const b=Buffer.alloc(limit+1);let offset=0;for(;;){const n=await f.read(b,offset,b.length-offset,null);if(!n.bytesRead)break;offset+=n.bytesRead;if(offset>limit)throw Error('size')}return b.subarray(0,offset)}
 finally{await f.close()}
}
export async function claimIn(dir,digest){
 if(!isAbsolute(dir)||await realpath(dir)!==dir||!(await lstat(dir)).isDirectory()||!/^[a-f0-9]{64}$/.test(digest))throw Error('state dir');
 // Owner must protect directory and script from AI writes. Never delete a used reservation for retry.
 try{const f=await open(join(dir,digest+'.used'),'wx',0o600);try{await f.sync()}finally{await f.close()}return true}
 catch(e){if(e.code==='EEXIST')return false;throw e}
}
async function stdinBounded(){const chunks=[];let n=0;for await(const chunk of process.stdin){n+=chunk.length;if(n>cap)throw Error('input size');chunks.push(chunk)}return Buffer.concat(chunks,n)}
async function cli(args){
 const [flag,path,expected,dir,consent]=args,mode=flag==='--hook'?'hook':'release';let result=halt('APPROVAL_OR_HOOK_INVALID');
 try{
 if(args.length!==5||!['--hook','--release'].includes(flag)||consent!=='--live-free')throw Error('explicit free opt-in');
 const m=approvedManifest(await readBounded(path,manifestCap),expected,mode,Date.now());
 if(mode==='hook')hookSession(await stdinBounded(),m);
 result=await checkOnce(m,{claim:d=>claimIn(dir,d)});
 }catch{}
 // Never print hook input, paths, expected text, raw response or errors from external sources.
 if(mode==='hook'){console.log(JSON.stringify(hookOutput(result)));return 0}
 console.log(JSON.stringify(result));return releaseExit(result);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.exitCode=await cli(process.argv.slice(2));
