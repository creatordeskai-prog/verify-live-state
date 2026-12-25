import { lstatSync, realpathSync, mkdirSync, readdirSync, readFileSync, copyFileSync, unlinkSync, rmdirSync, constants } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = 'verify-accountability';
const SOURCE = dirname(fileURLToPath(import.meta.url));
export const INSTALLED_FILES = Object.freeze([
  '.cursor-plugin/plugin.json',
  'mcp.json',
  'rules/verify-accountability.mdc',
  'skills/verify-proof/SKILL.md',
]);
const DIRS = Object.freeze(['.cursor-plugin','rules','skills','skills/verify-proof']);
function stat(path) {
  try { return lstatSync(path); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
function parent(home, create) {
  let p = realpathSync(home);
  if (!stat(p)?.isDirectory()) throw Error('Home directory unavailable');
  for (const part of ['.cursor','plugins','local']) {
    p = join(p, part);
    let s = stat(p);
    if (!s && create) { mkdirSync(p,{mode:0o700}); s=stat(p); }
    if (!s) return null;
    if (!s.isDirectory() || s.isSymbolicLink()) throw Error('Unsafe plugin directory; no changes made');
  }
  return p;
}
function walk(path, prefix='') {
  const files=[],dirs=[];
  for (const name of readdirSync(path)) {
    const full=join(path,name), relative=prefix?prefix+'/'+name:name, s=stat(full);
    if (!s || s.isSymbolicLink()) throw Error('Unexpected link or changed file');
    if (s.isDirectory()) { dirs.push(relative); const nested=walk(full,relative); files.push(...nested.files); dirs.push(...nested.dirs); }
    else if (s.isFile()) files.push(relative);
    else throw Error('Unexpected non-file');
  }
  return {files:files.sort(),dirs:dirs.sort()};
}
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function exact(dest) {
  const s=stat(dest);
  if (!s) return 'not installed';
  if (!s.isDirectory()||s.isSymbolicLink()) return 'modified or unmanaged';
  try {
    const actual=walk(dest);
    if (!same(actual.files,[...INSTALLED_FILES].sort())||!same(actual.dirs,[...DIRS].sort())) return 'modified or unmanaged';
    return INSTALLED_FILES.every(p=>readFileSync(join(dest,p)).equals(readFileSync(join(SOURCE,p))))
      ? 'files installed' : 'modified or unmanaged';
  } catch { return 'modified or unmanaged'; }
}
const output=(status,path)=>({status,path,hostVerified:false});
export function manage(action,home=homedir()) {
  if (!['install','remove','status'].includes(action)) throw Error('Use install, remove, or status');
  const base=parent(home,action==='install');
  if (!base) return output('not installed',null);
  const dest=join(base,NAME);
  const found=exact(dest);
  if (action==='status') return output(found,dest);
  if (action==='install') {
    if (found==='files installed') return output('already installed',dest);
    if (found!=='not installed') throw Error('Existing plugin differs; refusing to overwrite');
    // Exclusive directory creation: never replace an existing install. No network.
    mkdirSync(dest,{mode:0o700});
    try {
      for (const d of DIRS) mkdirSync(join(dest,d),{mode:0o700});
      for (const f of INSTALLED_FILES) copyFileSync(join(SOURCE,f),join(dest,f),constants.COPYFILE_EXCL);
      if (exact(dest)!=='files installed') throw Error('Install verification failed');
    } catch (e) {
      // Leave a partially created directory alone; do not delete unknown files.
      throw Error('Install incomplete; review the new plugin directory before retrying. '+e.message);
    }
    return output('files installed',dest);
  }
  if (found==='not installed') return output(found,dest);
  if (found!=='files installed') throw Error('Plugin differs; refusing to remove other files');
  // Delete only the four byte-matched plugin files and then the empty known folders.
  for (const f of INSTALLED_FILES) {
    const p=join(dest,f), st=stat(p);
    if (!st?.isFile()||st.isSymbolicLink()||!readFileSync(p).equals(readFileSync(join(SOURCE,f)))) throw Error('Plugin changed; remove interrupted safely');
    unlinkSync(p);
  }
  for (const d of [...DIRS].reverse()) rmdirSync(join(dest,d));
  rmdirSync(dest);
  return output('removed',dest);
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length!==3) throw Error('Use install, remove, or status');
    const result=manage(process.argv[2]);
    console.log(JSON.stringify(result));
    console.log('File status only. Reload Grok Build / Cursor and verify the rule and tools in Customize.');
  } catch (error) {
    console.error(error.message);
    process.exitCode=1;
  }
}
