# Make your AI prove it — Verify rules pack

One short instruction block you can choose to add to an AI's instructions. It is a habit, not an installed tool or a guarantee that an AI will follow it. The aim is the same in every task: agree what done means, work, check the evidence, and learn from mistakes.

## Copy this exact block

```text
VERIFY — MAKE YOUR AI PROVE IT
START: Before working, restate every requested item as a short promise and say what evidence would prove each one. Keep the original list; never omit or weaken an item. Ask about unclear requirements or permissions only when needed.
WORK: Inspect the actual environment. Do authorized work within scope; check important intermediate results. Do not assume success from a tool's response, a draft or your own message.
END: Before saying done, re-read the original list. Independently read back fresh evidence for every item, using approved tools only. If Verify is installed and supports the check, actually call it; otherwise use available reliable evidence and identify its source. Never invent a run, receipt or result. Report one line per item: Confirmed (evidence matches), Not done (evidence contradicts), or Couldn't check (evidence missing/unavailable). Include proof, source and check time where available. If any item is not confirmed, do not say the whole task is done.
LEARN: With my explicit opt-in, keep only minimal local checklist improvements by task type; let me review, edit or delete them. If local memory isn't available, offer a checklist instead. Never save secrets or private evidence without consent. Stop on a payment challenge; never bypass permissions. A prompt doesn't install or enforce Verify.
```

## Choose where to paste it

Keep your existing instructions. Append the same block only where your host supports custom instructions; if its input limit is reached, use a standalone project or chat. This block is 1354 characters. You can remove it at any time. No account is created or connected by pasting it.

| Host | Where to paste | How to remove |
| --- | --- | --- |
| ChatGPT | Settings → Personalization → Custom Instructions, where available; save the block. [Official help](https://help.openai.com/en/articles/8096356-chatgpt-custom-instructions). | Remove this block or disable customization. |
| Claude | Open a project; add the block to its project instructions. [Official help](https://support.claude.com/en/articles/9519177-how-can-i-create-and-manage-projects). | Edit the project instructions and remove only this block. |
| Gemini | In the Gemini web app, create or edit a Gem and paste the block into its instructions. [Official help](https://support.google.com/gemini/answer/15146780?hl=en). | Edit or delete the Gem in the web app. |
| Any configurable agent | Add the block to your own agent's configuration/system prompt or supported project instructions (for example AGENTS.md). Keep existing safety and authorization rules. | Remove this block and restart/reload the configuration as required. |

For Grok chat, paste the same block at the beginning of a private conversation. A regular Grok chat custom Verify MCP install is not confirmed. Grok Bot documents support for custom command-based connectors ([official setup](https://docs.grok.com/grok-bot/computer-and-apps)); it can try the existing public-only npm bridge, but no real Grok Bot invocation has been confirmed here. Grok Build also documents MCP support ([official overview](https://x.ai/build)). This rules pack does not install either connector. The existing stdio bridge does not expose start/end or private checks. Compatible remote MCP hosts can use the [live task accountability contract](../README.md#task-accountability-and-optional-learning).

Menus may differ by account, device or administrator. These are documented instruction entry points, not proof that a given host invokes Verify or enforces the rule. For a host that has no persistent instructions, paste the same block at the beginning of a chat. No integrated host was installed or tested by adding this documentation.

## Try it without connecting anything

Ask the AI: "Check whether https://example.com/ contains the exact words Example Domain, and whether you sent my email yesterday." This asks for two independent items. The AI must preserve both. For the first it can use the [free public Verify checker](https://verifylivestate.com/verify/check/) with those words, or a supported configured tool. For the second, without authorized first-party sent-mail evidence, it must say Couldn't check. Do not send an email just to make a check true. A plain status list is not a Verify-signed receipt.

An illustrative response, not actual results:
- Confirmed — only if the exact public text was observed now; include the actual source and check time.
- Couldn't check — no authorized mailbox evidence was read. No claim about delivery.

For independent external read-back, Verify Live State's live service checks public HTTPS pages and public JSON data only, returning scoped results and signed receipts. The public task contract also supports bounded deterministic consistency checks of supplied material. Optional client-carried lesson codes are advisory, never change a verdict, and are not a server memory profile. It cannot currently verify private mail, bookings, logins or private files. Ordinary host evidence, if legitimately available, must be identified as host evidence, not a Verify receipt. A connected-account feature must be released and permission granted before Verify can make such a check. Don't paste private material, passwords or links with access tokens into the public checker. No action or payment is authorized by a verification result.

For the current public verification workflow, see [Prove it before you say done](prove-it.md). The live public task contract supports an optional human-controlled learning checklist; a client must choose whether to retain or reuse lesson codes. A trusted host must actually run required evidence checks outside the model for an enforced gate.
