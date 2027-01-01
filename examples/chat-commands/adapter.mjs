const API = 'https://api.creatordeskai.com/v1/verify-live-state';
const GUIDE = 'https://verifylivestate.com/verify-live-state/developers/#prepaid-key';
const OVERVIEW = 'https://verifylivestate.com/';
const USAGE = 'Use /verify <public HTTPS URL> text <exact words> or /verify <public HTTPS URL> json <JSON pointer> <exact JSON string>. Public content only; never enter private data, credentials or secrets.';

export function parseCommand(raw) {
  if (typeof raw !== 'string' || raw.length > 4096 || /[\x00-\x1f\x7f]/.test(raw)) throw Error('invalid');
  const m = /^([^ ]+) (text|json) (.+)$/.exec(raw.trim());
  if (!m) throw Error('invalid');
  const u = new URL(m[1]);
  // Public DNS names only; backend remains the authoritative SSRF guard.
  if (!/^https:\/\/[A-Za-z0-9.-]+(?:\/[^?#\s]*)?$/.test(m[1]) ||
      u.protocol !== 'https:' || u.username || u.password || u.port ||
      u.search || u.hash || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(u.hostname) ||
      /^[0-9.]+$/.test(u.hostname) || /\.(?:localhost|local|internal|test|invalid|onion)$/.test(u.hostname)) throw Error('invalid');
  const checks = [{type:'url_status', expected:200}];
  if (m[2] === 'text') {
    if (m[3].length > 200 || !m[3].trim()) throw Error('invalid');
    checks.push({type:'output_contains', expected:m[3]});
  } else {
    const j = /^(\/[^ ]*) (.+)$/.exec(m[3]);
    if (!j || j[1].length > 200 || !/^\/(?:[^~/]|~[01]|\/)*$/.test(j[1]) ||
        j[2].length > 200 || !j[2].trim()) throw Error('invalid');
    checks.push({type:'json_path_equals', target:j[1], expected:j[2]});
  }
  return {target_url:u.href, phase:'final', checks};
}

export async function runVerify(raw, {fetchImpl=fetch, timeoutMs=10000}={}) {
  let request;
  try {request = parseCommand(raw)} catch {return {text:USAGE, outcome:'INPUT_ERROR'};}
  const unavailable = (outcome='HOLD') => ({outcome,text:'Could not verify. Stop and recheck the public evidence. No payment was made. ' + OVERVIEW});
  let res;
  try {
    res = await fetchImpl(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
    if (res.status===402 || res.status===429) return {outcome:'QUOTA',text:'Free check unavailable or limited. No payment or retry attempted. Free access and optional $10 REST key: '+GUIDE};
    if (res.status!==200) return unavailable();
    const data=await res.json();
    if (!data || data.target_url!==request.target_url || data.phase!=='final' ||
        !['PASS','FAIL','HALT_AND_RECHECK'].includes(data.verdict) ||
        !/^vls_[a-f0-9]{32}$/.test(data.receipt_id||'') ||
        !Array.isArray(data.check_results) || data.check_results.length!==request.checks.length ||
        !data.check_results.every((c,i)=>c.index===i&&c.type===request.checks[i].type&&['PASS','FAIL','UNOBSERVED'].includes(c.status)) ||
        (data.verdict==='PASS' && (!data.check_results.every(c=>c.status==='PASS') || data.resolved_status!==200)) ||
        (data.verdict==='FAIL' && !data.check_results.some(c=>c.status==='FAIL')) ||
        typeof data.checked_at_utc!=='string'|| !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(data.checked_at_utc)) return unavailable();
    const verdict=data.verdict;
    return {outcome:verdict,text:verdict+' — scoped public HTTP and evidence checks only. Receipt '+data.receipt_id+' at '+data.checked_at_utc+'. Not proof of the entire task. '+OVERVIEW};
  } catch {return unavailable();}
}

// Hosts MUST invoke these only after independently authenticating the request,
// limiting replay/duplicates and granting an explicit human installation. The
// trusted host creates the reply envelope; no platform tokens or history APIs.
export async function slackCommand(form, opts) {
  if (form?.command !== '/verify' || typeof form.text!=='string') return null;
  const r=await runVerify(form.text, opts);
  return {response_type:'ephemeral',text:r.text,unfurl_links:false,unfurl_media:false};
}

export async function discordCommand(interaction, opts) {
  if (interaction?.type!==2 || !interaction.guild_id || interaction.data?.name!=='verify' || !Array.isArray(interaction.data.options)) return null;
  const options=interaction.data.options;
  if(options.length!==1 || options[0].name!=='check' || options[0].type!==3 || typeof options[0].value!=='string')return null;
  const r=await runVerify(options[0].value, opts);
  return {content:r.text,flags:64,allowed_mentions:{parse:[]}};
}

export async function telegramCommand(update, botUsername, opts) {
  const m=update?.message;
  if (!m || !['group','supergroup'].includes(m.chat?.type) || m.from?.is_bot ||
      m.entities?.[0]?.type!=='bot_command' || m.entities[0].offset!==0 ||
      typeof m.text!=='string'|| !Number.isSafeInteger(m.chat.id)||!Number.isSafeInteger(m.message_id)) return null;
  const command=m.text.slice(0,m.entities[0].length);
  if (command!=='/verify@'+botUsername) return null; // explicit bot mention only
  const r=await runVerify(m.text.slice(command.length).trim(), opts);
  return {method:'sendMessage',chat_id:m.chat.id,text:r.text,reply_parameters:{message_id:m.message_id},link_preview_options:{is_disabled:true}};
}