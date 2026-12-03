import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
await build({ entryPoints: ['src/cli.ts'], outfile: '.agents/skills/MJ-WP-builder/scripts/wp.mjs', bundle: true, platform: 'node', target: 'node22', format: 'esm' });
const licenses = await Promise.all(['zod', 'csv-parse', 'parse5', 'entities', '@php-wasm/util'].map(async name => `## ${name}\n\n${await readFile(`node_modules/${name}/LICENSE`, 'utf8')}`));
const sourceNotice = await readFile('THIRD_PARTY_NOTICES.md', 'utf8');
await writeFile('.agents/skills/MJ-WP-builder/THIRD_PARTY_LICENSES.md', sourceNotice + '\n\n# Bundled runtime dependencies\n\n' + licenses.join('\n\n'));
