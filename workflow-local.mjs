import {open} from 'node:fs/promises';
import {constants as C} from 'node:fs';
import {createHash} from 'node:crypto';
const maxBytes=65536, halt='HALT_AND_RECHECK';
export function validateFixtureTarget(options) {
 const path=options?.path, expectedSha256=options?.expectedSha256;
 const m=typeof path==='string'&&/^\/tmp\/(verify-local-[A-Za-z0-9_-]{1,64})\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})$/.exec(path);
 if(process.platform!=='linux'||typeof process.getuid!=='function'||options?.syntheticFixture!==true||!m||
    typeof expectedSha256!=='string'||!/^[a-f0-9]{64}$/.test(expectedSha256)||
    !C.O_NOFOLLOW||!C.O_DIRECTORY||!C.O_NONBLOCK)throw Error('Unsupported local fixture');
 return Object.freeze({path,expectedSha256,folder:m[1],name:m[2],syntheticFixture:true});
}
export async function observeLocalFile(target) {
 let tmp,dir,file;
 const unavailable=()=>Object.freeze({fileSha256:halt,provenance:'unavailable'});
 try {
  target=validateFixtureTarget(target);
  tmp=await open('/tmp',C.O_RDONLY|C.O_DIRECTORY|C.O_NOFOLLOW);
  dir=await open('/proc/self/fd/'+tmp.fd+'/'+target.folder,C.O_RDONLY|C.O_DIRECTORY|C.O_NOFOLLOW);
  const ds=await dir.stat({bigint:true}), uid=BigInt(process.getuid());
  if(!ds.isDirectory()||ds.uid!==uid||(ds.mode&511n)!==448n)return unavailable();
  file=await open('/proc/self/fd/'+dir.fd+'/'+target.name,C.O_RDONLY|C.O_NOFOLLOW|C.O_NONBLOCK);
  const before=await file.stat({bigint:true});
  if(!before.isFile()||before.uid!==uid||before.nlink!==1n||before.size>BigInt(maxBytes))return unavailable();
  const buffer=Buffer.alloc(maxBytes+1);let n=0;
  while(n<buffer.length){const {bytesRead}=await file.read(buffer,n,buffer.length-n,n);if(!bytesRead)break;n+=bytesRead;}
  if(n>maxBytes)return unavailable();
  const after=await file.stat({bigint:true});
  if(!after.isFile()||after.uid!==uid||after.nlink!==1n||after.size!==BigInt(n)||
     before.size!==after.size||before.dev!==after.dev||before.ino!==after.ino||
     before.mtimeNs!==after.mtimeNs||before.ctimeNs!==after.ctimeNs)return unavailable();
  const hash=createHash('sha256').update(buffer.subarray(0,n)).digest('hex');
  return Object.freeze({fileSha256:hash===target.expectedSha256?'PASS':'FAIL',provenance:'local-os-read',checkedAtUtc:new Date().toISOString()});
 } catch {return unavailable();}
 finally {for(const handle of [file,dir,tmp])if(handle)await handle.close().catch(()=>{});}
}
