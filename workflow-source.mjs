// One host-installed source and two predicates. No caller-supplied URL, key,
// request body, receipt or evidence reader. Only the operator selects live mode.
export const source = 'https://creatordeskai.com/repair-loop/product.json';
export const quote = 'Do not call work done until independent evidence meets the declared checks.';
export const pointer = '/free/account_required';
const endpoint = 'https://api.creatordeskai.com/v1/verify-live-state';
const checks = [
  {type:'output_contains', expected:quote},
  {type:'json_path_equals', target:pointer, expected:false}
];
const body = JSON.stringify({target_url:source, phase:'final', checks});
const options = () => ({credentials:'omit', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(12000)});
const halt = 'HALT_AND_RECHECK';
const maxAge = 30000;

// Deliberately narrow JSON profile. Refuse lossy parsing and duplicate keys.
export function parseExact(text) {
  const parsed = JSON.parse(text);
  const compact = text.replace(/"(?:[^"\\]|\\.)*"|[ \t\r\n]+/g, token => token.startsWith('"') ? token : '');
  if (JSON.stringify(parsed) !== compact) throw Error('Ambiguous JSON');
  return parsed;
}

async function read(url, init) {
  const response = await fetch(url, init);
  if (response.status !== 200 || response.url !== url || response.redirected ||
      response.headers.has('content-range') ||
      !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(response.headers.get('content-type') ?? ''))
    throw Error('Unavailable');
  const parts = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > 65536) throw Error('Too large');
    parts.push(chunk);
  }
  return parseExact(new TextDecoder('utf8', {fatal:true}).decode(Buffer.concat(parts)));
}

const fields = 'receipt_id verdict reason phase target_url resolved_status canonical_sha256 drift_detected checked_at_utc receipt_url check_results';
function exact(o, names) {
  const keys = names.split(' ');
  return o && typeof o === 'object' && !Array.isArray(o) &&
    Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o,k));
}
const reason = s => typeof s === 'string' && s.length > 0 && s.length <= 400;

function validate(p, start, sent, end) {
  if (!exact(p, fields) || p.target_url !== source || p.phase !== 'final' ||
      p.resolved_status !== 200 || p.drift_detected !== null ||
      !reason(p.reason) || p.reason.startsWith('Historical signature verified.') ||
      typeof p.receipt_id !== 'string' || !/^vls_[0-9a-f]{32}$/.test(p.receipt_id) ||
      p.receipt_url !== 'https://creatordeskai.com/verify/' + p.receipt_id ||
      !(p.canonical_sha256 === null || (typeof p.canonical_sha256 === 'string' && /^[0-9a-f]{64}$/.test(p.canonical_sha256))))
    throw Error('Unbound receipt');
  const stamp = Date.parse(p.checked_at_utc);
  if (!Number.isSafeInteger(stamp) || new Date(stamp).toISOString() !== p.checked_at_utc ||
      !(start <= sent && sent <= stamp && stamp <= end && end - start <= maxAge))
    throw Error('Stale evidence');
  const rows = p.check_results;
  if (!Array.isArray(rows) || rows.length !== checks.length || !checks.every(({type},i) =>
    exact(rows[i],'index type status reason') && rows[i].index === i && rows[i].type === type &&
    ['PASS','FAIL','UNOBSERVED'].includes(rows[i].status) && reason(rows[i].reason)))
    throw Error('Unbound checks');
  const aggregate = rows.some(r => r.status === 'UNOBSERVED') ? halt :
    rows.some(r => r.status === 'FAIL') ? 'FAIL' : 'PASS';
  if (aggregate !== p.verdict) throw Error('Inconsistent result');
}

// v1 does not echo operands or return the source. Compare fresh public data
// separately. An opaque receipt reference is never accepted as proof.
export async function observe(mode) {
  if (mode === 'fixture') return {quote:'PASS', accountRequired:'PASS', provenance:'fixture'};
  if (mode !== 'live') throw Error('Unknown mode');
  const start = Date.now();
  const data = await read(source, options());
  const sent = Date.now();
  if (sent < start || sent-start > maxAge || data?.name !== 'Agent Repair Loop' ||
      data.provider !== 'Creator Desk AI') throw Error('Unusable source');
  const p = await read(endpoint, {...options(), method:'POST', headers:{'Content-Type':'application/json'}, body});
  const end = Date.now();
  validate(p,start,sent,end);
  function compare(value, index) {
    if (typeof value !== typeof checks[index].expected) return halt;
    const local = value === checks[index].expected ? 'PASS' : 'FAIL';
    return p.check_results[index].status === local ? local : halt;
  }
  return {quote:compare(data.rule,0), accountRequired:compare(data.free?.account_required,1),
    provenance:'public-read-and-verify', receiptId:p.receipt_id, directAt:sent, verifiedAt:p.checked_at_utc, end};
}
