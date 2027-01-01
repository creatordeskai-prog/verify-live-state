import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
const source=readFileSync(new URL('../src/verify.tsx',import.meta.url),'utf8');
const icon=readFileSync(new URL('../assets/command-icon.png',import.meta.url));
test('Raycast project has one deliberate view command, never background command',()=>{
 assert.equal(pkg.name,'verify-live-state');
 assert.equal(pkg.commands.length,1);
 assert.equal(pkg.commands[0].name,'verify');
 assert.equal(pkg.commands[0].mode,'view');
 assert(!('interval' in pkg.commands[0]));
 assert(!('preferences' in pkg));
 assert.match(source,/v\.confirmed/);
 assert.match(source,/defaultValue=\{false\}/);
 assert.match(source,/inFlight\.current/);
 assert.equal((source.match(/await execute\(v\)/g)||[]).length,1);
 assert.match(source,/Action\.SubmitForm/);
 assert.doesNotMatch(source,/useEffect|setInterval|setTimeout/);
});
test('manifest references valid PNG header and square icon',()=>{
 assert.equal(pkg.icon,'command-icon.png');
 assert.equal(icon.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(icon.subarray(12,16).toString('ascii'),'IHDR');
 assert.equal(icon.readUInt32BE(16),512);
 assert.equal(icon.readUInt32BE(20),512);
});
