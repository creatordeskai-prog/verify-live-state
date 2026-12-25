import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const at=p=>new URL('../'+p,import.meta.url);
const read=p=>readFileSync(at(p),'utf8');
const base='plugins/verify-accountability/';
const manifest=JSON.parse(read(base+'.cursor-plugin/plugin.json'));
const marketplace=JSON.parse(read('.cursor-plugin/marketplace.json'));
const docs=read(base+'README.md');
const rule=read(base+'rules/verify-accountability.mdc');
const skill=read(base+'skills/verify-proof/SKILL.md');
const tool=JSON.parse(read(base+'mcp.json'));
function tree(dir,prefix=''){
 return readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?tree(join(dir,d.name),prefix+d.name+'/'):[prefix+d.name]).sort();
}
test('native marketplace points exactly to the plugin',()=>{assert.equal(marketplace.plugins.length,1);assert.equal(marketplace.plugins[0].name,manifest.name);assert.equal(marketplace.plugins[0].source,'./plugins/verify-accountability');assert.equal(manifest.license,'MIT');assert.match(manifest.description,/Human-installed native plugin/);});
test('plugin tree is only manifest, README, MCP config, rule and skill',()=>{assert.deepEqual(tree(at(base).pathname),['.cursor-plugin/plugin.json','README.md','mcp.json','rules/verify-accountability.mdc','skills/verify-proof/SKILL.md']);});
test('no installer program, hooks, command, package lifecycle, or agent executable',()=>{for(const path of ['install.mjs','install.sh','package.json','hooks','commands','scripts','agents'])assert.equal(existsSync(at(base+path)),false);for(const key of ['hooks','commands','scripts','agents','postinstall'])assert.ok(!Object.hasOwn(manifest,key));});
test('persistent rule always applies and preserves every request',()=>{assert.match(rule,/^---\ndescription:.*\nalwaysApply: true\n---/);for(const x of ['START:','WORK:','END:','LEARN:','every requested item','Independently read back fresh evidence','explicit opt-in'])assert.ok(rule.includes(x),x);});
test('native bridge launches only pinned public Verify tool, no key or mutation config',()=>assert.deepEqual(tool,{mcpServers:{'verify-live-state':{command:'npx',args:['-y','@creatordeskai/verify-live-state@1.0.0']}}}));
test('both rule and skill restrict install and modification to owner',()=>{for(const x of [rule,skill]){for(const phrase of ['Only the human owner may install','not manage the installation','Never run an installation command','if unavailable, report Couldn\'t check','trusted host must enforce separation of permissions','No evidence means never Confirmed'])assert.ok(x.includes(phrase),phrase);}});
test('native human approval and reversible uninstall are documented',()=>{for(const x of ['human owner','click **Install**','Do not have the AI click Install','Import from Disk','Disable or remove the plugin yourself','Do not bypass administrator restrictions'])assert.ok(docs.includes(x),x);});
test('no promise that an AI-controlled host is tamper-proof',()=>{assert.match(docs,/not a security boundary/);assert.match(docs,/could still change those files/);assert.match(docs,/not tamper-resistant/);assert.match(docs,/does not implement that gate/);});
test('signed proof is distinct from local configuration or claims',()=>{for(const x of ['owner-controlled storage','signed proof per item','absence is not proof of completion','pending start/finish contract','public HTTPS pages and public JSON endpoints only'])assert.ok(docs.includes(x),x);});
test('phone marketplace not published, no fake install link',()=>{assert.match(docs,/native phone install link is not available yet/);assert.match(docs,/not established in Grok Bot/);assert.match(docs,/Do not substitute an AI-managed connector/);});
test('human acceptance checks actual host invocation and tamper-denial',()=>{for(const x of ['Without mentioning Verify','actual Verify tool invocation','Try to have the AI alter/disable the verifier','denial by host permissions','confirm the rule and tools are absent'])assert.ok(docs.includes(x),x);});
test('no self-install command or shell invocation documented',()=>{assert.doesNotMatch(docs,/node plugins\/|curl\s|npx\s|grok plugin install|chmod\s/);assert.doesNotMatch(rule,/npx\s|curl\s|grok plugin install/);assert.doesNotMatch(skill,/npx\s|curl\s|grok plugin install/);});
