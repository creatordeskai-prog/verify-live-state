import { pathToFileURL } from 'node:url';

export const endpoint = 'https://api.creatordeskai.com/v1/extract-business-audit';

function homepage(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      url.search || url.hash || url.pathname !== '/' || url.href.length > 2048) {
    throw new Error('Supply one public HTTPS homepage origin, not a path, query or login URL.');
  }
  return url;
}

async function readJson(response) {
  if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '') || !response.body) throw new Error();
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 65536) { await reader.cancel(); throw new Error(); }
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } finally { reader.releaseLock(); }
}

const scalar = (value) => typeof value === 'string' ? (value.trim() ? 'observed' : 'not_observed') : 'unknown';
const list = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string') ? (value.some((item) => item.trim()) ? 'observed' : 'not_observed') : 'unknown';

function signals(data) {
  return {
    businessEmailSignal: list(data.publishedContact?.emails),
    businessPhoneSignal: list(data.publishedContact?.phones),
    organizationSchema: list(data.organizationSchemaTypes),
    mobileViewport: scalar(data.mobileViewport),
    llmsTxt: data.llmsTxt?.status === 'present' ? 'observed' :
      data.llmsTxt?.status === 'missing' ? 'not_observed' : 'unknown',
  };
}

export const sampleEndpoint = endpoint + '/sample';

export async function sample(fetchImpl = fetch) {
  const unavailable = (reason) => ({ verdict: 'UNOBSERVED', kind: 'STATIC_SAMPLE', reason });
  try {
    const response = await fetchImpl(sampleEndpoint, {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    if (response.status !== 200) return unavailable('SAMPLE_NOT_AVAILABLE');
    let data;
    try { data = await readJson(response); } catch { return unavailable('INVALID_SAMPLE'); }
    if (data.sample !== true || data.result?.homepage !== 'https://example.com/') return unavailable('INVALID_SAMPLE');
    return { verdict: 'SAMPLE', kind: 'STATIC_SAMPLE', source: sampleEndpoint,
      fixtureHomepage: data.result.homepage, liveTargetFetched: false, facts: signals(data.result) };
  } catch { return unavailable('SAMPLE_NOT_AVAILABLE'); }
}

export async function inspect(input, fetchImpl = fetch) {
  const url = homepage(input);
  const unavailable = (reason, httpStatus = null) => ({ verdict: 'UNOBSERVED', source: url.href, reason, httpStatus });
  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: url.href }),
    });
    if (response.status === 402) return unavailable('PAYMENT_REQUIRED', 402);
    if (response.status !== 200) return unavailable('AUDIT_NOT_AVAILABLE', response.status);
    let data;
    try { data = await readJson(response); } catch { return unavailable('INVALID_AUDIT_RESPONSE', 200); }
    try { if (homepage(data.homepage).origin !== url.origin) return unavailable('SOURCE_MISMATCH', 200); }
    catch { return unavailable('INVALID_AUDIT_RESPONSE', 200); }
    return {
      verdict: 'OBSERVED', source: url.href, checkedAt: new Date().toISOString(),
      facts: signals(data),
    };
  } catch { return unavailable('NETWORK_OR_TIMEOUT'); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: node business-website-facts.mjs --sample | https://example.com/');
    const result = await (process.argv[2] === '--sample' ? sample() : inspect(process.argv[2]));
    console.log(JSON.stringify(result, null, 2));
    if (result.verdict === 'UNOBSERVED') process.exitCode = 2;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
