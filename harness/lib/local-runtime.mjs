import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {rootCertificates} from 'node:tls';
import {createRequire} from 'node:module';
import {dirname, join} from 'node:path';
import {loadNodeRuntime, createNodeFsMountHandler} from '@php-wasm/node';
import {Semaphore} from '@php-wasm/util';
import {bootRequestHandler, bootWordPress, resolveWordPressRelease} from '@wp-playground/wordpress';
import {compileBlueprintV1} from '@wp-playground/blueprints';

export function localMaxInputVars(value = '5000') {
  if (!/^\d+$/.test(String(value)) || Number(value) < 1000 || Number(value) > 100000) {
    throw new Error('--max-input-vars must be an integer from 1000 to 100000');
  }
  return Number(value);
}

/** HTTP paths only: PHP and CLI must retain access to their private mounts. */
export function isPrivateLocalPath(target) {
  if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//')) return true;
  let path = target;
  // The pinned Playground handler decodes twice, with URL parsing between them.
  // Inspect before normalization so encoded '..' cannot escape /wordpress.
  // After the final decode, %, ? and # may be literal filename characters.
  for (let depth = 0; depth <= 2; depth++) {
    if (depth < 2) path = path.split(/[?#]/, 1)[0];
    if (path.includes('\\') || [...path].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return true;
    const parts = path.toLowerCase().split('/').filter(Boolean);
    if (parts.some(part => part === '.' || part === '..')) return true;
    // First resolve encoded URL delimiters. A private-looking query value is
    // not a private file; traversal still must be refused before this parsing.
    if (depth > 0) {
      if (parts.some(part => part.startsWith('.') && part !== '.well-known')) return true;
      if (parts.some((part, index) => part === 'wp-content' && parts[index + 1] === 'database')) return true;
      if (parts.some(part => /^(?:wp-config\.php(?:[.~].*)?|debug\.log|error_log)$/.test(part))) return true;
      if (parts[0] === 'artifacts' || parts[0] === 'wordpress-builder-private') return true;
    }
    if (depth === 2) return false;
    try { path = decodeURIComponent(path); } catch { return true; }
  }
  return true;
}

/** The existing loopback HTTP adapter; never expose PHP's private filesystem. */
export function createLocalPreviewServer(handler) {
  // The mounted PHP/SQLite instance is shared. Queue HTTP work with the
  // upstream primitive instead of asking the single-instance manager to fork.
  const requests = new Semaphore({concurrency:1, timeout:30000});
  return createServer(async (request, response) => {
    if (isPrivateLocalPath(request.url ?? '/')) {
      response.writeHead(404, {'content-type':'text/plain; charset=utf-8', 'cache-control':'no-store'});
      response.end('Not found');
      request.resume();
      return;
    }
    try {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const headers = Object.fromEntries(Object.entries(request.headers).map(([key, value]) => [key, Array.isArray(value) ? value.join(', ') : value ?? '']));
      const result = await requests.run(() => response.destroyed ? null : handler.request({url:request.url ?? '/', method:request.method, headers, body:chunks.length ? Buffer.concat(chunks) : undefined}));
      if (!result || response.destroyed) return;
      for (const [key, value] of Object.entries(result.headers)) response.setHeader(key, value);
      response.writeHead(result.httpStatusCode);
      response.end(result.bytes);
      if (result.errors) console.error(result.errors);
    } catch (error) {
      console.error(error);
      if (response.destroyed) return;
      response.writeHead(500);
      response.end('Local preview request failed');
    }
  });
}

/** INI_PERDIR settings must be present before PHP handles its first request. */
export async function bootLocalPhp({phpVersion, siteUrl, maxInputVars, onPHPInstanceCreated}) {
  return bootRequestHandler({
    // Keep the upstream HTTP runtime identity (wasm). Marking browser requests
    // as CLI makes plugins such as LiteSpeed synchronously call this same server.
    siteUrl, phpVersion, documentRoot:'/wordpress', maxPhpInstances:1, cookieStore:false,
    createPhpRuntime:() => loadNodeRuntime(phpVersion, {extensions:['intl'], emscriptenOptions:{processId:process.pid}}),
    phpIniEntries:{max_input_vars:String(localMaxInputVars(maxInputVars)), 'openssl.cafile':'/internal/shared/ca-bundle.crt', 'curl.cainfo':'/internal/shared/ca-bundle.crt', allow_url_fopen:'1', disable_functions:''},
    createFiles:{'/internal/shared/ca-bundle.crt':rootCertificates.join('\n')},
    constants:{AUTOMATIC_UPDATER_DISABLED:true, DISABLE_WP_CRON:true},
    onPHPInstanceCreated,
  });
}

/** Resolve the core once so the download and installed-version check use the same release. */
export async function resolveLocalWordPressRelease(requested) {
  const release = await resolveWordPressRelease(requested);
  if (!/^\d+\.\d+(?:\.\d+)?$/.test(release.version)) {
    throw new Error('Could not resolve a stable WordPress release for ' + requested);
  }
  return release;
}

/** Keep Playground's boot, mounts and Blueprint APIs; publish HTTP only after initialization. */
export async function startLocalRuntime({release, port, installed, blueprint, mounts, maxInputVars}) {
  const siteUrl = `http://127.0.0.1:${port}`;
  const compiled = await compileBlueprintV1(blueprint);
  const phpVersion = compiled.versions.php;
  const handler = await bootLocalPhp({phpVersion, siteUrl, maxInputVars,
    onPHPInstanceCreated:async php => {
      for (const {hostPath, vfsPath} of mounts) {
        php.mkdir(vfsPath);
        await php.mount(vfsPath, createNodeFsMountHandler(hostPath));
      }
    }});
  let server;
  try {
    let wordPressZip;
    if (!installed) {
      const response = await fetch(release.releaseUrl, {signal:globalThis.AbortSignal.timeout(120000)});
      if (!response.ok) throw new Error(`WordPress download failed: HTTP ${response.status}`);
      wordPressZip = new globalThis.File([await response.arrayBuffer()], 'wordpress.zip');
    }
    const require = createRequire(import.meta.url);
    const sqlite = join(dirname(require.resolve('@wp-playground/cli/package.json')), 'sqlite-database-integration.zip');
    await bootWordPress(handler, {siteUrl, phpVersion, wordPressZip,
      sqliteIntegrationPluginZip:new globalThis.File([await readFile(sqlite)], 'sqlite-database-integration.zip'),
      wordpressInstallMode:installed ? 'do-not-attempt-installing' : 'download-and-install'});
    await compiled.run(await handler.getPrimaryPhp());
    server = createLocalPreviewServer(handler);
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
    return {server, handler, async dispose() {
      await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
      await handler[Symbol.asyncDispose]();
    }};
  } catch (error) {
    server?.close();
    await handler[Symbol.asyncDispose]();
    throw error;
  }
}
