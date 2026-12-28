import { pathToFileURL } from 'node:url';

const ENDPOINT = 'https://api.creatordeskai.com/mcp/verify-live-state';
const VERSION = 'accountability/1';
const LIMIT = 65536;
const PLANNED = [
  { claim_id: 'c1', claim_type: 'file_output', claim: 'A report was exported' },
  { claim_id: 'c2', claim_type: 'action_completed', claim: 'An email was sent' }
];
const scope = PLANNED.map(({claim_id,claim_type}) => ({claim_id,claim_type}));
const digest = 'b'.repeat(64); // illustrative, not a real file or proof of an operation
const finishClaims = [
  {...PLANNED[0], evidence_type:'artifact_hash', evidence:{sha256:digest}},
  {...PLANNED[1], evidence_type:'none'}
];
const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const check = x => { if (!x) throw Error('Untrusted or incomplete result'); };
const keys = (x, names) => obj(x) && Object.keys(x).length === names.length && names.every(k=>Object.hasOwn(x,k));
async function boundedJSON(response) {
  check(response && response.status === 200 && response.url === ENDPOINT && response.redirected === false);
  check(/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || ''));
  check(!response.headers.get('content-range') && response.body?.getReader);
  const size = response.headers.get('content-length');
  check(size==null || /^\d+$/.test(size) && Number(size)<=LIMIT);
  let count=0;const chunks=[],reader=response.body.getReader();
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if(done)break;
      count+=value.byteLength;check(count<=LIMIT);chunks.push(value);
    }
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,count));
    const out=JSON.parse(raw);
    // Reject duplicate keys (including escaped JSON names) before using fields.
    const stack=[];
    for (const m of raw.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
      const value=m[0];
      if(value==='{'||value==='['){check(stack.length<64);stack.push(value==='{'?new Set():null)}
      else if(value==='}'||value===']')stack.pop();
      else if(/^\s*:/.test(raw.slice(m.index+value.length))){
        const frame=stack.at(-1),name=JSON.parse(value);check(frame instanceof Set&&!frame.has(name));frame.add(name);
      }
    }
    return out;
  } finally {await reader.cancel().catch(()=>{});}
}
async function call(request, id, name, args) {
  const response=await request(ENDPOINT,{
    method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
    body:JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}}),
    redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(12000)
  });
  const envelope=await boundedJSON(response);
  check(obj(envelope)&&envelope.jsonrpc==='2.0'&&envelope.id===id&&!Object.hasOwn(envelope,'error'));
  check(obj(envelope.result)&&envelope.result.isError!==true&&obj(envelope.result.structuredContent));
  return envelope.result.structuredContent;
}
function checkStart(result,now) {
  check(result.version===VERSION&&result.done===false&&typeof result.task_token==='string'&&result.task_token.length>=16&&result.task_token.length<=5000&&/^[A-Za-z0-9_-]+\.[a-f0-9]{64}$/.test(result.task_token)&&!/[\r\n]/.test(result.task_token));
  const expires=Date.parse(result.expires_at_utc);
  check(typeof result.expires_at_utc==='string'&&Number.isFinite(expires)&&expires>now&&expires<=now+31*60000);
  const planned=result.contract?.planned_claims;
  check(Array.isArray(planned)&&planned.length===scope.length&&scope.every((claim,i)=>keys(planned[i],['claim_id','claim_type'])&&planned[i].claim_id===claim.claim_id&&planned[i].claim_type===claim.claim_type));
}
function checkFinish(result,started,ended) {
  check(result.share_status==='not_public_scope'&&!['proof_url','badge_svg_url','badge_markdown'].some(k=>Object.hasOwn(result,k)));
  const r=result.receipt;
  check(obj(r)&&r.schema==='verify-accountability/1'&&typeof r.receipt_id==='string'&&r.receipt_id.length===36&&/^vpa_[a-f0-9]{32}$/.test(r.receipt_id)&&typeof r.receipt_sha256==='string'&&r.receipt_sha256.length===64&&/^[a-f0-9]{64}$/.test(r.receipt_sha256));
  check(keys(r.signature,['algorithm','value'])&&r.signature.algorithm==='Ed25519'&&typeof r.signature.value==='string'&&r.signature.value.length===86&&/^[A-Za-z0-9_-]{86}$/.test(r.signature.value)&&Buffer.from(r.signature.value,'base64url').toString('base64url')===r.signature.value);
  const checked=Date.parse(r.checked_at_utc);
  check(typeof r.checked_at_utc==='string'&&Number.isFinite(checked)&&new Date(checked).toISOString()===r.checked_at_utc&&Number.isFinite(started)&&Number.isFinite(ended)&&ended>=started&&ended-started<=30000&&checked>=started-2000&&checked<=ended+2000);
  check(Array.isArray(r.truth_summary)&&r.truth_summary.length===3&&r.truth_summary.every(line=>typeof line==='string'&&line.trim().length>0&&line.length<=512&&!/[\r\n]/.test(line)));
  check(obj(r)&&r.verdict==='PASS_WITH_UNVERIFIED'&&r.done===false&&r.planned_count===2&&Array.isArray(r.rows)&&r.rows.length===2);
  const counts=r.counts;
  check(keys(counts,['verified','self_reported_evidence','unverified','contradicted'])&&counts.verified===0&&counts.self_reported_evidence===1&&counts.unverified===1&&counts.contradicted===0);
  const expected=['SELF_REPORTED_EVIDENCE','UNVERIFIED'];
  check(r.rows.every((row,i)=>obj(row)&&row.claim_id===scope[i].claim_id&&row.claim_type===scope[i].claim_type&&row.evidence_type===finishClaims[i].evidence_type&&row.status===expected[i]));
}
const fixtureReceipt=now=>({receipt:{schema:'verify-accountability/1',receipt_id:'vpa_'+'a'.repeat(32),receipt_sha256:'b'.repeat(64),signature:{algorithm:'Ed25519',value:Buffer.alloc(64).toString('base64url')},checked_at_utc:new Date(now).toISOString(),truth_summary:['Synthetic fixture: zero independently verified.','Synthetic fixture: one self-reported and one unverified.','Synthetic fixture: not done.'],verdict:'PASS_WITH_UNVERIFIED',done:false,planned_count:2,counts:{verified:0,self_reported_evidence:1,unverified:1,contradicted:0},rows:scope.map((row,i)=>({...row,evidence_type:finishClaims[i].evidence_type,status:['SELF_REPORTED_EVIDENCE','UNVERIFIED'][i]}))},share_status:'not_public_scope'});
export function mockRequest(now=Date.now()) {
  const token='synthetic_fixture_token.'.concat('a'.repeat(64));
  return async (url,options)=>{
    check(url===ENDPOINT&&options.method==='POST');
    const req=JSON.parse(options.body);
    let structuredContent;
    if(req.params.name==='verify_start_task'){
      check(req.params.arguments.version===VERSION&&JSON.stringify(req.params.arguments.planned_claims)===JSON.stringify(PLANNED));
      structuredContent={version:VERSION,done:false,task_token:token,expires_at_utc:new Date(now+30*60000).toISOString(),contract:{planned_claims:scope}};
    }else{
      check(req.params.name==='verify_finish_task'&&req.params.arguments.task_token===token&&JSON.stringify(req.params.arguments.claims)===JSON.stringify(finishClaims));
      structuredContent=fixtureReceipt(now);
    }
    const response=new Response(JSON.stringify({jsonrpc:'2.0',id:req.id,result:{structuredContent}}),{headers:{'Content-Type':'application/json'}});
    Object.defineProperty(response,'url',{value:ENDPOINT});
    return response;
  };
}
export async function run(args=[],{request,write=console.log,clock=Date.now}={}) {
  if(args.length>1||args.length===1&&args[0]!=='--run'){
    write('Usage: node demo.mjs [--run]');return 2;
  }
  const live=args[0]==='--run';
  // The default does not even reference the provided network request function.
  const transport=live?(request??fetch):mockRequest(clock());
  try {
    const start=await call(transport,1,'verify_start_task',{version:VERSION,goal:'Account for my report and email',planned_claims:PLANNED});
    checkStart(start,clock());
    const started=clock();
    const finished=await call(transport,2,'verify_finish_task',{version:VERSION,task_token:start.task_token,claims:finishClaims});
    checkFinish(finished,started,clock());
    write((live?'Live public response':'Offline fixture')+': PASS_WITH_UNVERIFIED; done=false. c1 SELF_REPORTED_EVIDENCE; c2 UNVERIFIED. Neither action independently confirmed. Signed receipt fields present; signature not independently checked.');
    return 0; // diagnostic succeeded, NOT task completion authorization
  } catch {
    write('Could not check; no task completion confirmed. No payment or retry.');
    return 1;
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.exitCode=await run(process.argv.slice(2));
