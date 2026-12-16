import {pathToFileURL} from 'node:url';
const demo=[{"title":"Verify Live State Quickstart","url":"https://github.com/creatordeskai-prog/verify-live-state","tags":"release proof verification MCP n8n setup deployment"},{"title":"GitHub Actions verification gate","url":"https://github.com/marketplace/actions/verify-live-state","tags":"deploy deployment release SHA GitHub Actions public URL"},{"title":"Reproduce the live pass/fail check","url":"https://github.com/creatordeskai-prog/verify-live-state#reproduce-the-live-check-without-paying","tags":"HTTP 200 expected text release evidence smoke test"},{"title":"Verify Live State product guide","url":"https://creatordeskai.com/verify-live-state/","tags":"Claude Cursor n8n MCP prepaid configuration"},{"title":"Fix Your AI setup","url":"https://creatordeskai.com/fix-your-ai/","tags":"ChatGPT connector installation everyday workflow"},{"title":"Find drift before a payment (dry run)","url":"https://github.com/creatordeskai-prog/verify-live-state/blob/main/examples/n8n/pre-action-drift-before-x402-payment.json","tags":"manifest fingerprint canonical SHA drift n8n checkout no payment"}];
const words=t=>[...new Set(t.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g)||[])];
const stop=new Set('a an the i in and on to for with how can do what my'.split(' '));
function catalog(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>100)throw new Error('Provide 1 to 100 catalog records');
 return rows.map(r=>{
  if(!r||typeof r!=='object'||typeof r.title!=='string'||!r.title.trim()||r.title.length>180||typeof r.url!=='string'||r.url.length>2048||Object.keys(r).some(k=>!['title','url','tags','excerpt'].includes(k)))throw new Error('Invalid catalog record');
  const {title,url,tags='',excerpt=''}=r,u=new URL(url);
  if(u.protocol!=='https:'||u.username||u.password||u.port||typeof tags!=='string'||tags.length>280||typeof excerpt!=='string'||excerpt.length>500)throw new Error('Invalid catalog record');
  return {title,url,tags,excerpt};
 });
}
export function search(query,limit=5,rows=demo){
 if(typeof query!=='string'||query.length>180||!Number.isInteger(limit)||limit<1||limit>5)throw new Error('Use a 1–180 character query and integer limit 1–5');
 const tokens=words(query).filter(x=>!stop.has(x)); if(!tokens.length)throw new Error('Provide at least one search term');
 const seen=new Set();
 const results=catalog(rows).map(({title,url,tags,excerpt})=>{
  const t=words(title), k=words(tags), e=words(excerpt);
  const matched=tokens.filter(x=>t.includes(x)||k.includes(x)||e.includes(x));
  return {title,url,matched,...(excerpt?{excerpt}:{}),score:matched.reduce((s,x)=>s+(t.includes(x)?3:k.includes(x)?2:1),0)};
 }).filter(x=>x.matched.length>=Math.ceil(tokens.length/2)).sort((a,b)=>b.score-a.score||(a.url<b.url?-1:a.url>b.url?1:0)).filter(x=>{if(seen.has(x.url))return false;seen.add(x.url);return true}).slice(0,limit).map(({score,...x})=>x);
 return {scope:rows===demo?'demo_creator_desk_docs':'caller_supplied_catalog',status:results.length?'matched':'no_match',live_verified:false,results};
}
async function fromStdin(){let size=0;const chunks=[];for await (const chunk of process.stdin){size+=chunk.length;if(size>128*1024)throw new Error('Catalog exceeds 128 KiB');chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
if(process.argv[1] && (process.argv[1]==='-'||import.meta.url===pathToFileURL(process.argv[1]).href)){
 try{
  const [q,max,flag,...rest]=process.argv.slice(2); if(!q||rest.length||(flag!==undefined&&flag!=='--catalog-stdin'))throw new Error('Usage: node search.mjs "query" [limit] [--catalog-stdin]');
  // In stdin-source mode, stdin contains JavaScript, not a catalog.
  const rows=flag?await fromStdin():demo; const out=search(q,max===undefined?5:Number(max),rows);
  console.log(JSON.stringify(out,null,2)); if(out.status==='no_match')process.exitCode=2;
 }catch(e){console.error(e.message);process.exitCode=1;}
}