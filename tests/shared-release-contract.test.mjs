import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../docs/agent-tool-launch-checklist.md',import.meta.url),'utf8');
test('shared release checklist preserves original gates and adds exact version/transport scope',()=>{
 for(const gate of ['Demand','Scope, cost, and price','Isolate the build','Prove behavior','Live gate','Free reproduction','Evidence and metrics','Human install path','Machine discovery','Paid discovery','Distribution and adoption'])assert.ok(s.includes(gate));
 for(const step of ['One capability record','Compatibility before advertising','Parity by transport','Candidate test matrix, no spend','Reviewed rollout and rollback','Refresh distribution after live proof'])assert.ok(s.includes(step));
});
test('no automatic charges or unsupported claims; exact release and rollback evidence',()=>{
 for(const phrase of ['Do not promote a public URL check','no automatic payment/retry','X402 reviews evidence and scope','rollback smoke result','do not retag','pending/stale','owner/tenant privacy','no private data leakage'])assert.ok(s.includes(phrase),phrase);
});
