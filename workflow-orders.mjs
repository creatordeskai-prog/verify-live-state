const halt='HALT_AND_RECHECK';
const maxRows=100, maxChars=12000;
const id=/^[A-Z0-9-]{1,32}$/;
const money=/^(?:0|[1-9][0-9]{0,11})\.[0-9]{2}$/;
const totalMoney=/^(?:0|[1-9][0-9]{0,13})\.[0-9]{2}$/;
const exact=(re,x)=>typeof x==='string'&&re.exec(x)?.[0]===x;
const cents=x=>BigInt(x.replace('.',''));
const totalText=x=>(x/100n).toString()+'.'+(x%100n).toString().padStart(2,'0');

export function validateOrderFixture(options){
 const csv=options?.csv,ids=Array.isArray(options?.orderIds)?Array.from(options.orderIds):[];
 if(options?.syntheticFixture!==true||typeof csv!=='string'||csv.length>maxChars||!ids.length||ids.length>maxRows||!ids.every(x=>exact(id,x))||new Set(ids).size!==ids.length||options.rowCount!==ids.length||options.currency!=='USD'||!exact(totalMoney,options.total))throw Error('Invalid order fixture checklist');
 const sortedIds=ids.sort();
 const values={orderIds:sortedIds.join(','),rowCount:ids.length,currency:'USD',total:options.total};
 if(Object.hasOwn(options,'orderAmounts')){
  const entries=Array.isArray(options.orderAmounts)?Array.from(options.orderAmounts):[];
  const amounts=new Map();let sum=0n;
  for(const entry of entries){
   if(typeof entry!=='string')throw Error('Invalid order amount checklist');
   const cols=entry.split('=');if(cols.length!==2)throw Error('Invalid order amount checklist');
   const [key,value]=cols;
   if(!exact(id,key)||!exact(money,value)||amounts.has(key))throw Error('Invalid order amount checklist');
   amounts.set(key,value);sum+=cents(value);
  }
  if(amounts.size!==sortedIds.length||!sortedIds.every(key=>amounts.has(key))||totalText(sum)!==options.total)
   throw Error('Incomplete or inconsistent order amount checklist');
  values.orderAmounts=sortedIds.map(key=>key+'='+amounts.get(key)).join(',');
 }
 const expected=Object.freeze(values);
 return Object.freeze({csv,syntheticFixture:true,expected});
}
export function observeOrderFixture(target){
 const keys=Object.keys(target.expected);
 const stop=reason=>Object.freeze({...Object.fromEntries(keys.map(k=>[k,halt])),provenance:'synthetic-order-csv',reason});
 try {
  const lines=target.csv.replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');
  if(lines.shift()!=='order_id,currency,amount'||!lines.length||lines.length>maxRows)return stop('UNSUPPORTED_CSV');
  const seen=new Set(), amounts=new Map();let amount=0n;
  for(const line of lines){const cols=line.split(',');if(cols.length!==3)return stop('UNSUPPORTED_CSV');const [key,cur,value]=cols;
   if(!exact(id,key)||!exact(money,value))return stop('UNSUPPORTED_CSV');
   if(seen.has(key))return stop('DUPLICATE_ORDER');
   if(cur!=='USD')return stop('WRONG_OR_UNSUPPORTED_CURRENCY');
   seen.add(key);amounts.set(key,value);amount+=cents(value);
  }
  const sortedIds=[...seen].sort();
  const observed={orderIds:sortedIds.join(','),rowCount:seen.size,currency:'USD',total:totalText(amount),orderAmounts:sortedIds.map(key=>key+'='+amounts.get(key)).join(',')};
  return Object.freeze({...Object.fromEntries(keys.map(k=>[k,observed[k]===target.expected[k]?'PASS':'FAIL'])),provenance:'synthetic-order-csv'});
 }catch{return stop('SOURCE_UNAVAILABLE');}
}
