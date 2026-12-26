#!/usr/bin/env node
if (process.argv[2] === 'workflow') {
  const {runWorkflow} = await import('./workflow.mjs');
  process.exitCode = await runWorkflow(process.argv.slice(3));
} else {
  await import('./bridge.mjs');
}
