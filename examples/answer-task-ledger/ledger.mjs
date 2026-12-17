// Dependency-free, host-side SYNTHETIC pilot. No fetch, credentials, actions or payment.
const KINDS = new Set(["public_fact","calculation","quote","private_state","subjective","inference"]);
const OBJECTIVE = new Set(["public_fact","calculation","quote","private_state"]);
const SOURCES = {
  public_fact: "observed", quote: "observed", private_state:"observed", calculation:"derived"
};
const scalar = x => typeof x === "string" && x.length <= 1024 || typeof x === "boolean" || Number.isSafeInteger(x);
const same = Object.is;
const validTime = n => Number.isSafeInteger(n) && n >= 0;
const bounded = (s,max=256) => typeof s === "string" && s.length > 0 && s.length <= max;
function calc(spec) {
  if (!spec || !["add","subtract","multiply"].includes(spec.operator)) return undefined;
  const integerMode=Number.isSafeInteger(spec.a)&&Number.isSafeInteger(spec.b);
  const parse = v => {
    const s=Number.isSafeInteger(v)?String(v):v;
    if(typeof s!=="string"||! /^-?\d{1,16}(?:\.\d{1,6})?$/.test(s)) return;
    const [whole,fraction=""]=s.split(".");
    const negative=whole.startsWith("-");
    const n=BigInt(whole.replace("-","")+fraction.padEnd(6,"0"));
    return negative?-n:n;
  };
  const a=parse(spec.a), b=parse(spec.b);
  if(a===undefined||b===undefined) return undefined;
  const u=1000000n;
  let result=spec.operator==="add"?a+b:spec.operator==="subtract"?a-b:a*b;
  let scale=spec.operator==="multiply"?12:6;
  if(integerMode){
    const n=Number(result/(scale===12?u*u:u));
    return Number.isSafeInteger(n)?n:undefined;
  }
  const sign=result<0n?"-":"";
  const digits=(result<0n?-result:result).toString().padStart(scale+1,"0");
  const whole=digits.slice(0,-scale), fraction=digits.slice(-scale).replace(/0+$/,"");
  return sign+whole+(fraction?"."+fraction:"");
}
function normalize(r) {
  if (!r || !bounded(r.id,64) || !KINDS.has(r.kind) || !bounded(r.description,512))
    throw Error("invalid_requirement");
  const common = {id:r.id,kind:r.kind,description:r.description};
  if (!OBJECTIVE.has(r.kind)) {
    if (!bounded(r.label,512)) throw Error("label_required");
    return Object.freeze({...common,label:r.label});
  }
  if (!scalar(r.expected) || !bounded(r.source) || !bounded(r.subject) || !Number.isSafeInteger(r.maxAgeMs) || r.maxAgeMs < 0)
    throw Error("invalid_contract");
  if (r.kind === "private_state" && r.authorized !== true) throw Error("private_scope_not_authorized");
  if (["public_fact","quote"].includes(r.kind)) {
    const url = new URL(r.source);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) throw Error("invalid_public_source");
  }
  if (r.kind === "calculation" && calc(r.expression) === undefined) throw Error("invalid_calculation");
  if (r.kind === "quote" && (typeof r.expected !== "string" || !r.expected.length)) throw Error("invalid_quote");
  return Object.freeze({...common,expected:r.expected,source:r.source,subject:r.subject,
    maxAgeMs:r.maxAgeMs, ...(r.kind==="private_state" ? {authorized:true}:{}),
    ...(r.kind==="calculation" ? {expression:Object.freeze({...r.expression})}:{})});
}

/**
 * Trust boundary: create and operate exclusively in trusted host code.
 * Do NOT expose the returned methods/adapters to the model as a generic tool.
 * A model may suggest draft criteria, but the host approves exact criteria,
 * source, observable subject, freshness and private authorization before start.
 * Only fixture adapters are included. A string "observed" from an agent is not proof.
 */
export function createLedger(requirements, { adapters = {}, now = Date.now } = {}) {
  if (!Array.isArray(requirements) || !requirements.length || requirements.length > 20) throw Error("invalid_requirements");
  const contracts = Object.freeze(requirements.map(normalize));
  if (new Set(contracts.map(r=>r.id)).size !== contracts.length) throw Error("duplicate_requirement");
  // Capture host-owned functions, not caller-provided payloads.
  const trusted = Object.freeze({public_fact:adapters.public_fact,quote:adapters.quote,private_state:adapters.private_state});
  let phase = "before", lastHostTime;
  let busy = false;
  const records = new Map(contracts.map(r=>[r.id,[]]));
  const attempts = new Map(contracts.map(r=>[r.id,0]));
  const clock = () => {const t=now(); if (!validTime(t)) throw Error("invalid_clock"); return t;};
  const current = () => {
    try {
      const t=clock();
      if (t<lastHostTime) throw Error("clock_reversal");
      lastHostTime=t;
      return t;
    } catch (error) {
      // A corrupted time sequence invalidates this run permanently.
      phase="invalid";
      throw error;
    }
  };
  function start() {
    if (phase!=="before") throw Error("invalid_phase");
    lastHostTime=clock();
    phase="during";
  }
  async function observe(id) {
    if (phase!=="during" || busy) throw Error("invalid_phase_or_busy");
    const r=contracts.find(c=>c.id===id);
    if (!r || !OBJECTIVE.has(r.kind)) throw Error("unknown_objective_requirement");
    const entries=records.get(id);
    if (attempts.get(id)>=3) throw Error("observation_limit");
    attempts.set(id,attempts.get(id)+1);
    busy=true;
    try {
      const checkedAt=current();
      let v;
      if(r.kind==="calculation") v={kind:"derived",source:r.source,subject:r.subject,observedAt:checkedAt,value:calc(r.expression)};
      else if(typeof trusted[r.kind]==="function") {
        try {v=await trusted[r.kind](r);} catch {}
      }
      if (phase!=="during") throw Error("invalid_phase");
      const at=current();
      const originOK=v?.kind===SOURCES[r.kind] && v.source===r.source && v.subject===r.subject &&
        validTime(v.observedAt) && v.observedAt<=at && scalar(v.value);
      const freshnessOK=originOK && at-v.observedAt<=r.maxAgeMs;
      const record = Object.freeze({
        kind:originOK?v.kind: v?.kind==="self_report"?"self_report":"unavailable",
        source:r.source,subject:r.subject,checkedAt:at,
        observedAt:originOK?v.observedAt:null,
        value:originOK?v.value:null,
        status:!originOK||!freshnessOK?"HALT_AND_RECHECK":r.kind==="quote"?
          (typeof v.value==="string" && v.value.includes(r.expected)?"PASS":"FAIL"):
          (same(v.value,r.expected)?"PASS":"FAIL"),
      });
      // Exact repeated evidence is not independent support. It cannot add a
      // second requirement's credit or extend source freshness.
      if(entries.some(e=>e.kind===record.kind && e.observedAt===record.observedAt &&
        same(e.value,record.value) && e.status===record.status)) return record;
      entries.push(record);
      return record;
    } finally {busy=false;}
  }
  function finish() {
    if (phase!=="during" || busy) throw Error("invalid_phase_or_busy");
    const at=current();
    const findings=contracts.map(r=>{
      if(!OBJECTIVE.has(r.kind)) return Object.freeze({id:r.id,kind:r.kind,status:r.kind==="subjective"?"SUBJECTIVE":"INFERENCE",label:r.label});
      const entries=records.get(r.id);
      const fresh=entries.filter(e=>e.status!=="HALT_AND_RECHECK" && e.observedAt<=at && at-e.observedAt<=r.maxAgeMs);
      // A prior independently observed mismatch cannot silently vanish after
      // a resample. Close this run and start another after host-approved correction.
      const contradiction=entries.some(e=>e.status==="FAIL") && entries.some(e=>e.status==="PASS");
      const latest=entries.at(-1);
      const status=r.kind==="private_state"?"HALT_AND_RECHECK":contradiction||fresh.some(e=>e.status==="FAIL")?"FAIL":
        latest?.status==="PASS"&&fresh.includes(latest)?"PASS":"HALT_AND_RECHECK";
      return Object.freeze({id:r.id,kind:r.kind,status,contradiction,observations:Object.freeze([...entries])});
    });
    const factual=findings.filter(f=>OBJECTIVE.has(f.kind));
    const verdict=factual.some(f=>f.status==="FAIL")?"FAIL":
      factual.length>0&&factual.every(f=>f.status==="PASS")?"PASS":"HALT_AND_RECHECK";
    phase="final";
    return Object.freeze({verdict,scope:"Locked objective criteria only; labels are not factual certification.",synthetic:true,
      checkedAt:at,findings:Object.freeze(findings)});
  }
  return Object.freeze({start,observe,finish});
}
