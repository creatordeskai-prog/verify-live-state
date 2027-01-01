export type Values = {url:string;mode:"text"|"json";pointer?:string;expected:string};
export type Reply = {verdict:string;message:string;receipt?:string;time?:string;checks?:{type:string;status:string}[]};
export function makeRequest(values:Values):{target_url:string;phase:string;checks:unknown[]};
export function execute(values:Values,options?:{fetchImpl?:typeof fetch;timeoutMs?:number}):Promise<Reply>;