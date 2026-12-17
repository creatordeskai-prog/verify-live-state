import test from "node:test";
import assert from "node:assert/strict";
import {createLedger} from "./ledger.mjs";

const fact=(over={})=>({id:"public", kind:"public_fact",description:"Fixture page has version 42",
  source:"https://example.com/release",subject:"build",expected:42,maxAgeMs:20,...over});
const result=(r,value,observedAt=100)=>({kind:"observed",source:r.source,subject:r.subject,value,observedAt});
const run=async (r, value, clock=()=>100)=>{
  const ledger=createLedger([r],{now:clock,adapters:{[r.kind]: typeof value==="function"?value:x=>result(x,value)}});
  ledger.start();await ledger.observe(r.id);return ledger.finish();
};
test("matching and mismatching factual fixture",async()=>{
  assert.equal((await run(fact(),42)).verdict,"PASS");
  assert.equal((await run(fact(),41)).verdict,"FAIL");
});
test("stale source and future-dated evidence remain unresolved",async()=>{
  for(const timestamp of [0,101]){
    assert.equal((await run(fact(),r=>result(r,42,timestamp))).verdict,"HALT_AND_RECHECK");
  }
});
test("missing source and wrong subject cannot pass",async()=>{
  for(const adapter of [()=>undefined,r=>({...result(r,42),source:"https://example.com/other"}),r=>({...result(r,42),subject:"other"})]){
    assert.equal((await run(fact(),adapter)).verdict,"HALT_AND_RECHECK");
  }
});
test("model assertion and verified flag are not source evidence",async()=>{
  const r=await run(fact(),()=>({kind:"self_report",verified:true,value:42}));
  assert.equal(r.verdict,"HALT_AND_RECHECK");
  assert.equal(r.findings[0].observations[0].kind,"self_report");
});
test("actual exact integer and decimal calculation instead of model assertion",async()=>{
  const base={id:"math",kind:"calculation",description:"Compute arithmetic",source:"host-arithmetic",subject:"sum",maxAgeMs:20};
  for(const [expression, expected, verdict] of [
    [{operator:"add",a:"0.1",b:"0.2"},"0.3","PASS"],
    [{operator:"add",a:"0.1",b:"0.2"},"0.30000000000000004","FAIL"],
    [{operator:"multiply",a:"0.125",b:"0.1"},"0.0125","PASS"],
    [{operator:"subtract",a:3,b:7},-4,"PASS"],
  ]) assert.equal((await run({...base,expected,expression},"wrong")).verdict,verdict);
});
test("exact quote must appear in selected trusted fixture excerpt",async()=>{
  const r=fact({id:"quote",kind:"quote",expected:"The release is ready.",subject:"article text"});
  assert.equal((await run(r,"The release is ready. Next steps follow.")).verdict,"PASS");
  assert.equal((await run(r,"The release may be ready.")).verdict,"FAIL");
});
test("subjective or inference-only results never certified as factual truth",()=>{
  const ledger=createLedger([{id:"taste",kind:"subjective",description:"Color preference",label:"In my view, blue is calmer"},
    {id:"guess",kind:"inference",description:"Possible reason",label:"The cause is uncertain"}],{now:()=>100});
  ledger.start();const output=ledger.finish();
  assert.equal(output.verdict,"HALT_AND_RECHECK");
  assert.deepEqual(output.findings.map(x=>x.status),["SUBJECTIVE","INFERENCE"]);
});
test("mock private state only: absent file email and calendar evidence halt",async()=>{
  for(const subject of ["file","email","calendar"]){
    const r=fact({kind:"private_state",source:"synthetic-private-connector",subject,expected:true,authorized:true});
    assert.equal((await run(r,()=>undefined)).verdict,"HALT_AND_RECHECK");
    const synthetic=await run(r,true);
    assert.equal(synthetic.verdict,"HALT_AND_RECHECK");
    assert.equal(synthetic.findings[0].observations[0].status,"PASS");
    assert.throws(()=>createLedger([{...r,authorized:false}]),/private_scope_not_authorized/);
  }
});
test("duplicate observations are not duplicate requirement proof and partial job halts",async()=>{
  const a=fact(), b=fact({id:"second"});
  const ledger=createLedger([a,b],{now:()=>100,adapters:{public_fact:r=>result(r,42)}});
  ledger.start();await ledger.observe(a.id);await ledger.observe(a.id);
  const final=ledger.finish();
  assert.equal(final.verdict,"HALT_AND_RECHECK");
  assert.equal(final.findings[0].observations.length,1);
  assert.equal(final.findings[1].status,"HALT_AND_RECHECK");
});
test("contradictory observations cannot be silently corrected",async()=>{
  let value=42;const r=fact();
  const ledger=createLedger([r],{now:()=>100,adapters:{public_fact:x=>result(x,value)}});
  ledger.start();await ledger.observe(r.id);value=41;await ledger.observe(r.id);value=42;await ledger.observe(r.id);
  const final=ledger.finish();
  assert.equal(final.verdict,"FAIL"); assert.equal(final.findings[0].contradiction,true);
});
test("expired source at final and unobserved objective both halt",async()=>{
  let now=100;const r=fact();
  const ledger=createLedger([r],{now:()=>now,adapters:{public_fact:x=>result(x,42)}});
  ledger.start();await ledger.observe(r.id);now=121;
  assert.equal(ledger.finish().verdict,"HALT_AND_RECHECK");
  const empty=createLedger([r],{now:()=>100});empty.start();assert.equal(empty.finish().verdict,"HALT_AND_RECHECK");
});
test("phase ordering, unique IDs, no after-final observation",async()=>{
  const ledger=createLedger([fact()],{now:()=>100});
  await assert.rejects(ledger.observe("public"),/invalid_phase/);
  assert.throws(ledger.finish,/invalid_phase/);
  assert.throws(()=>createLedger([fact(),fact()]),/duplicate_requirement/);
  ledger.start();assert.throws(ledger.start,/invalid_phase/);
  ledger.finish();await assert.rejects(ledger.observe("public"),/invalid_phase/);
});
test("locked source, expected result and adapter binding cannot be mutated externally",async()=>{
  const r=fact();const adapters={public_fact:x=>result(x,41)};
  const ledger=createLedger([r],{now:()=>100,adapters});
  r.expected=41;adapters.public_fact=x=>result(x,42);
  ledger.start();await ledger.observe("public");assert.equal(ledger.finish().verdict,"FAIL");
});
test("bounded observations prevent unrestricted retries",async()=>{
  const r=fact();let value=40;
  const ledger=createLedger([r],{now:()=>100,adapters:{public_fact:x=>result(x,value++)}});
  ledger.start();for(let i=0;i<3;i++)await ledger.observe("public");
  await assert.rejects(ledger.observe("public"),/observation_limit/);
  assert.equal(ledger.finish().verdict,"FAIL");
});

test("identical observations still consume all three bounded attempts",async()=>{
  const r=fact();let invocations=0;
  const ledger=createLedger([r],{now:()=>100,adapters:{public_fact:x=>{invocations++;return result(x,42)}}});
  ledger.start();
  for(let i=0;i<3;i++) await ledger.observe(r.id);
  await assert.rejects(ledger.observe(r.id),/observation_limit/);
  const final=ledger.finish();
  assert.equal(invocations,3);
  assert.equal(final.findings[0].observations.length,1);
  assert.equal(final.verdict,"PASS");
});
test("host clock regression after observation permanently blocks final PASS",async()=>{
  const r=fact();let time=100;
  const ledger=createLedger([r],{now:()=>time,adapters:{public_fact:x=>result(x,42,time)}});
  ledger.start();time=110;await ledger.observe(r.id);time=105;
  assert.throws(ledger.finish,/clock_reversal/);
  time=111;
  assert.throws(ledger.finish,/invalid_phase/);
  await assert.rejects(ledger.observe(r.id),/invalid_phase/);
});
