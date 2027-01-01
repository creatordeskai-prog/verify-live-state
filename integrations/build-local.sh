#!/bin/sh
set -eu
cd "$(dirname "$0")"
(cd n8n && npm run lint && npm run build)
n8n/node_modules/.bin/tsc n8n/nodes/VerifyLiveState/contract.ts --target ES2022 --module ES2022 --skipLibCheck --outDir pipedream/generated
cat pipedream/generated/contract.js pipedream/action-tail.mjs > pipedream/check-public-evidence.mjs
node --test tests/integration.test.mjs
