export const allowedHeaders=Object.freeze(["cache-control","content-language","content-type","etag","last-modified","x-robots-tag","x-release-id"]);
const UTC=s=>typeof s==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString()===s?Date.parse(s):NaN;
const keys=(v,exact)=>!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===exact.length&&exact.every(k=>Object.hasOwn(v,k));
export function approvedPlan(p){
 try{
 if(!keys(p,["target_url","phase","checks"])||p.phase!=="final"||typeof p.target_url!=="string"||/[?#\\]/.test(p.target_url)||!Array.isArray(p.checks)||p.checks.length!==2)return false;
 const u=new URL(p.target_url);if(u.protocol!=="https:"||u.href!==p.target_url||u.username||u.password||u.port||!u.hostname.includes(".")||/^[0-9.]+$/.test(u.hostname)||/\.(localhost|local|internal|test|invalid)$/.test(u.hostname)||u.hostname.endsWith("."))return false;
 const [a,b]=p.checks;
 return keys(a,["type","expected"])&&a.type==="url_status"&&a.expected===200&&keys(b,["type","target","expected"])&&b.type==="header_contains"&&allowedHeaders.includes(b.target)&&typeof b.expected==="string"&&b.expected.length>0&&b.expected.length<=512&&!/[\p{Cc}\p{Cs}]/u.test(b.expected);
 }catch{return false;}
}
// Independent synthetic model of the inspected v1 predicates; not the server code.
export function fixtureStatuses(p,r){
 if(!approvedPlan(p))throw Error("Invalid example plan");
 const complete=!!r&&!r.truncated&&r.finalUrl===p.target_url&&Array.isArray(r.redirects)&&r.redirects.length===0&&r.status!==206&&r.bodyBytes<=2097152&&!r.unsupportedEncoding;
 const known=complete&&r.headers?.["cf-mitigated"]?.toLowerCase?.()!=="challenge";
 if(!known)return ["UNOBSERVED","UNOBSERVED"];
 const status=r.status===200?"PASS":"FAIL",v=r.headers?.[p.checks[1].target];
 return [status,r.status>=200&&r.status<300&&typeof v==="string"&&v.length<=2000?(v.includes(p.checks[1].expected)?"PASS":"FAIL"):"UNOBSERVED"];
}
const unknown=()=>({verdict:"HALT_AND_RECHECK",allowHumanReview:false,reason:"No matching scoped evidence."});
export function reviewSummary(p,r,start,end){
 try{
 if(!approvedPlan(p)||!r||["headers","raw_headers","rawHeaders","response_headers","authorization","set-cookie"].some(k=>Object.hasOwn(r,k))||r.target_url!==p.target_url||r.phase!=="final"||r.drift_detected!==null||!/^vls_[a-f0-9]{32}$/.test(r.receipt_id)||r.receipt_url!=="https://creatordeskai.com/verify/"+r.receipt_id||!Number.isFinite(start)||!Number.isFinite(end)||end<start||end-start>12000)return unknown();
 const t=UTC(r.checked_at_utc);if(!Number.isFinite(t)||t<start-1000||t>end+1000)return unknown();
 if(!Array.isArray(r.check_results)||r.check_results.length!==2||r.check_results.some((x,i)=>!keys(x,["index","type","status","reason"])||x.index!==i||x.type!==p.checks[i].type||!["PASS","FAIL","UNOBSERVED"].includes(x.status)||typeof x.reason!=="string"))return unknown();
 // This narrow example requires a fully successful HTTP 200 observation; even a known other status blocks.
 const [a,b]=r.check_results.map(x=>x.status);
 if(r.resolved_status!==200||a!=="PASS"||b==="UNOBSERVED")return unknown();
 const v=b==="PASS"?"PASS":"FAIL";if(r.verdict!==v)return unknown();
 return {verdict:v,allowHumanReview:v==="PASS",reason:v==="PASS"?"Approved public response header matched.":"Approved public response header did not match."};
 }catch{return unknown();}
}
