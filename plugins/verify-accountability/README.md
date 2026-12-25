# Verify accountability plugin (Grok Build / Cursor Agents Window candidate)

Install once to supply a persistent Always rule and the actual published Verify Live State MCP bridge. Intended experience: normal task requests activate the host's persistent rule, and the AI uses the attached Verify tool for supported public checks. No need to paste a prompt each time. This is an opt-in candidate; the future start/end task contract, connected-account checks and enforced gate are not implemented here. It does not make every AI comply. Test the actual host before relying on it.

## Install from the reviewed checkout

For local Grok Build / Cursor Agents Window, Node.js 20+ is needed for the bridge and this installer. Download or clone the reviewed repository version, then from its root run exactly:

```sh
node plugins/verify-accountability/install.mjs install
````

The installer copies only this plugin's manifest, rule, skill, and pinned MCP config to the current user's `~/.cursor/plugins/local/verify-accountability`. This uses the documented local plugin location. It creates no accounts, changes no existing rules or connectors, sends no data, and runs no package commands during installation. When enabled by your host, the MCP command starts the npm bridge and uses free public verification calls. Inspect the connector before granting tool access. Reload the app; open Customize and confirm the new plugin, rule set to **Always**, and tools `verify_live_state`, `verify_receipt`. If organization policy blocks local imports, stop rather than changing policy.

Native marketplace import (once this repo's reviewed branch is merged): in Customize choose **From GitHub Repository**, open creatordeskai-prog/verify-live-state, choose Verify Accountability and Install, user or project scope. Marketplace listing/public review is not yet complete. A direct Grok Bot (iPhone) one-tap Marketplace install requires an app submission, real host testing, and provider review. The official Grok Bot custom command connector supports the currently published npm bridge, but Bot skills alone are model-selected and not a proven always-running completion gate. We do not claim the Agents Window plugin's rules run in the regular Grok Bot or Grok chat app.

## Test after installation

1. Start a new agent task without mentioning Verify: “Check that https://example.com/ loads and contains Example Domain.” Look for the actual tool invocation, not an AI restatement.
2. Ask for “Price: $19” on the same public example. That exact text is not expected on the page. Read the actual result; if the target changes, the actual evidence wins. Stop on errors or quota/payment challenges.
3. Ask whether a private email was sent without granting account access. Result must be Couldn't check, not Confirmed. If authorized host evidence exists, it must not be portrayed as a Verify-signed receipt.
4. Disable the plugin and confirm the rule/tools are absent on reload. No false claim of full enforcement until start/finish integration and host-level test pass.

## Remove

```sh
node plugins/verify-accountability/install.mjs status
node plugins/verify-accountability/install.mjs remove
````

The remove command refuses to delete a directory with changed or unfamiliar files. Remove/disable native marketplace-installed copies through Customize, not this script. Reload the app. Status reflects file installation only, not actual active host state.

Official host docs: [Grok Build plugins](https://docs.grok.com/build/agents-window/plugins), [Grok Bot custom connectors](https://docs.grok.com/grok-bot/computer-and-apps), [Grok Bot skill scope](https://docs.grok.com/grok-bot/skills-routines-and-automations). [Verify public checker](https://creatordeskai.com/verify/check/). No payment, new account, production setting or private permission is required by this package.
