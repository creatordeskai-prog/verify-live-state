import {createInterface} from 'node:readline';
import {source, quote, pointer, observe, parseExact} from './workflow-source.mjs';

const halt = 'HALT_AND_RECHECK';
const catalog = [
  {id:'quote', text:'Quote the published repair rule.', field:'/rule', expected:quote},
  {id:'accountRequired', text:'State whether the free demo requires an account.', field:pointer, expected:false},
  {id:'email', text:'Send the release note.', unsupported:true}
];
const freeze = x => {
  if (x && typeof x === 'object') {
    for (const v of Object.values(x)) freeze(v);
    Object.freeze(x);
  }
  return x;
};
const hold = reason => freeze({status:halt, reason, done:false});

// The host owns the original text and mapping, separate from the worker.
// A bounded vocabulary avoids guessing the meaning of an unknown obligation.
export function prepareWorkflow(original, ids, mode='fixture') {
  if (typeof original !== 'string' || !['fixture','live'].includes(mode) || !Array.isArray(ids) ||
      ![2,3].includes(ids.length) || original !== catalog.slice(0,ids.length)
        .map((item,i) => (i+1)+'. '+item.text).join('\n') ||
      !Array.from(ids).every((id,i) => id === catalog[i].id))
    throw Error('Incomplete or unsupported plan');
  const items = catalog.slice(0,ids.length).map((item,i) => ({line:i+1,...item}));
  const preview = freeze({stage:'before', original, mode, source, items,
    scope:'Draft only. No publication or email. Each live review reads the manifest and requests one free Verify check.'});
  const history = [], seen = new Set();
  let state = 'review', lastEnd = 0;

  function start(reviewed) {
    if (state !== 'review' || reviewed !== preview) return hold('EXACT_APPROVAL_REQUIRED');
    state = 'working';
    return freeze({status:'READY_FOR_CHECKPOINT', done:false, mode});
  }

  async function review(stage, answer) {
    // Snapshot only data fields before awaiting evidence. Unreviewed output
    // fields cannot be released or alter the plan.
    const values = {};
    let invalid = false;
    try {
      invalid = !answer || Object.getPrototypeOf(answer) !== Object.prototype ||
        Reflect.ownKeys(answer).some(k => !items.some(item => item.id === k));
      for (const {id} of items) {
        const d = Object.getOwnPropertyDescriptor(answer,id);
        if (d && !Object.hasOwn(d,'value')) invalid = true;
        if (d) values[id] = d.value;
      }
    } catch { invalid = true; }
    if (invalid) {
      state = 'stopped';
      return hold('UNREVIEWED_ANSWER_SHAPE');
    }

    let observation;
    try {
      observation = await observe(mode);
      if (mode === 'live') {
        if (seen.has(observation.receiptId) || observation.directAt < lastEnd ||
            Date.parse(observation.verifiedAt) <= lastEnd) throw Error('Reused observation');
        seen.add(observation.receiptId);
        lastEnd = observation.end;
      }
    } catch {
      observation = {provenance:'unavailable'};
    }
    const rows = items.map(({id,line,expected,unsupported}) => {
      const evidence = unsupported ? halt : observation[id] ?? halt;
      const delivery = unsupported ? 'unsupported' : !Object.hasOwn(values,id) ? 'missing' :
        values[id] === expected ? 'matches' : 'mismatch';
      const verdict = delivery === 'mismatch' || evidence === 'FAIL' ? 'FAIL' :
        delivery === 'matches' && evidence === 'PASS' ? 'PASS' : halt;
      return {line,id,evidence,delivery,verdict};
    });
    const complete = rows.every(r => r.verdict === 'PASS');
    const publicReady = rows.slice(0,2).every(r => r.verdict === 'PASS');
    const final = stage === 'after';
    const done = final && complete && mode === 'live';
    const result = freeze({stage,mode,rows,observation,done,
      status:!final && publicReady && !complete ? 'REVIEW_ONLY_UNSUPPORTED' :
        complete ? (final ? (done ? 'DONE' : 'FIXTURE_MATCH') : 'READY_FOR_FINAL_REVIEW') :
        rows.some(r => r.verdict === 'FAIL') ? 'FAIL' : halt,
      ...(final ? {during:history.slice(), ...(done ? {draft:values} : {})} : {})});
    if (!final) {
      history.push(result);
      // Only a candidate correction may request another checkpoint.
      state = publicReady ? 'ready' : rows.slice(0,2).every(r => r.evidence === 'PASS') && history.length < 3
        ? 'working' : 'stopped';
    }
    return result;
  }

  function checkpoint(answer) {
    if (state !== 'working') return hold('CHECKPOINT_UNAVAILABLE');
    state = 'checking';
    return review('during',answer);
  }
  function finish(answer) {
    if (state !== 'ready') return hold('CHECKPOINT_NOT_CLEARED');
    state = 'sealed';
    return review('after',answer);
  }
  return Object.freeze({preview,start,checkpoint,finish});
}

export async function runWorkflow(args) {
  const [original,flag] = args;
  const mode = flag === '--live-free' ? 'live' : 'fixture';
  const cli = createInterface({input:process.stdin, crlfDelay:Infinity});
  try {
    if (args.length !== (mode === 'live' ? 2 : 1)) throw Error();
    const job = prepareWorkflow(original,catalog.map(x => x.id).slice(0,original.split('\n').length),mode);
    const approval = mode === 'live' ? 'APPROVE FREE' : 'APPROVE';
    console.log(JSON.stringify(job.preview));
    console.log('Type '+approval+', then during and after with a JSON draft on each line.');
    const lines = cli[Symbol.asyncIterator]();
    if ((await lines.next()).value !== approval || job.start(job.preview).status !== 'READY_FOR_CHECKPOINT') return 2;
    for (;;) {
      const {value} = await lines.next();
      if (!value || value.length > 2048) return 2;
      const [,stage,json] = /^(during|after) (.+)$/.exec(value) ?? [];
      if (stage !== 'during' && stage !== 'after') return 2;
      const answer = parseExact(json);
      const r = await (stage === 'during' ? job.checkpoint(answer) : job.finish(answer));
      console.log(JSON.stringify(r));
      if (stage === 'after' || !r.rows || r.rows.slice(0,2).some(x => x.evidence !== 'PASS'))
        return r.done ? 0 : 1;
    }
  } catch {
    console.error('Stopped. Use the exact numbered request and supported draft format in the README.');
    return 2;
  } finally { cli.close(); }
}
