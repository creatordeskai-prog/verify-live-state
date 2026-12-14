import { appendFileSync } from 'node:fs';
const clean = value => String(value ?? '').replace(/[\r\n|]/g, ' ').slice(0, 500);
export async function run(env = process.env, request = fetch) {
  let verdict = 'HALT_AND_RECHECK', receipt_id = '', receipt_url = '', canonical_sha256 = '';
  let message = 'No complete observation.';
  try {
    const url = new URL(env.VLS_TARGET_URL);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
      throw Error('target_url must be HTTPS without credentials, query, or fragment');
    const phase = env.VLS_PHASE || 'final';
    if (!['baseline', 'pre_action', 'final'].includes(phase)) throw Error('Invalid phase');
    const input = { target_url: env.VLS_TARGET_URL, phase };
    if (env.VLS_CHECKS_JSON?.trim()) {
      const checks = JSON.parse(env.VLS_CHECKS_JSON);
      if (!Array.isArray(checks) || checks.length < 1 || checks.length > 19)
        throw Error('checks_json must contain 1–19 checks');
      input.checks = checks;
    } else {
      const preset = env.VLS_PRESET || 'http_healthy';
      if (!['http_healthy', 'html_content_present', 'json_valid'].includes(preset)) throw Error('Invalid preset');
      input.preset = preset;
    }
    const key = env.VLS_API_KEY?.trim();
    if (key && !/^vls_[A-Za-z0-9_-]{43}$/.test(key)) throw Error('Invalid api_key format');
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = 'Bearer ' + key;
    const response = await request('https://api.creatordeskai.com/v1/verify-live-state', {
      method: 'POST', headers, body: JSON.stringify(input), signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw Error(response.status === 402 ? 'Free quota exhausted' : 'HTTP ' + response.status);
    const proof = await response.json();
    if (!['PASS', 'FAIL', 'HALT_AND_RECHECK'].includes(proof?.verdict) || proof.target_url !== url.href ||
        !/^vls_[a-f0-9]{32}$/.test(proof.receipt_id) ||
        proof.receipt_url !== 'https://creatordeskai.com/verify/' + proof.receipt_id)
      throw Error('Invalid verification response');
    ({ verdict, receipt_id, receipt_url } = proof);
    canonical_sha256 = /^[a-f0-9]{64}$/.test(proof.canonical_sha256 ?? '') ? proof.canonical_sha256 : '';
    message = clean(proof.reason || 'Check completed.');
  } catch (error) { message = clean(error instanceof Error ? error.message : 'Verification unavailable'); }
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT,
    ['verdict', 'receipt_id', 'receipt_url', 'canonical_sha256']
      .map(name => name + '=' + clean({ verdict, receipt_id, receipt_url, canonical_sha256 }[name])).join('\n') + '\n');
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY,
    '## Verify Live State\n\n| Result | Value |\n| --- | --- |\n' +
    '| Verdict | ' + clean(verdict) + ' |\n| Target | ' + clean(env.VLS_TARGET_URL) +
    ' |\n| Receipt ID | ' + clean(receipt_id || 'Unavailable') + ' |\n| Details | ' + message + ' |\n' +
    (receipt_url ? '\nPrivate receipt: ' + receipt_url + '\n' : ''));
  if (verdict !== 'PASS') {
    console.error('Verify Live State: ' + verdict + ' — ' + message);
    if (verdict === 'FAIL' || env.VLS_FAIL_ON_HALT !== 'false') return 1;
  }
  return 0;
}
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href)
  process.exitCode = await run();
