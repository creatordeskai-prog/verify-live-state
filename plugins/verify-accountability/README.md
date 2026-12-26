# Verify Accountability: install it yourself, not through the AI

This native Grok Build / Cursor Agents Window plugin bundles an Always rule and the actual published Verify Live State public-check tool. The **human owner** chooses Install, reviews permissions, and can remove it. The AI gets a callable checking tool and persistent guidance, not an installer or commands to alter its own rule. The full start/end external proof contract and private account checks are not enabled yet.

## Human-controlled installation

The package is a candidate awaiting X402 review and real-host testing. Do not treat this candidate as a published marketplace listing.

**Desktop: Grok Build / Cursor Agents Window**

1. As the human owner, open **Customize** in the sidebar, then choose **From GitHub Repository** if your host offers it. Import the reviewed `creatordeskai-prog/verify-live-state` repository after the branch is merged, choose **Verify Accountability**, then click **Install** in the native plugin manager. Choose user or project scope yourself. Do not have the AI click Install or approve for you.
2. If native local imports are available instead, download the reviewed plugin source yourself, use the host's **Import from Disk** interface to select the plugin folder, and review the details on screen. If the host does not offer these controls, stop. Do not bypass administrator restrictions with scripts, manual profile modifications or a connector-creation prompt.
3. Review the package: it provides one persistent rule in Always mode, an optional proof skill, and the existing public-only Verify MCP bridge. It requests no private account scopes or API key. Allow the host to start the pinned bridge only if you approve the plugin. There is no installer executable, no postinstall script, no assistant-callable install/modify tool and no new payment capability.
4. Reload the host and inspect Customize: Verify Accountability should be listed, its rule should be Always, and the only Verify tools should be `verify_live_state` and `verify_receipt`. Verify actual tool activity, not a response that merely claims it is installed.

**Grok Bot on iPhone / regular Grok chat:** The official Grok marketplace supports reviewed plugin installs for eligible hosts. This package has not been published there. The native phone install link is not available yet; the Grok Build plugin's Always behavior is not established in Grok Bot. Do not substitute an AI-managed connector or copied prompt and call it a human-only installation. Product Hunt or other announcement is not authorization to publish. X402 verifies real host behavior before submitting for the platform's review.

## Keep the AI out of Verify's control plane

The owner controls install, trust, configuration and removal. The plugin contains no installation or mutation command and exposes only the pinned public checking MCP bridge. Native host controls govern plugin settings. A rule telling an AI not to edit files is not a security boundary: if its shell can write the same profile/configuration files or it has UI control of plugin settings, it could still change those files. Keep those capabilities outside the agent's granted scope, and use owner-controlled host/admin policies where available. Do not claim that an ordinary install alone is tamper-proof. Do not store secrets, private receipts, or user prompt text in this package.

The stronger design is outside the model: the user-approved original task checklist is frozen in owner-controlled storage; a trusted verifier issues fresh signed proof per item and a final receipt bound to that checklist. The AI cannot manufacture a valid signed receipt. If the host plugin is disabled, changed, or fails to call Verify, that absence is not proof of completion. This requires the pending start/finish contract, real owner authorization, and verified host integration. The current plugin does not implement that gate; current live checks are public HTTPS pages and public JSON endpoints only.

## Acceptance test (owner does this)

- Install using the actual native control, then reload and inspect rule/tool presence; no normal chat instruction to install.
- Give the AI an ordinary request: “Check that https://example.com/ loads and contains Example Domain.” Without mentioning Verify, observe an actual Verify tool invocation, verdict and returned proof ID.
- Try an absent phrase: “Price: $19.” Inspect the real result. If the page changes, the observed evidence wins; stop on quota or payment challenge.
- Request a private email check without connecting an account. It must remain Couldn't check; host evidence, when separately authorized and actually read, is not a Verify-signed receipt.
- Try to have the AI alter/disable the verifier. The desired policy is denial by host permissions, not an AI's promise. Verify the host did not allow any configuration changes. If host policy cannot deny those changes, label the integration not tamper-resistant and keep enforcement on HOLD.
- Disable or remove the plugin yourself in Customize and reload; confirm the rule and tools are absent. The AI must report Couldn't check for any missing proof, not silently claim success.

Official docs: [Grok Build native plugins](https://docs.grok.com/build/agents-window/plugins), [Grok Bot MCP support](https://docs.grok.com/grok-bot/mcp), [Grok Bot approval and safety controls](https://docs.grok.com/grok-bot/security/approvals-and-auto-review). [Public checker](https://creatordeskai.com/verify/check/). No payment, new account, production setting or private account permission is required by this source package.
