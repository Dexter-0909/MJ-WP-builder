#!/usr/bin/env node

// Root entry alias. Upstream shipped this as a symlink to harness/cli.mjs;
// a real file keeps the alias working after Windows ZIP extraction, where
// symlinks are frequently materialised as plain text files. Importing this
// module stays side-effect free; only direct execution runs the CLI.
import {existsSync, realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {main} from './harness/cli.mjs';

export {main};

if (process.argv[1] && existsSync(process.argv[1])
    && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await main();
}
