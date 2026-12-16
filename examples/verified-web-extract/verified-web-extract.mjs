import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { pathToFileURL } from 'node:url';

export const question = 'Can sale items be returned?';
const endpoint = 'https://api.creatordeskai.com/v1/utility/web-to-markdown';
const no = /^(?:(?:sale|discounted|clearance) items (?:are final sale|cannot be returned|are not eligible for returns)|(?:sale|discounted|clearance) items are non-returnable)[.!]?$/i;
const yes = /^(?:sale|discounted|clearance) items (?:can|may) be returned(?: within [1-9][0-9]{0,2} days)?[.!]?$/i;
const topic = /\b(?:sale|discounted|clearance|markdown|promotional|reduced.price)\b/i;
const terms = /\b(?:return\w*|refund\w*|exchange\w*|final sale|non.returnable)\b/i;

export function validateUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) throw new Error('Invalid policy URL');
  const u = new URL(value);
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.search ||
      u.hash || !host.includes('.') || host.endsWith('.') || isIP(host) ||
      /\.(?:localhost|local|internal|test|invalid|example|onion)$/i.test(host) ||
      /(?:^|\/)(?:checkout|cart|account|payment)(?:\/|$)/i.test(decodeURIComponent(u.pathname))) {
    throw new Error('Use a public HTTPS policy page, not checkout, an account page, or a URL with a query');
  }
  return u.href;
}

export function extractEvidence(markdown) {
  if (typeof markdown !== 'string' || Buffer.byteLength(markdown) > 1024 * 1024) {
    return { verdict: 'not_confirmed', reason: 'unsupported_source_text', evidence: [] };
  }
  const paragraphs = markdown.split(/\r?\n[ \t]*\r?\n/).map(x => x.trim());
  // Omit markdown emphasis/list syntax from the quote only by declining those paragraphs.
  // Accept a narrow, complete standalone sentence, not a clause cut before a condition.
  const candidates = [...new Set(paragraphs.filter(x => topic.test(x) && terms.test(x)))];
  const matches = candidates.map(quote => ({quote, key: /^(sale|discounted|clearance) items/i.exec(quote)?.[1]?.toLowerCase(),
    verdict: no.test(quote) ? 'not_returnable' : yes.test(quote) ? 'returnable' : null}));
  const sale = matches.filter(x => x.key === 'sale' && x.verdict);
  if (new Set(sale.map(x => x.verdict)).size > 1) return { verdict:'not_confirmed',reason:'conflicting_policy',evidence:[] };
  const qualifier = paragraphs.some(p => !candidates.includes(p) && /\b(?:unless|exceptions?|except(?:ionally)?|exclusions?|special conditions)\b/i.test(p));
  if (qualifier || candidates.length !== 1 || sale.length !== 1) return { verdict:'not_confirmed',reason:candidates.length ? 'ambiguous_or_unsupported_policy' : 'no_explicit_sale_item_policy',evidence:[] };
  return { verdict:sale[0].verdict, reason:'explicit_sale_item_statement', evidence:[{quote:sale[0].quote}] };
}

export async function checkPolicy(url, fetcher = fetch, now = () => new Date()) {
  const requested = validateUrl(url);
  const unknown = reason => ({ question, verdict:'not_confirmed', reason, source_url:null, observed_at_utc:null, evidence:[] });
  let response;
  try {
    response = await fetcher(endpoint, {method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify({url:requested}),signal:AbortSignal.timeout(12000)});
    if (!response.ok) return unknown(response.status === 402 ? 'free_check_unavailable' : 'source_not_observed');
    const {url: reported, markdown} = await response.json();
    if (validateUrl(reported) !== requested || typeof markdown !== 'string' || Buffer.byteLength(markdown) > 1024*1024) return unknown('unexpected_source_response');
    const result = extractEvidence(markdown);
    return {question,...result,source_url:requested,observed_at_utc:now().toISOString(),
      source_representation:'cleaned_markdown',source_sha256:createHash('sha256').update(markdown).digest('hex')};
  } catch {
    return unknown('source_not_observed');
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: node verified-web-extract.mjs <public HTTPS policy URL>');
    const output = await checkPolicy(process.argv[2]);
    console.log(JSON.stringify(output,null,2));
    if (output.verdict === 'not_confirmed') process.exitCode = 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
