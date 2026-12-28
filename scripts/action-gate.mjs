import { appendFileSync } from 'node:fs';
export const ENDPOINT = 'https://api.creatordeskai.com/v1/verify-live-state';
const MAX_BODY=65536, MAX_DEPTH=64;
const fieldNames=['receipt_id','verdict','reason','phase','target_url','resolved_status','canonical_sha256','drift_detected','checked_at_utc','receipt_url','check_results'];
const publicFields=['proof_url','badge_svg_url','badge_markdown'];
const rowNames=['index','type','status','reason'];
const types=['url_status','output_contains','json_path_equals','header_contains','regex_matches','canonical_sha256_matches'];
const presets=['http_healthy','html_content_present','json_valid'];
const headerNames=['cache-control','content-language','content-type','etag','last-modified','x-robots-tag','x-release-id'];
const phases=['baseline','pre_action','final'];
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,n)=>plain(x)&&Object.keys(x).length===n.length&&n.every(k=>Object.hasOwn(x,k));
const str=(x,min,max)=>typeof x==='string'&&x.length>=min&&x.length<=max;
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const code=x=>Number.isInteger(x)&&x>=100&&x<=599;
const eligible=x=>code(x)&&x>=200&&x<300&&x!==206;
const utc=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString()===x;
const rowReasons={PASS:'Condition satisfied.',FAIL:'Condition not satisfied.',UNOBSERVED:'Insufficient evidence.'};
const verdictReasons={PASS:'All conditions satisfied.',FAIL:'A condition failed.',HALT_AND_RECHECK:'Insufficient evidence.'};
const challengeReason='Access challenge detected. Content unobserved.';
const noEntity=x=>x===204||x===205||x===304;
const error=(m)=>{throw Error(m)};
export function parseStrict(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>MAX_BODY)error('FORMAT');
 const v=JSON.parse(raw),stack=[];
 // JSON.parse verifies syntax. Independently detect duplicate names (including escaped names)
 // and excessive depth before any parsed object can influence a verdict.
 for(const m of raw.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)){
  const t=m[0];
  if(t==='{'||t==='['){if(stack.length>=MAX_DEPTH)error('FORMAT');stack.push(t==='{'?new Set():null)}
  else if(t==='}'||t===']')stack.pop();
  else {const s=stack.at(-1);if(s instanceof Set&&/^\s*:/.test(raw.slice(m.index+t.length))){const k=JSON.parse(t);if(s.has(k))error('FORMAT');s.add(k)}}
 }
 return v;
}
function validCheck(c){
 if(!plain(c)||Object.keys(c).some(k=>!['type','expected','target','negate'].includes(k))||!Object.hasOwn(c,'type')||!Object.hasOwn(c,'expected')||!types.includes(c.type)||Object.hasOwn(c,'negate')&&typeof c.negate!=='boolean')return false;
 const target=Object.hasOwn(c,'target'),e=c.expected;
 if(c.type==='url_status')return !target&&code(e);
 if(c.type==='output_contains')return !target&&str(e,1,1024);
 if(c.type==='regex_matches')return !target&&str(e,1,256);
 if(c.type==='canonical_sha256_matches')return !target&&digest(e);
 if(c.type==='header_contains')return target&&headerNames.includes(c.target)&&str(e,1,512);
 if(c.type==='json_path_equals')return target&&str(c.target,0,512)&&/^(?:\/(?:[^~/]|~[01])*)*$/.test(c.target)&&(typeof e==='boolean'||typeof e==='number'&&Number.isFinite(e)||str(e,0,1024));
 return false;
}
export function validateInputs(env){
 if(!str(env.VLS_TARGET_URL,1,2048)||/[\u0000-\u0020\u007f\\]/.test(env.VLS_TARGET_URL))error('INPUT');
 const url=new URL(env.VLS_TARGET_URL);
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)error('INPUT');
 const phase=env.VLS_PHASE||'final';if(!phases.includes(phase))error('INPUT');
 const input={target_url:env.VLS_TARGET_URL,phase};
 const raw=env.VLS_CHECKS_JSON;
 if(raw!==undefined&&typeof raw!=='string')error('INPUT');
 if(raw?.trim()){
  const checks=parseStrict(raw);if(!Array.isArray(checks)||checks.length<1||checks.length>19||!checks.every(validCheck))error('INPUT');
  input.checks=checks;
 }else{const preset=env.VLS_PRESET||'http_healthy';if(!presets.includes(preset))error('INPUT');input.preset=preset}
 const key=env.VLS_API_KEY?.trim();if(key&&!/^vls_[A-Za-z0-9_-]{43}$/.test(key))error('INPUT');
 const headers={'Content-Type':'application/json','Accept':'application/json'};
 if(key)headers.Authorization='Bearer '+key;
 const share=!key&&env.VLS_PUBLIC_PROOF==='true';
 if(share)headers['X-Verify-Public-Proof']='1';
 return {share,input,normalizedTarget:url.href,expectedRows:input.checks??[{type:input.preset}],headers};
}
export async function readBoundedResponse(response){
 if(!response||response.redirected!==false||response.url!==ENDPOINT)error('ORIGIN');
 if(response.status!==200)error(response.status===402?'QUOTA':response.status===429?'RATE':'HTTP');
 const media=response.headers?.get('content-type');
 if(typeof media!=='string'||!/^application\/json(?:\s*;\s*charset\s*=\s*["']?utf-8["']?)?\s*$/i.test(media)||response.headers?.get('content-range')!=null)error('FORMAT');
 const length=response.headers?.get('content-length');
 if(length!=null&&(!/^\d+$/.test(length)||!Number.isSafeInteger(Number(length))||Number(length)>MAX_BODY))error('FORMAT');
 if(!response.body?.getReader)error('FORMAT');
 const reader=response.body.getReader();let total=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;if(!(value instanceof Uint8Array))error('FORMAT');total+=value.byteLength;if(total>MAX_BODY)error('FORMAT');chunks.push(value)}
  // Content-Length is transport length; for compressed response it can differ from decoded bytes.
  const encoding=response.headers.get('content-encoding');
  if(length!=null&&(!encoding||encoding==='identity')&&Number(length)!==total)error('FORMAT');
  return parseStrict(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,total)));
 }catch(e){try{await reader.cancel()}catch{}throw e}finally{try{reader.releaseLock()}catch{}}
}
function safePublicOutputs(proof,core,ended){
 const url=proof.proof_url,badge=proof.badge_svg_url,markdown=proof.badge_markdown;
 const empty={proof_url:'',badge_markdown:''},prefix='https://api.creatordeskai.com/proof/';
 if(typeof url!=='string'||!url.startsWith(prefix)||url.length>prefix.length+4000||badge!==url+'/badge.svg')return empty;
 const token=url.slice(prefix.length),m=/^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{86})$/.exec(token);
 if(!m||m[0]!==token)return empty;
 const label=core.verdict==='HALT_AND_RECHECK'?'UNVERIFIED':core.verdict;
 const expected='[![Verified by Creator Desk — '+label+']('+badge+')]('+url+')';
 if(markdown!==expected)return empty;
 // Display binding only: the public proof server authenticates its signature.
 try{
  const bytes=Buffer.from(m[1],'base64url');
  if(bytes.toString('base64url')!==m[1])return empty;
  const encoded=new TextDecoder('utf-8',{fatal:true}).decode(bytes),envelope=parseStrict(encoded);
  const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v!==null&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
  if(!exact(envelope,['payload','digest'])||!digest(envelope.digest)||canonical(envelope)!==encoded)return empty;
  const p=envelope.payload,safeTypes=new Set([...types,'preset','public']);
  if(!exact(p,['key_id','schema','receipt_id','verdict','checked_at_utc','expires_at_ms','nonce','rows'])||
   p.schema!=='verify-public-share/1'||p.receipt_id!==core.receipt_id||p.verdict!==core.verdict||p.checked_at_utc!==core.checked_at_utc||
   !digest(p.key_id)||typeof p.nonce!=='string'||!/^[a-f0-9]{32}$/.test(p.nonce)||
   p.expires_at_ms!==Date.parse(core.checked_at_utc)+7*86400000||ended>=p.expires_at_ms||
   !Array.isArray(p.rows)||p.rows.length!==core.check_results.length||p.rows.some((r,i)=>!exact(r,['type','status'])||r.status!==core.check_results[i].status||r.type!==(safeTypes.has(core.check_results[i].type)?core.check_results[i].type:'public')))return empty;
  return {proof_url:url,badge_markdown:expected};
 }catch{return empty;}
}
export function validateEvidence(proof,contract,started,ended){
 const optional=contract.share&&plain(proof)&&publicFields.some(k=>Object.hasOwn(proof,k));
 const shareProof=optional?proof:null;
 if(optional)proof=Object.fromEntries(Object.entries(proof).filter(([k])=>!publicFields.includes(k)));
 if(!exact(proof,fieldNames)||proof.target_url!==contract.normalizedTarget||proof.phase!==contract.input.phase||
  !str(proof.receipt_id,36,36)||!/^vls_[a-f0-9]{32}$/.test(proof.receipt_id)||proof.receipt_url!=='https://creatordeskai.com/verify/'+proof.receipt_id||
  typeof proof.reason!=='string'||!utc(proof.checked_at_utc)||
  !Number.isFinite(started)||!Number.isFinite(ended)||ended<started||ended-started>30000||
  Date.parse(proof.checked_at_utc)<started-2000||Date.parse(proof.checked_at_utc)>ended+2000||
  !(proof.resolved_status===null||code(proof.resolved_status))||!(proof.canonical_sha256===null||digest(proof.canonical_sha256))||
  proof.drift_detected!==null||!Array.isArray(proof.check_results)||proof.check_results.length!==contract.expectedRows.length)error('EVIDENCE');
 const statuses=[];
 for(let i=0;i<contract.expectedRows.length;i++){
  const c=contract.expectedRows[i],r=proof.check_results[i],observed=proof.resolved_status,d=proof.canonical_sha256;
  if(!exact(r,rowNames)||r.index!==i||r.type!==c.type||typeof r.status!=='string'||!Object.hasOwn(rowReasons,r.status)||r.reason!==rowReasons[r.status])error('EVIDENCE');
  statuses.push(r.status);
  if(r.status==='UNOBSERVED')continue;
  if(!code(observed)||observed===206)error('EVIDENCE');
  const matched=r.status==='PASS';
  // 204/205/304 do not establish body content. Headers and exact status are separate.
  if(noEntity(observed)){
   if(c.type==='output_contains'&&(observed===204||observed===205)){
    // Empty entity cannot contain a nonempty literal; known negated absence is
    // allowed, while positive PASS or negated FAIL contradicts that empty body.
    if(matched!==(c.negate??false))error('EVIDENCE');
   }else if(matched&&['html_content_present','json_valid','output_contains','regex_matches','json_path_equals','canonical_sha256_matches'].includes(c.type))error('EVIDENCE');
  }
  if(c.type==='url_status'){
   if(matched!==((observed===c.expected)!==(c.negate??false)))error('EVIDENCE');
  }else if(presets.includes(c.type)){
   if(matched&&!eligible(observed))error('EVIDENCE');
   if(c.type==='http_healthy'&&matched!==eligible(observed))error('EVIDENCE');
   if(c.type==='json_valid'&&matched!== (eligible(observed)&&d!==null))error('EVIDENCE');
  }else{
   if(!eligible(observed))error('EVIDENCE');
   if((c.type==='json_path_equals'||c.type==='canonical_sha256_matches')&&d===null)error('EVIDENCE');
   if(c.type==='canonical_sha256_matches'&&matched!==((d===c.expected)!==(c.negate??false)))error('EVIDENCE');
  }
 }
 const verdict=statuses.includes('UNOBSERVED')?'HALT_AND_RECHECK':statuses.includes('FAIL')?'FAIL':'PASS';
 if(proof.verdict!==verdict)error('EVIDENCE');
 // This Action cannot submit a baseline or strict_bot_wall_fail. Challenge is HALT
 // only with every predicate unobserved. No other aggregate reason can authenticate PASS.
 if(proof.reason===challengeReason){
  if(verdict!=='HALT_AND_RECHECK'||statuses.some(x=>x!=='UNOBSERVED')||proof.canonical_sha256!==null)error('EVIDENCE');
 }else if(proof.reason!==verdictReasons[verdict])error('EVIDENCE');
 // The released reader derives canonical JSON only from eligible, known 2xx.
 // Compliant 204/205 have no entity; nonempty injected JSON on those status
 // codes is conservatively rejected as nonconforming, not claimed impossible
 // from the factory implementation alone.
 if((!eligible(proof.resolved_status)||noEntity(proof.resolved_status))&&proof.canonical_sha256!==null)error('EVIDENCE');
 return {verdict,receipt_id:proof.receipt_id,receipt_url:proof.receipt_url,canonical_sha256:proof.canonical_sha256??'',...(shareProof?safePublicOutputs(shareProof,proof,ended):{})};
}
const messages={PASS:'Selected public predicates passed at check time. This is a scoped response, not independent signature proof.',FAIL:'A required public condition failed.',HALT_AND_RECHECK:'Required evidence unavailable or incomplete.',QUOTA:'Payment required or free quota exhausted. No payment attempted.',RATE:'Rate limited. No automatic retry.'};
const clean=value=>String(value??'').replace(/[\r\n|]/g,' ').slice(0,500);
export async function run(env=process.env,request=fetch,clock=Date.now){
 let result={verdict:'HALT_AND_RECHECK',receipt_id:'',receipt_url:'',canonical_sha256:''},message=messages.HALT_AND_RECHECK;
 try{
  const c=validateInputs(env),started=clock();
  const signal=AbortSignal.timeout(12000);
  let timer;
  try {
   const proof=await Promise.race([
    (async()=>readBoundedResponse(await request(ENDPOINT,{method:'POST',headers:c.headers,body:JSON.stringify(c.input),signal,redirect:'error',credentials:'omit',cache:'no-store'})))(),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('TIMEOUT')),12000)})
   ]);
   result=validateEvidence(proof,c,started,clock());message=messages[result.verdict];
  }finally{clearTimeout(timer)}
 }catch(e){message=e?.message==='QUOTA'?messages.QUOTA:e?.message==='RATE'?messages.RATE:messages.HALT_AND_RECHECK}
 if(result.verdict==='HALT_AND_RECHECK'&&env.VLS_FAIL_ON_HALT==='false')message+=' Advisory only; nothing was verified.';
 if(env.GITHUB_OUTPUT){
  const outputs={...result,proof_url:result.proof_url??'',badge_markdown:result.badge_markdown??''};
  appendFileSync(env.GITHUB_OUTPUT,Object.entries(outputs).map(([k,v])=>k+'='+(['proof_url','badge_markdown'].includes(k)?v:clean(v))).join('\n')+'\n');
 }
 if(env.GITHUB_STEP_SUMMARY)appendFileSync(env.GITHUB_STEP_SUMMARY,'## Verify Live State\n\n| Result | Value |\n| --- | --- |\n| Verdict | '+clean(result.verdict)+' |\n| Receipt ID | '+clean(result.receipt_id||'Unavailable')+' |\n| Details | '+message+' |\n'+(result.receipt_url?'\nPrivate receipt reference: '+result.receipt_url+'\n':''));
 if(result.verdict!=='PASS'){
  console.error('Verify Live State: '+result.verdict+' — '+message);
  if(result.verdict==='FAIL'||env.VLS_FAIL_ON_HALT!=='false')return 1;
 }
 return 0;
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)process.exitCode=await run();
