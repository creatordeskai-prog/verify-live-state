// No network, filesystem, environment access or credentials in contract helpers.
export class ContractError extends Error {
}
export const endpoint = 'https://api.creatordeskai.com/v1/verify-live-state';
export function plan(url, mode, expected, pointer) {
    if (typeof url !== 'string' || url.length > 2048 || !/^https:\/\//i.test(url) || /[?#\\\s]/u.test(url))
        return new ContractError('Enter a public HTTPS URL without query or fragment.');
    let target;
    try {
        target = new URL(url);
    }
    catch {
        return new ContractError('Enter a valid public HTTPS URL.');
    }
    if (target.username || target.password || target.port || !target.hostname.includes('.') || target.hostname.endsWith('.') || /^\d+\.\d+\.\d+\.\d+$/.test(target.hostname) || /(?:^|\.)(?:localhost|local|internal|lan|test|invalid|example|home|onion)$/.test(target.hostname))
        return new ContractError('Use a public hostname on the default HTTPS port, without credentials.');
    if (typeof expected !== 'string' || expected.length < 1 || expected.length > 1024)
        return new ContractError('Expected value must contain 1–1024 characters.');
    let check;
    if (mode === 'text')
        check = { type: 'output_contains', expected };
    else if (mode === 'json') {
        if (typeof pointer !== 'string' || pointer.length > 512 || !/^(?:\/(?:[^~/]|~[01])*)*$/.test(pointer))
            return new ContractError('Use an RFC 6901 JSON Pointer, such as /release.');
        let value;
        try {
            value = JSON.parse(expected);
        }
        catch {
            return new ContractError('Expected JSON must be a quoted string, safe integer or boolean.');
        }
        if (!(['string', 'number', 'boolean'].includes(typeof value)) || (typeof value === 'number' && (!Number.isSafeInteger(value) || !/^-?(?:0|[1-9]\d*)$/.test(expected.trim()))) || (typeof value === 'string' && value.length > 1024))
            return new ContractError('Expected JSON must be a string, safe integer or boolean.');
        check = { type: 'json_path_equals', target: pointer, expected: value };
    }
    else
        return new ContractError('Choose a supported check type.');
    return { target_url: target.href, phase: 'final', checks: [check] };
}
export function responseError(status) { return new ContractError(status === 402 ? 'Verify payment required or quota exhausted. No payment attempted.' : status === 429 ? 'Verify rate limited. No automatic retry.' : `Verify request did not complete (HTTP ${status}). No automatic retry.`); }
export function validate(result, request) {
    if (!result || typeof result !== 'object' || Array.isArray(result))
        return new ContractError('Invalid Verify response; no confirmation.');
    const r = result;
    const verdict = r.verdict;
    if (r.target_url !== request.target_url || r.phase !== request.phase || !['PASS', 'FAIL', 'HALT_AND_RECHECK'].includes(String(verdict)) || typeof r.receipt_id !== 'string' || !/^vls_[0-9a-f]{32}$/.test(r.receipt_id) || r.receipt_url !== `https://creatordeskai.com/verify/${r.receipt_id}` || typeof r.checked_at_utc !== 'string' || !r.checked_at_utc.endsWith('Z') || !Number.isFinite(Date.parse(r.checked_at_utc)) || typeof r.reason !== 'string' || !r.reason || r.reason.length > 400 || !Array.isArray(r.check_results) || r.check_results.length !== 1)
        return new ContractError('Invalid or mismatched Verify response; no confirmation.');
    const row = r.check_results[0];
    if (!row || row.index !== 0 || row.type !== request.checks[0].type || !['PASS', 'FAIL', 'UNOBSERVED'].includes(row.status) || typeof row.reason !== 'string' || !row.reason || (verdict === 'PASS' && row.status !== 'PASS') || (verdict === 'FAIL' && row.status !== 'FAIL'))
        return new ContractError('Inconsistent Verify check result; no confirmation.');
    return { verdict, receipt_id: r.receipt_id, receipt_url: r.receipt_url, checked_at_utc: r.checked_at_utc, target_url: r.target_url, phase: r.phase, reason: r.reason, check_results: [{ index: 0, type: row.type, status: row.status, reason: row.reason }] };
}
export default {
  key: 'verify_live_state-check-public-evidence',
  name: 'Check Public Evidence',
  description: 'Check one explicit text or JSON expectation against public HTTPS evidence. [API documentation](https://verifylivestate.com/verify-live-state/developers/).',
  version: '0.0.1',
  type: 'action',
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  props: {
    url: { type: 'string', label: 'Public HTTPS URL', description: 'No credentials, query string or fragment.' },
    mode: { type: 'string', label: 'Check Type', options: [{ label: 'Text Contains', value: 'text' }, { label: 'JSON Pointer Equals', value: 'json' }], default: 'text' },
    pointer: { type: 'string', label: 'JSON Pointer', description: 'For JSON checks only; RFC 6901, e.g. `/release`.', optional: true, default: '/release' },
    expected: { type: 'string', label: 'Expected Text or JSON Scalar', description: 'Exact literal text or a JSON-encoded string, safe integer, or Boolean.' },
  },
  async run({ $ }) {
    const request = plan(this.url, this.mode, this.expected, this.pointer ?? '');
    if (request instanceof ContractError) throw request;
    let response;
    try { response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(request), redirect: 'error', signal: AbortSignal.timeout(12000) }); }
    catch { throw new Error('Verify request failed or timed out. No confirmation or automatic retry.'); }
    if (response.status !== 200) throw responseError(response.status);
    let raw;
    try { raw = await response.json(); } catch { throw new Error('Invalid Verify response; no confirmation.'); }
    const result = validate(raw, request);
    if (result instanceof ContractError) throw result;
    $?.export?.('$summary', `Verify reported ${result.verdict} for the requested check`);
    return result;
  },
};
