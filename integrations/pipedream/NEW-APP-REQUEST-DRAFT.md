# New app request — draft only

**App:** Verify Live State, made by Creator Desk AI (we maintain the service).
**Website:** https://verifylivestate.com/
**Public API docs:** https://verifylivestate.com/verify-live-state/developers/
**API endpoint:** POST https://api.creatordeskai.com/v1/verify-live-state
**Authentication:** None for the anonymous baseline, currently 15 checks per IP per UTC day. No new key or account is required by Verify for this action.
**Proposed action:** Check Public Evidence. Given one public HTTPS URL and a literal text expectation or JSON Pointer/value, return the API's PASS, FAIL, or HALT_AND_RECHECK and receipt reference. A non-200, invalid response or network failure must stop, not fabricate a success. No private URLs, credentials, payment, automatic retries or background activation. User explicitly invokes the action.
**Disclosure:** We are the makers. This proposal and local source were AI-assisted and tested with offline transport fixtures. The actual hosted Pipedream runner has not been tested. Request the new app slug and anonymous app configuration before preparing the separate component PR; no paid plan or publication is requested.
**Contact:** hello@creatordeskai.com
**Rules:** https://pipedream.com/docs/components/contributing
**Status:** Unsubmitted draft. Root review required.
