# Verify Live State

Verify a public HTTPS URL against explicit checks before reporting completion. The tools expose what was observed, not whether a separate action is authorized.

- Remote Streamable HTTP MCP: https://creatordeskai.com/mcp
- Local stdio from this checkout: `npm install --ignore-scripts && node index.mjs`.
- Tools: `verify_live_state` and `verify_receipt`

For a first check, call `verify_live_state` with `{"target_url":"https://example.com","preset":"http_healthy"}`. A routed challenge is not a charge. For private receipts, create a developer key using [GitHub device flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow) (client ID `Ov23liRzmGYwfxeeDjrN`, no scopes), then exchange its GitHub access token at `POST https://api.creatordeskai.com/v1/keys/free` with a Bearer header. Provide the key as the process environment variable `VLS_API_KEY`. Don't put credentials in targets or check values. The bridge doesn't sign, forward payment signatures, or pay wallets. Do not assume the tool verifies claims outside the submitted checks.

## README badge

Add this after you wire Verify Live State into your repository. It shows adoption, not a current PASS.

```markdown
[![Verified with Verify Live State](https://img.shields.io/badge/Verified%20with-Verify%20Live%20State-167D68.svg)](https://creatordeskai.com/#proof-before-done)
```

For live GitHub Actions run status, install the [verification workflow example](examples/github-action-verify.yml), then [create a workflow status badge](https://docs.github.com/en/actions/how-tos/monitor-workflows/add-a-status-badge) in your repository.
