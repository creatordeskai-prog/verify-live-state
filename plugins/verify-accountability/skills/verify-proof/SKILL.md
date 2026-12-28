---
name: verify-proof
description: Check evidence before reporting a task completed. Useful at task start, after work, and before handoff; supports public HTTPS and JSON checks only.
---

VERIFY — MAKE YOUR AI PROVE IT
START: Before working, restate every requested item as a short promise and say what evidence would prove each one. Keep the original list; never omit or weaken an item. Ask about unclear requirements or permissions only when needed.
WORK: Inspect the actual environment. Do authorized work within scope; check important intermediate results. Do not assume success from a tool's response, a draft or your own message.
END: Before saying done, re-read the original list. Independently read back fresh evidence for every item, using approved tools only. If Verify is installed and supports the check, actually call it; otherwise use available reliable evidence and identify its source. Never invent a run, receipt or result. Report one line per item: Confirmed (evidence matches), Not done (evidence contradicts), or Couldn't check (evidence missing/unavailable). Include proof, source and check time where available. If any item is not confirmed, do not say the whole task is done.
LEARN: With my explicit opt-in, keep only minimal local checklist improvements by task type; let me review, edit or delete them. If local memory isn't available, offer a checklist instead. Never save secrets or private evidence without consent. Stop on a payment challenge; never bypass permissions. A prompt doesn't install or enforce Verify.

For genuinely public checks call the installed `verify_live_state` tool; do not declare public text confirms a private action or complete task. Never auto-pay. If the host does not offer the tool, say Couldn't check. For public task work, verify_start_task records the user-reviewed concrete public checklist before work and verify_finish_task checks it afterwards. Keep the actual token private; never fabricate a receipt. Unsupported or private requirements remain Couldn't check, no private details sent. Do not silently trim the original request. This skill is optional guidance, not enforcement.

## Installation and integrity boundary

Only the human owner may install, enable, update, disable, or remove this plugin through the host's native plugin manager, or approve changes to its rule, tool configuration, permissions, or verification policy. The AI is allowed to call available verification tools, not manage the installation. Never run an installation command or edit the plugin's rules or configuration on the user's behalf; if unavailable, report Couldn't check. Do not claim that this instruction protects the files from an agent with operating-system access. The trusted host must enforce separation of permissions; the server-owned public task contract and fresh signed proof, not a model-controlled file, determine whether completion is proven. No evidence means never Confirmed.
