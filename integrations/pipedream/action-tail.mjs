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
