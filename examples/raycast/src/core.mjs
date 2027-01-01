const endpoint='https://api.creatordeskai.com/v1/verify-live-state';
export function makeRequest(values){
  const {url,mode,expected,pointer}=values;
  if(typeof url!=='string'||url.length>2048||!/^https:\/\/[A-Za-z0-9.-]+(?:\/[^?#\s]*)?$/.test(url))throw Error('Enter a public HTTPS DNS address without credentials, port, query or fragment.');
  const u=new URL(url);
  if(!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(u.hostname)||/^[0-9.]+$/.test(u.hostname)||/\.(?:local|internal|localhost|test|invalid|onion)$/.test(u.hostname))throw Error('Use a public DNS name only.');
  if(typeof expected!=='string'||!expected.trim()||expected.length>200||/[\x00-\x1f\x7f]/.test(expected))throw Error('Expected text must be 1–200 characters, public and non-sensitive.');
  const checks=[{type:'url_status',expected:200}];
  if(mode==='text') checks.push({type:'output_contains',expected});
  else if(mode==='json'){
    if(typeof pointer!=='string'||pointer.length>200||!/^\/(?:[^~/]|~[01]|\/)*$/.test(pointer)||/[\x00-\x1f\x7f]/.test(pointer))throw Error('Enter a valid JSON Pointer, such as /info/version.');
    checks.push({type:'json_path_equals',target:pointer,expected});
  }else throw Error('Choose a supported check.');
  return {target_url:u.href,phase:'final',checks};
}
export async function execute(values,{fetchImpl=fetch,timeoutMs=10000}={}){
  const request=makeRequest(values);
  try {
    const r=await fetchImpl(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
    if(r.status===402||r.status===429)return {verdict:'QUOTA',message:'Free check unavailable. Stop without payment or retry.'};
    if(r.status!==200)return {verdict:'HOLD',message:'Could not verify; request failed.'};
    const d=await r.json();
    if(!d||d.target_url!==request.target_url||d.phase!=='final'||!['PASS','FAIL','HALT_AND_RECHECK'].includes(d.verdict)||!/^vls_[a-f0-9]{32}$/.test(d.receipt_id||'')||typeof d.checked_at_utc!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(d.checked_at_utc)||!Array.isArray(d.check_results)||d.check_results.length!==2||!d.check_results.every((c,i)=>c.index===i&&c.type===request.checks[i].type&&['PASS','FAIL','UNOBSERVED'].includes(c.status))||(d.verdict==='PASS'&&(d.resolved_status!==200||!d.check_results.every(c=>c.status==='PASS')))||(d.verdict==='FAIL'&&!d.check_results.some(c=>c.status==='FAIL')))return {verdict:'HOLD',message:'Could not verify; incomplete or mismatched response.'};
    return {verdict:d.verdict,message:'Scoped public evidence check only. Not proof of the entire task or independent signature validation.',receipt:d.receipt_id,time:d.checked_at_utc,checks:d.check_results.map(c=>({type:c.type,status:c.status}))};
  }catch{return {verdict:'HOLD',message:'Could not verify; network or response error.'};}
}