import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
const cap = 1024 * 1024;

// This is a transform of supplied data, not a new network fetch or signed receipt.
export function structure({url, title, markdown} = {}) {
  const u = new URL(url);
  if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash || u.port || url.length > 2048)
    throw new TypeError("Expected a plain public HTTPS source URL");
  if (typeof title !== "string" || title.length > 500 || typeof markdown !== "string" || Buffer.byteLength(markdown) > cap)
    throw new TypeError("Invalid or oversized extraction input");
  const sections = [];
  let start = 0, heading = null, level = null;
  const push = end => {const text = markdown.slice(start, end); if (text.trim() || heading !== null) {
    if (sections.length === 256) throw new RangeError("Too many sections");
    sections.push({heading, level, start, end, text});
  }};
  for (const m of markdown.matchAll(/^(#{1,4}) ([^\r\n]+)(?:\r?\n|$)/gm)) {
    push(m.index);
    heading = m[2]; level = m[1].length; start = m.index + m[0].length;
  }
  push(markdown.length);
  return {source_url:u.href,title,source_representation:"caller_supplied_cleaned_markdown",source_verified:false,
    offset_encoding:"utf16_code_units",sha256:createHash("sha256").update(markdown).digest("hex"),sections};
}
export async function run(input, output) {
  let bytes = 0; const chunks = [];
  for await (const chunk of input) {const b = Buffer.from(chunk); bytes += b.length;if(bytes > 7 * cap)throw new RangeError("Input too large");chunks.push(b);}
  output.write(JSON.stringify(structure(JSON.parse(Buffer.concat(chunks).toString("utf8"))))+"\n");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await run(process.stdin,process.stdout); }
  catch(error) { console.error(error.message); process.exitCode=1; }
}
