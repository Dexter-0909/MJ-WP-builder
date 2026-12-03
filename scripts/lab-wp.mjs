import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import { z } from 'zod';
import {loadProject} from '../harness/lib/config.mjs';
const args = process.argv.slice(2);
const index = args.indexOf('--project');
let file = resolve('.lab/artifacts/connection.json');
if (index >= 0) {
  if (!args[index + 1]) throw new Error('--project requires a customer directory');
  const root = resolve(args[index + 1]);
  if (loadProject(root).mode === 'external') throw new Error('Local preview client requires a source project');
  file = resolve(root, '.wordpress-builder/local/artifacts/connection.json');
  args.splice(index, 2);
}
const connection = z.object({ site: z.string().url(), username: z.string().min(1), password: z.string().min(1) }).parse(JSON.parse(await readFile(file, 'utf8')));
const url = new URL(connection.site);
if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname) || url.username || url.password) throw new Error('Local preview client requires a loopback HTTP site');
const runtime = fileURLToPath(new URL('../.agents/skills/MJ-WP-builder/scripts/wp.mjs', import.meta.url));
const child = spawn(process.execPath, [runtime, ...args], {
  stdio: 'inherit',
  env: { ...process.env, WP_URL: connection.site, WP_USERNAME: connection.username, WP_APP_PASSWORD: connection.password, WP_ALLOW_LOCAL_HTTP: '1' },
});
child.on('exit', code => { process.exitCode = code ?? 1; });
