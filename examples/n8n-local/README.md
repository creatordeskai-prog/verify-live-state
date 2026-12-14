# Local n8n review workflows

Two inactive, self-hosted n8n exports. Neither workflow publishes posts, sends email, or signs a payment. Import each JSON from the n8n canvas menu (**Import from File**), then configure and run it locally. The exports contain no secrets, prospect list, or saved drafts.

## Before running

1. On the machine that runs Ollama, make sure `ollama pull qwen2.5:3b` has completed. Verify that **the n8n container** can reach Ollama, not just your laptop’s browser. The examples use `http://docker.internal:11434/api/generate`. If that alias is not configured, set the Ollama node’s URL to your actual local host, such as `http://host.docker.internal:11434/api/generate` on Docker Desktop or `http://ollama:11434/api/generate` for an Ollama service on the same Compose network. Keep the Ollama port private.
2. Put a private, writable directory on the server behind a Docker bind mount at `/files` (for example `./n8n-review:/files`). Allow `/files` in `N8N_RESTRICT_FILE_ACCESS_TO` if your instance restricts file-node paths. Use a dedicated directory, not a repo checkout. The output lives on the server running n8n and does not automatically sync to the MSI laptop.
3. For the radar, add an n8n **Header Auth** credential: header name `Authorization`, value `Bearer ` followed by your GitHub-verified VLS developer key. Select it in the **Verify public status** node. Do not paste keys into workflow JSON, config notes or execution data. Do not add payment or skip-trial headers.

## Status radar

The schedule runs every six hours on UTC, with 10 fixed public vendor feeds and a normal budget of 40 checks per day before manual runs or other use. Publish or activate this workflow only after a successful test in your instance. An HTTP 200 does not pass unless the status JSON also meets its expected operational indicator. A blocked observation or a failed indicator is a finding to review, not proof that a vendor is down. A private JSON file in `/files` is written when there is an anomaly; a clean run need not create one. An external API quota or transport failure is not a payment or a vendor incident.

## Ohio business audit drafter

In **Enter Ohio businesses**, replace the empty starter row with 1–5 hand-selected public Troy/Dayton businesses. Each row takes a `name`, an HTTPS `url`, and a `brand` of `Creator Desk AI` or `MadeBuyable`. The approved business footer is prefilled. Optional `checkoutUrl` and `mobileUrl` must be same-origin public HTTPS URLs without a query string. Broken means a verified HTTP 404 or 410; redirects and unavailable or quota-limited checks are inconclusive. This is not checkout discovery or a browser commerce test. A missing mobile viewport tag is not proof that a mobile link is broken. The workflow is a drafting queue, not approval to contact anyone. Verify the diagnostic and any published business contact before reusing a draft. The draft file is plain text; the radar queue is JSON. Checks use only the remote free allowance and do not pay if it runs out.

## References

- [n8n workflow import](https://docs.n8n.io/build/manage-workflows/export-and-import.md)
- [n8n Read/Write Files from Disk](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.readwritefile/)
- [Ollama Generate API](https://docs.ollama.com/api/generate)
- [Docker Desktop networking](https://docs.docker.com/desktop/features/networking/)
