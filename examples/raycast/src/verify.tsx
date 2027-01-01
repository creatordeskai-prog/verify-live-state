import { Action, ActionPanel, Detail, Form, Toast, showToast, useNavigation } from "@raycast/api";
import { useRef, useState } from "react";
import { execute } from "./core.mjs";

type Values = { url: string; mode: "text" | "json"; pointer: string; expected: string; confirmed: boolean };
export default function Command() {
  const { push } = useNavigation();
  const [mode, setMode] = useState<"text" | "json">("text");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  async function submit(v: Values) {
    if (inFlight.current) return;
    if (!v.confirmed) { await showToast({ style: Toast.Style.Failure, title: "Confirm public, non-sensitive evidence first" }); return; }
    inFlight.current = true; setBusy(true);
    try {
      const r = await execute(v);
      const md = ["# " + r.verdict, "", r.message, "", ...(r.receipt ? ["Receipt ID: `" + r.receipt + "`", "Observed: " + r.time, "", ...(r.checks ?? []).map(c => "- " + c.type + ": " + c.status)] : []),
        "", "Anonymous free quota applies. No paid key or payment is used by this command.", "[Developer guide and REST options](https://verifylivestate.com/verify-live-state/developers/#prepaid-key)"].join("\n");
      push(<Detail markdown={md} actions={<ActionPanel><Action.OpenInBrowser title="Open Verify Documentation" url="https://verifylivestate.com/verify-live-state/developers/" />{r.receipt && <Action.CopyToClipboard title="Copy Receipt ID" content={r.receipt} />}</ActionPanel>} />);
    } catch {
      await showToast({ style: Toast.Style.Failure, title: "Invalid input", message: "Use public HTTPS and the exact expected text or JSON string." });
    } finally { inFlight.current = false; setBusy(false); }
  }
  return <Form isLoading={busy} actions={<ActionPanel><Action.SubmitForm title="Run One Free Check" onSubmit={submit} /></ActionPanel>}>
    <Form.Description text="Verify only explicit public evidence. No private data, credentials, payment, auto-run or background checks." />
    <Form.TextField id="url" title="Public HTTPS URL" placeholder="https://example.com/" />
    <Form.Dropdown id="mode" title="Check" value={mode} onChange={(v) => setMode(v as "text" | "json")}><Form.Dropdown.Item value="text" title="Exact Text" /><Form.Dropdown.Item value="json" title="Exact JSON String" /></Form.Dropdown>
    {mode === "json" && <Form.TextField id="pointer" title="JSON Pointer" placeholder="/info/version" />}
    <Form.TextField id="expected" title="Expected Public Value" placeholder="Exact words or JSON string" />
    <Form.Checkbox id="confirmed" label="I confirm the target and expectation are public and non-sensitive" defaultValue={false} />
  </Form>;
}