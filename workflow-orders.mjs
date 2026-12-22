const halt='HALT_AND_RECHECK';
const maxRows=100, maxChars=12000;
const id=/^[A-Z0-9-]{1,32}$/;
const money=/^(?:0|[1-9][0-9]{0,11})\.[0-9]{2}$/;
const totalMoney=/^(?:0|[1-9][0-9]{0,13})\.[0-9]{2}$/;
const exact=(re,x)=>typeof x==='string'&&re.exec(x)?.[0]===x;
const cents=x=>BigInt(x.replace('.',''));
const totalText=x=>(x/100n).toString()+'.'+(x%100n).toString().padStart(2,'0');
const keys=['orderIds','rowCount','currency','total'];
export function validateOrderFixture(options){
 const csv=options?.csv,ids=Array.isArray(options?.orderIds)?Array.from(options.orderIds):[];
 if(options?.syntheticFixture!==true||typeof csv!=='string'||csv.length>maxChars||!ids.length||ids.length>maxRows||!ids.every(x=>exact(id,x))||new Set(ids).size!==ids.length||options.rowCount!==ids.length||options.currency!=='USD'||!exact(totalMoney,options.total))throw Error('Invalid order fixture checklist');
 const expected=Object.freeze({orderIds:ids.sort().join(','),rowCount:ids.length,currency:'USD',total:options.total});
 return Object.freeze({csv,syntheticFixture:true,expected});
}
export function observeOrderFixture(target){
 const stop=reason=>Object.freeze({...Object.fromEntries(keys.map(k=>[k,halt])),provenance:'synthetic-order-csv',reason});
 try {
  const lines=target.csv.replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');
  if(lines.shift()!=='order_id,currency,amount'||!lines.length||lines.length>maxRows)return stop('UNSUPPORTED_CSV');
  const seen=new Set();let amount=0n;
  for(const line of lines){const cols=line.split(',');if(cols.length!==3)return stop('UNSUPPORTED_CSV');const [key,cur,value]=cols;
   if(!exact(id,key)||!exact(money,value))return stop('UNSUPPORTED_CSV');
   if(seen.has(key))return stop('DUPLICATE_ORDER');
   if(cur!=='USD')return stop('WRONG_OR_UNSUPPORTED_CURRENCY');
   seen.add(key);amount+=cents(value);
  }
  const observed={orderIds:[...seen].sort().join(','),rowCount:seen.size,currency:'USD',total:totalText(amount)};
  return Object.freeze({...Object.fromEntries(keys.map(k=>[k,observed[k]===target.expected[k]?'PASS':'FAIL'])),provenance:'synthetic-order-csv'});
 }catch{return stop('SOURCE_UNAVAILABLE');}
}
