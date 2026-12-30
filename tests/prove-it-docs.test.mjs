import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const fromRoot = path => new URL('../' + path, import.meta.url);
const read = path => readFileSync(fromRoot(path), 'utf8');
const guide = read('docs/prove-it.md');
const readme = read('README.md');
const expectedChecks = [{ type: 'url_status', expected: 200 }, { type: 'output_contains', expected: 'Example Domain' }];

test('guide links to released public checker and local action setup', () => {
  assert.match(guide, /https:\/\/verifylivestate\.com\/verify\/check\//);
  assert.match(guide, /https:\/\/github\.com\/marketplace\/actions\/verify-live-state/);
  assert.ok(guide.includes('../README.md#github-actions-cicd-gate'));
  assert.ok(readme.includes('## GitHub Actions CI/CD Gate'));
  assert.ok(readme.includes('(docs/prove-it.md)'));
  assert.ok(existsSync(fromRoot('docs/prove-it.md')));
});

test('REST body is the exact public target, status and text evidence', () => {
  const shell = guide.match(/```sh\n([\s\S]+?)\n```/)[1];
  assert.ok(shell.includes('https://api.creatordeskai.com/v1/verify-live-state'));
  const args = JSON.parse(shell.match(/--data '([^']+)'/)[1]);
  assert.deepEqual(args, { target_url: 'https://example.com/', phase: 'final', checks: expectedChecks });
  assert.match(shell, /HTTP %\{http_code\}/);
  assert.doesNotMatch(shell, /Authorization:|--location|\s-L\s/);
});

test('Action demonstrates the equivalent check with fail-closed setting', () => {
  const yaml = guide.match(/```yaml\n([\s\S]+?)\n```/)[1];
  const actionVersion = read('ACTION_VERSION').trim();
  assert.equal(actionVersion, 'v1.0.1');
  assert.ok(yaml.includes('creatordeskai-prog/verify-live-state@' + actionVersion));
  assert.ok(readme.includes('verify-live-state@' + actionVersion));
  assert.match(readme, /v1\.0\.0 has a false-pass defect/);
  assert.match(guide, /published corrected/);
  assert.doesNotMatch(guide, /after it is published/);
  assert.ok(read('docs/action-release-v1.0.1.md').includes(actionVersion));
  assert.ok(yaml.includes('target_url: https://example.com/'));
  assert.ok(yaml.includes('phase: final'));
  assert.deepEqual(JSON.parse(yaml.match(/checks_json: '([^']+)'/)[1]), expectedChecks);
  assert.ok(yaml.includes("fail_on_halt: 'true'"));
  const action = read('action.yml');
  for (const field of ['target_url', 'phase', 'checks_json', 'fail_on_halt'])
    assert.match(action, new RegExp('^  ' + field + ':', 'm'));
});

test('repo license badge matches actual source license; npm badge names exact release', () => {
  assert.ok(read('LICENSE').startsWith('MIT License'));
  assert.equal(JSON.parse(read('package.json')).license, 'MIT');
  assert.ok(readme.includes('](LICENSE)'));
  assert.ok(readme.includes('https://www.npmjs.com/package/@creatordeskai/verify-live-state/v/1.0.0'));
  assert.ok(readme.includes('npm%20release-1.0.0'));
  assert.ok(readme.includes('not a claim about the version in this source tree'));
});

test('copy-ready rule preserves original scope and says cannot verify when evidence is missing', () => {
  for (const phrase of ["preserve the user's exact original request", 'Inspect the actual environment', 'fresh evidence', 'No evidence means never Confirmed', 'HALT_AND_RECHECK', 'private emails, files, logins', 'bookings or private app actions', 'A prompt alone does not install', 'A trusted host outside the model'])
    assert.ok(guide.includes(phrase), phrase);
  assert.doesNotMatch(guide, /\/mcp\/verify-live-state|npx -y|verify_start_task|verify_finish_task/);
  assert.ok(guide.includes('A 402 quote is not a payment authorization'));
});


test('remote Phase 3 documentation keeps learning optional, bounded and distinct from external proof and the bridge', () => {
  const section = readme.split('## Task accountability and optional learning')[1]?.split('## Prove it before you say done')[0];
  assert.ok(section);
  for (const phrase of ['accountability/3','At **start only**','accountability_lessons','lesson_learned','signed accountability receipt','do not change evidence requirements','or change verdicts','no server learning profile or automatic carryover','not included in public share links','not mandatory enforcement','published npm 1.0.0 bridge','No private-account connectors are enabled','does not independently prove']) assert.ok(section.includes(phrase),phrase);
  assert.ok(guide.includes('README.md#task-accountability-and-optional-learning'));
});
