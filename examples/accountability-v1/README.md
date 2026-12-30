# Claim-vs-evidence accountability without a URL

This example uses the public Verify MCP connector's accountability/1 task contract. It requires Node 20 or later, no npm install, and no credentials.

```sh
node examples/accountability-v1/demo.mjs
```

Offline fixture only, zero network requests. To explicitly try the current public MCP endpoint:

```sh
node examples/accountability-v1/demo.mjs --run
```

The opt-in makes two anonymous tool calls against the fixed public HTTPS endpoint. It sends a synthetic report/email claim, not any real work or private record. It does not export a report, send a message, spend money, or retry when access or evidence is unavailable. The client uses the private, short-lived start token only in the next tool request; it is never printed. Do not use real secrets, private records, or credentials as claim evidence.

The example plans a file-output claim and an action-completed claim. At finish it sends a synthetic SHA-256 digest (not from a real file) and missing evidence respectively. Expect `PASS_WITH_UNVERIFIED`, `done=false`: one `SELF_REPORTED_EVIDENCE`, one `UNVERIFIED`, zero independently verified claims. Exit 0 means the diagnostic observed that expected result, **not** permission to treat the task as done. The demo validates the response, planned scope, and structural receipt fields (receipt ID, SHA-256 digest, Ed25519 signature encoding, checked time and summary), not the cryptographic signature independently. The offline fixture has structurally valid synthetic receipt fields, not a real signature. A malformed or unavailable response exits nonzero.

Public independent checks cover supported exact public page/JSON conditions. The public connector cannot inspect your private file or mailbox. A hash is self-reported evidence, not proof that a file exists; an email claim without evidence remains unverified. A model may skip tools unless the host enforces the protocol. Check the live tools/list schema before using newer contract versions.

See the [developer quickstart](https://verifylivestate.com/verify-live-state/developers/) and [human connection guide](https://verifylivestate.com/install/).
