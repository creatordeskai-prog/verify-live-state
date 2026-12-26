# Security

Report vulnerabilities privately to hello@creatordeskai.com. Include the affected version and a minimal non-sensitive description. Do not send API keys, payment signatures, private receipt contents, or wallet secrets. Do not test on other users' data or disrupt the production service.

This package sends its configured developer Bearer key only to https://creatordeskai.com/mcp and refuses HTTP redirects. The source candidate contacts https://api.creatordeskai.com/mcp/verify-live-state anonymously when no key is configured, and never falls back between profiles. It does not store credentials or make payments.

The hosted verification service passed 175 tests in the release-gate suite. The suite includes cases for blocked destinations, DNS pinning, strict JSON canonicalization, private receipt authorization, production virtual-host routing, and unsigned payment quotes. These are regression tests, not a third-party security certification. See the [release-gate CI run](https://github.com/creatordeskai-prog/CreatorDesk-x402-factory/actions/runs/49156352784) if you have repository access.
