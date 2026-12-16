import { pathToFileURL } from 'node:url';
export const origin = 'http://127.0.0.1:11434';
export const model = 'qwen2.5:3b';
export const limits = Object.freeze({promptBytes:8192,outputTokens:256,contextTokens:8192,responseBytes:65536,timeoutMs:30000});
export async function infer(prompt,{maxTokens=128,fetcher=fetch,timeoutMs=limits.timeoutMs}={}) {
 if(typeof prompt!=='string'||!prompt.trim()||Buffer.byteLength(prompt)>limits.promptBytes) throw new Error('invalid_prompt');
 if(!Number.isInteger(maxTokens)||maxTokens<1||maxTokens>limits.outputTokens) throw new Error('invalid_token_cap');
 const signal=AbortSignal.timeout(timeoutMs);
 const r=await fetcher(origin+'/api/generate',{method:'POST',redirect:'error',signal,headers:{'content-type':'application/json'},body:JSON.stringify({model,prompt,stream:false,options:{num_predict:maxTokens,num_ctx:limits.contextTokens},keep_alive:0})});
 if(r.status!==200 || !r.body) {await r.body?.cancel();throw new Error('local_inference_unavailable');}
 const reader=r.body.getReader(), chunks=[];let size=0;
 try {for(;;){const {value,done}=await reader.read(); if(done) break; size+=value.byteLength; if(size>limits.responseBytes){await reader.cancel();throw new Error('oversized_response');} chunks.push(value);}}
 finally {reader.releaseLock();}
 let v;try {v=JSON.parse(Buffer.concat(chunks).toString('utf8'));} catch {throw new Error('invalid_local_response');}
 if(v?.model!==model||v.done!==true||typeof v.response!=='string'||!v.response.trim()||!Number.isInteger(v.eval_count)||v.eval_count<1||v.eval_count>maxTokens||!['stop','length'].includes(v.done_reason)) throw new Error('invalid_local_response');
 return {model,text:v.response,output_tokens:v.eval_count,finish_reason:v.done_reason,billing:'local_no_provider_fee'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try {
  let size=0;const chunks=[];for await(const chunk of process.stdin){size+=chunk.length;if(size>limits.promptBytes)throw new Error('invalid_prompt');chunks.push(chunk);}
  const args=process.argv.slice(2);if(args.length>1)throw new Error('usage: pass prompt on stdin and optional output token cap');
  console.log(JSON.stringify(await infer(Buffer.concat(chunks).toString('utf8'),{maxTokens:args.length?Number(args[0]):128})));
 } catch(e){console.error(typeof e?.message==='string'&&/^(invalid_|oversized_|local_inference_|usage:)/.test(e.message)?e.message:'local_inference_unavailable');process.exitCode=1;}
}
