#!/usr/bin/env node
const args = process.argv.slice(2);
const usage = 'Usage: verify-live-state [--help | --version | workflow ...]\n' +
  'With no arguments, start the MCP stdio bridge.\n';
if (args[0] === 'workflow') {
  const {runWorkflow} = await import('./workflow.mjs');
  process.exitCode = await runWorkflow(args.slice(1));
} else if (args.length === 0) {
  await import('./bridge.mjs');
} else if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
  process.stdout.write(usage);
} else if (args.length === 1 && ['--version', '-v'].includes(args[0])) {
  const {readFileSync} = await import('node:fs');
  const {version} = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  process.stdout.write(version + '\n');
} else {
  process.stderr.write(usage);
  process.exitCode = 2;
}
