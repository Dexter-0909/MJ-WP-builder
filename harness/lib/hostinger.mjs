import {chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {dirname, join, relative, resolve} from 'node:path';
import {recordNewInstallationIndexing} from './indexing.mjs';
import {operationError} from './operation-errors.mjs';

function providerDiagnostic(error) {
  const chain = [];
  for (let current = error; current && chain.length < 4 && !chain.includes(current); current = current.cause) chain.push(current);
  for (const item of chain) {
    for (const output of [item.stdout, item.stderr]) {
      // Check bytes before decoding; never search arbitrary logs or truncated JSON.
      if (!(typeof output === 'string' || Buffer.isBuffer(output)) || output.length > 65536
        || Buffer.byteLength(output) > 65536) continue;
      let body;
      try {body = JSON.parse(Buffer.isBuffer(output) ? output.toString('utf8') : output);} catch {continue;}
      if (!body || typeof body !== 'object' || Array.isArray(body)) continue;
      const provider = {};
      const prefix = typeof body.message === 'string' && /^\[(Hosting):([0-9]{1,6})\](?:\s|$)/.exec(body.message);
      if (prefix) {
        provider.service = prefix[1];
        provider.code = prefix[2];
        // 9999 is a generic provider code. Only the observed explicit sentence identifies quota.
        if (body.message.startsWith(`${prefix[0]}You have reached 95% of your quota limit.`)) provider.reason = 'quota-limit';
      }
      if (typeof body.correlation_id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.correlation_id)) {
        provider.correlationId = body.correlation_id.toLowerCase();
      }
      // Return fields from one body only; unrelated stdout/stderr must not be combined.
      if (Object.keys(provider).length) return provider;
    }
  }
  return undefined;
}

function jsonOutput(execFile, args, options = {}) {
  try {
    return JSON.parse(execFile('hostinger', [...args, '--format', 'json'], {
      encoding: 'utf8',
      timeout: 60000,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
      ...options,
    }));
  } catch (error) {
    const diagnostic = operationError(error);
    // Parsing errors can echo response data too; expose only bounded metadata.
    delete diagnostic.message;
    const provider = providerDiagnostic(error);
    if (provider) diagnostic.provider = provider;
    const details = [diagnostic.category, diagnostic.code, diagnostic.exitStatus != null ? 'exit ' + diagnostic.exitStatus : null,
      diagnostic.signal, diagnostic.outcomeUnknown ? 'outcome unknown' : null,
      provider?.service ? `${provider.service}:${provider.code}` : null, provider?.reason,
      provider?.correlationId ? `correlation ${provider.correlationId}` : null].filter(Boolean).join(', ');
    throw Object.assign(new Error(`Hostinger ${args.slice(0, 3).join(' ')} failed (${details})`), {
      diagnostic, outcomeUnknown: diagnostic.outcomeUnknown,
    });
  }
}

function installationRows(payload) {
  const rows = Array.isArray(payload) ? payload : payload?.data;
  if (!Array.isArray(rows)) throw new Error('Unexpected Hostinger installations list response');
  return rows;
}

function installationError(installation) {
  return installation?.validationError || installation?.validation_error || 'Hostinger reports an invalid WordPress installation';
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export function normalizeDomain(value) {
  const domain = String(value || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(domain) || domain.includes('..')) {
    throw new Error(`Invalid Hostinger domain: ${value}`);
  }
  return domain;
}

export function commandValue(args, name, fallback = undefined) {
  const index = args.indexOf(name);
  return index >= 0 && index + 1 < args.length ? args[index + 1] : fallback;
}

export function listHostingerWebsites(execFile) {
  const websites = [], seen = new Set();
  let total, perPage;
  const incomplete = reason => new Error(`Hostinger website list is incomplete (${reason}); inspect the account before provisioning or SSH discovery`);
  for (let page = 1; page <= 100; page += 1) {
    let payload;
    try {
      payload = jsonOutput(execFile, ['hosting', 'websites', 'list', '--page', String(page), '--per-page', '100']);
    } catch (error) {
      throw Object.assign(new Error(`Hostinger website list is incomplete (page ${page} failed): ${error.message}`), {
        diagnostic: error.diagnostic, outcomeUnknown: error.outcomeUnknown,
      });
    }
    const meta = payload?.meta;
    if (!Array.isArray(payload?.data) || !Number.isSafeInteger(meta?.current_page) || meta.current_page !== page
      || !Number.isSafeInteger(meta?.total) || meta.total < 0 || !Number.isSafeInteger(meta?.per_page) || meta.per_page < 1) {
      throw incomplete('invalid pagination metadata');
    }
    if (page === 1) {total = meta.total; perPage = meta.per_page;}
    if (meta.total !== total || meta.per_page !== perPage) throw incomplete('pagination changed');
    if (payload.data.length !== Math.min(perPage, total - websites.length)) throw incomplete('unexpected page length');
    for (const row of payload.data) {
      if (!row || typeof row !== 'object' || Array.isArray(row) || !(row.domain === null || typeof row.domain === 'string')
        || !(row.username == null || typeof row.username === 'string')
        || !(row.order_id === undefined || Number.isSafeInteger(row.order_id) && row.order_id > 0)) {
        throw incomplete('invalid website record');
      }
      // A domain is not a global ID, and null-domain websites are legitimate records.
      // Detect repeated identifiable hosting records without conflating different owners/platforms.
      if (row.domain?.trim() && row.username?.trim() && row.order_id) {
        const identity = JSON.stringify([row.domain.trim().toLowerCase(), row.username, row.order_id,
          row.client_id ?? null, row.website_type ?? null, row.vhost_type ?? null, row.root_directory ?? null, row.horizons_uuid ?? null]);
        if (seen.has(identity)) throw incomplete('repeated website record');
        seen.add(identity);
      }
      websites.push(row);
    }
    if (websites.length === total) return websites;
  }
  throw incomplete('page limit exceeded');
}

function provisionWebsite(rows, domain, order, user) {
  const matches = rows.filter(row => typeof row.domain === 'string' && row.domain.trim().toLowerCase() === domain);
  if (!matches.length) return undefined;
  let candidates = matches.filter(row => row.order_id === order);
  if (!candidates.length) {
    if (matches.some(row => row.order_id === undefined)) throw new Error(`Cannot confirm the hosting order of Hostinger website ${domain}`);
    const orders = [...new Set(matches.map(row => row.order_id))].slice(0, 4).join(', ');
    throw new Error(`Hostinger website ${domain} belongs to order ${orders}, not requested order ${order}`);
  }
  if (user) candidates = candidates.filter(row => row.username === user);
  if (candidates.length !== 1) throw new Error(`Hostinger website ${domain} has ambiguous or mismatched hosting ownership; verify the requested order/user`);
  return candidates[0];
}

function persistDomain(projectRoot, domain) {
  const path = join(projectRoot, 'project.json');
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  if (raw.domain === domain) return;
  raw.domain = domain;
  writeFileSync(path, JSON.stringify(raw, null, 2) + '\n');
}

export function updateProvisionedProject(projectRoot, {
  domain,
  hostingerUser,
  order,
  sshHost,
  sshPort,
  sshUser,
  sshKeyPath,
} = {}) {
  const root = resolve(projectRoot);
  const path = join(root, 'project.json');
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  raw.domain = normalizeDomain(domain);
  raw.hostinger = {...raw.hostinger, user: hostingerUser};
  if (order) raw.hostinger.order = Number(order);
  const wpPath = `/home/${hostingerUser}/domains/${raw.domain}/public_html`;
  const ssh = {
    ...(raw.ssh || {}),
    host: sshHost || raw.ssh?.host,
    port: sshPort || raw.ssh?.port || '65002',
    user: sshUser || raw.ssh?.user || hostingerUser,
    keyPath: sshKeyPath || raw.ssh?.keyPath,
    wpPath,
  };
  // New Starter projects derive the account SSH host and key in ssh setup. Do not persist a
  // partial SSH object here: project validation rejects empty host/key fields before setup runs.
  if (ssh.host && ssh.user && ssh.keyPath) raw.ssh = ssh;
  else delete raw.ssh;
  writeFileSync(path, JSON.stringify(raw, null, 2) + '\n');
  return raw;
}

export async function provisionHostinger(projectRoot, project, args = [], {
  execFile,
  logger = () => {},
  attempts = 36,
  intervalMs = 5000,
} = {}) {
  if (!project.hostinger?.order && commandValue(args, '--order') === undefined) {
    throw new Error('Hostinger provisioning requires project.hostinger.order or --order <id>');
  }
  const order = Number(commandValue(args, '--order') ?? project.hostinger.order);
  let domain = commandValue(args, '--domain') || project.domain;
  if (!domain) {
    domain = jsonOutput(execFile, ['hosting', 'domains', 'generate-free-subdomain']).domain;
    logger(`  OK  generated free subdomain: ${domain}`);
  }
  domain = normalizeDomain(domain);
  // Persist before any remote mutation so a mid-provision failure leaves the target on disk.
  persistDomain(projectRoot, domain);

  const findWebsite = () => provisionWebsite(listHostingerWebsites(execFile), domain, order, project.hostinger?.user);
  let website = findWebsite();
  if (!website) {
    const createArgs = ['hosting', 'websites', 'create', '--order-id', String(order), '--domain', domain];
    const datacenter = commandValue(args, '--datacenter');
    if (datacenter) createArgs.push('--datacenter-code', datacenter);
    jsonOutput(execFile, createArgs);
    logger(`  OK  website creation accepted for ${domain}`);
  }

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    website = findWebsite();
    if (website) break;
    if (attempt === attempts) throw new Error(`Timed out waiting for Hostinger website ${domain}`);
    sleepSync(intervalMs);
  }
  logger(`  OK  website available (user ${website.username})`);

  if (website.order_id && Number(website.order_id) !== order) {
    throw new Error(`Hostinger website ${domain} belongs to order ${website.order_id}, not requested order ${order}`);
  }

  const hostingerUser = website.username || project.hostinger?.user;
  if (!hostingerUser) throw new Error('Hostinger did not return the hosting username');
  const installations = () => installationRows(jsonOutput(execFile, [
    'wordpress', 'installations', 'list', '--username', hostingerUser, '--domain', domain,
  ]));
  const targetInstallation = rows => rows.find(item => item.domain?.toLowerCase() === domain);
  let installation = targetInstallation(installations());
  let credentialsPath = '';
  const savedCredentialsPath = join(projectRoot, '.wordpress-builder', `hostinger-${domain}`, 'wordpress.json');
  let previouslyDeployed = false;
  try {
    previouslyDeployed = JSON.parse(readFileSync(join(projectRoot, '.deploy-state.json'), 'utf8')).domain === domain;
  } catch { /* No deployment marker for this project. */ }
  if (installation && (installation.is_valid === false || installation.valid === false)) {
    throw new Error(`Existing WordPress installation for ${domain} is invalid: ${installationError(installation)}`);
  }
  if (installation && !existsSync(savedCredentialsPath) && !previouslyDeployed) {
    throw new Error(`WordPress already exists at ${domain}, but this project has no provisioning or deployment record; use adopt for an existing site, or connect a verified source project without provision`);
  }
  if (!installation) {
    const indexing = recordNewInstallationIndexing(projectRoot, project, domain, hostingerUser);
    if (indexing?.existing && !existsSync(savedCredentialsPath)) throw new Error('Prior WordPress initialization is unresolved and credentials are missing; inspect before resubmitting installation');
    if (!indexing?.existing) {
      const adminUser = commandValue(args, '--admin-user') || project.hostinger?.adminUser || 'codexadmin';
      const adminEmail = commandValue(args, '--admin-email') || project.hostinger?.adminEmail || `admin@${domain}`;
      const password = process.env.WP_ADMIN_PASSWORD || randomBytes(21).toString('base64url');
      const credentials = {login: adminUser, password, email: adminEmail};
      // The installation job is asynchronous. Save the generated password before submitting it
      // so a timeout or interrupted polling run cannot strand the new site's admin credentials.
      credentialsPath = savedCredentialsPath;
      mkdirSync(dirname(credentialsPath), {recursive: true, mode: 0o700});
      writeFileSync(credentialsPath, JSON.stringify(credentials, null, 2), {mode: 0o600});
      chmodSync(credentialsPath, 0o600);
      jsonOutput(execFile, [
        'wordpress', 'installations', 'install', hostingerUser,
        '--domain', domain,
        '--site-title', project.title,
        '--language', 'en_US',
        '--auto-updates', 'minor',
        '--credentials', JSON.stringify(credentials),
      ]);
      logger('  OK  WordPress installation accepted');
    } else {
      credentialsPath = savedCredentialsPath;
      logger('  OK  resuming prior WordPress installation readback; keeping saved credentials');
    }

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      installation = targetInstallation(installations());
      if (installation && (installation.is_valid === false || installation.valid === false)) {
        throw new Error(`WordPress installation for ${domain} is invalid: ${installationError(installation)}`);
      }
      if (installation) break;
      if (attempt === attempts) throw new Error(`Timed out waiting for WordPress installation ${domain}`);
      sleepSync(intervalMs);
    }
    logger(`  OK  WordPress ready; admin credentials stored privately (${relative(projectRoot, credentialsPath)})`);
  } else {
    logger('  OK  WordPress installation already exists');
  }

  updateProvisionedProject(projectRoot, {
    domain,
    hostingerUser,
    order,
    sshHost: commandValue(args, '--ssh-host'),
    sshPort: commandValue(args, '--ssh-port'),
    sshUser: commandValue(args, '--ssh-user'),
    sshKeyPath: commandValue(args, '--ssh-key'),
  });
  logger('  OK  project.json updated');
  return {domain, hostingerUser, credentialsPath, website};
}
