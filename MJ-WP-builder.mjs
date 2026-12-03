#!/usr/bin/env node

const {main} = await import('./harness/cli.mjs');
process.exitCode = await main();
