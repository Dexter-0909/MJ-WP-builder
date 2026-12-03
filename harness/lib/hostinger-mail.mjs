import {execFileSync} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {argValue} from './maintenance.mjs';

const apiOrigin = 'https://developers.hostinger.com';

function configScalar(contents, key) {
  const value = contents.match(new RegExp(`^${key}:\\s*(.*?)\\s*$`, 'm'))?.[1];
  if (!value) return '';
  if (value.startsWith('"')) return JSON.parse(value);
  if (value.startsWith("'")) return value.slice(1, -1).replaceAll("''", "'");
  return value.replace(/\s+#.*$/, '').trim();
}

/** Reads the same token selection as the CLI, after a CLI read has refreshed OAuth. */
export function hostingerMailToken({home = homedir(), env = process.env, platform = process.platform} = {}) {
  const config = join(home, '.hostinger.yaml');
  const contents = existsSync(config) ? readFileSync(config, 'utf8') : '';
  const origin = env.HOSTINGER_API_URL || env.HAPI_API_URL || configScalar(contents, 'api_url') || apiOrigin;
  if (origin.replace(/\/$/, '') !== apiOrigin) throw new Error('Email onboarding requires the official Hostinger API URL');
  const token = env.HOSTINGER_API_TOKEN || env.HAPI_API_TOKEN || configScalar(contents, 'api_token');
  if (token) return token;
  const base = platform === 'win32' ? env.APPDATA || join(home, 'AppData', 'Roaming') : join(home, '.config');
  try {
    const saved = JSON.parse(readFileSync(join(base, 'hostinger', 'api-cli', 'credentials.json'), 'utf8'));
    if (typeof saved.access_token === 'string' && saved.access_token && saved.expires_at > Date.now()) return saved.access_token;
  } catch { /* The official CLI owns login and refresh. */ }
  throw new Error('Hostinger CLI authorization is unavailable; run hostinger setup --connect, then retry');
}

/** Only mailbox creation needs a JSON body to keep its password out of process arguments. */
export function createHostingerMailClient({execFile = execFileSync, fetchImpl = fetch, getToken = hostingerMailToken} = {}) {
  const cli = args => {
    try {
      return JSON.parse(execFile('hostinger', [...args, '--format', 'json'], {
        encoding: 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
      }));
    } catch {
      throw new Error('Hostinger mail request failed; check CLI authorization and hPanel. A failed write is not automatically repeated.');
    }
  };
  const list = args => {
    const rows = [];
    for (let page = 1; page <= 100; page += 1) {
      const result = cli([...args, '--page', String(page), '--per-page', '100']);
      if (!Array.isArray(result?.data) || !Number.isInteger(result.meta?.total) || result.meta.total < 0
          || result.meta.current_page !== page) throw new Error('Hostinger mail inventory is incomplete; stop before changing mail settings');
      rows.push(...result.data);
      if (rows.length === result.meta.total) {
        if (new Set(rows.map(row => row.id)).size !== rows.length || rows.some(row => !row.id)) throw new Error('Hostinger mail inventory contains duplicate or missing IDs');
        return rows;
      }
      if (!result.data.length || rows.length > result.meta.total) break;
    }
    throw new Error('Hostinger mail inventory is incomplete; stop before changing mail settings');
  };
  return {
    orders: () => list(['mail', 'orders', 'list']),
    plan: orderId => cli(['mail', 'orders', 'plan', orderId]),
    mailboxes: orderId => list(['mail', 'mailboxes', 'list', orderId]),
    forwarders: orderId => list(['mail', 'forwarders', 'list', orderId]),
    createForwarder: (mailboxId, destination) => {
      getToken(); // Require the same official origin and authorization as the preceding inventory.
      return cli(['mail', 'forwarders', 'create', mailboxId, '--destination', destination, '--is-keep-copy-enabled']);
    },
    async createMailbox(orderId, localPart, password) {
      let response;
      try {
        response = await fetchImpl(`${apiOrigin}/api/mail/v1/orders/${encodeURIComponent(orderId)}/mailboxes`, {
          method: 'POST', redirect: 'error', signal: globalThis.AbortSignal.timeout(30000),
          headers: {'Authorization': `Bearer ${getToken()}`, 'Content-Type': 'application/json'},
          body: JSON.stringify({local_part: localPart, password}),
        });
      } catch {
        throw new Error('Hostinger mailbox creation outcome is unknown; read back the mailbox before any retry');
      }
      if (!response.ok) throw new Error(`Hostinger mailbox creation returned HTTP ${response.status}; inspect the saved intent and current mailbox before any retry`);
      return response.json();
    },
  };
}

export function emailRouteAddresses(args) {
  const mailbox = argValue(args, '--mailbox')?.trim().toLowerCase();
  const notifyTo = argValue(args, '--notify-to')?.trim();
  if (![mailbox, notifyTo].every(value => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))) {
    throw new Error('email-setup requires a valid --mailbox and --notify-to');
  }
  if (mailbox === notifyTo.toLowerCase()) throw new Error('Choose a different private inbox for --notify-to; forwarding a mailbox to itself is not supported');
  return {mailbox, notifyTo, domain: mailbox.split('@')[1], localPart: mailbox.split('@')[0]};
}

function privateRecord(root, mailbox) {
  const dir = join(root, '.wordpress-builder', 'email');
  const path = join(dir, `${createHash('sha256').update(mailbox).digest('hex').slice(0, 24)}.json`);
  let saved = existsSync(path);
  let record = saved ? JSON.parse(readFileSync(path, 'utf8')) : {};
  return {
    get data() { return record; },
    path,
    save(next) {
      const parent = join(root, '.wordpress-builder');
      mkdirSync(dir, {recursive: true, mode: 0o700});
      chmodSync(parent, 0o700);
      chmodSync(dir, 0o700);
      if (!existsSync(join(parent, '.gitignore'))) writeFileSync(join(parent, '.gitignore'), '*\n', {mode: 0o600, flag: 'wx'});
      writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`, {mode: 0o600, flag: saved ? 'w' : 'wx'});
      chmodSync(path, 0o600);
      record = next;
      saved = true;
    },
  };
}

function selectedOrder(orders, domain, orderId) {
  const candidates = orders.filter(order => order.status === 'active' && order.domain?.name?.toLowerCase() === domain
    && (!orderId || order.id === orderId));
  if (candidates.length > 1) throw new Error('Multiple active Hostinger Mail orders match this domain; choose the verified --mail-order <id>');
  return candidates[0];
}

function findMailbox(mailboxes, address) {
  const matches = mailboxes.filter(box => box.address?.toLowerCase() === address);
  if (matches.length > 1) throw new Error('Multiple mailbox records match the requested address; inspect hPanel before continuing');
  return matches[0];
}

function findForwarder(forwarders, mailboxId, destination) {
  if (forwarders.some(row => typeof row.mailbox?.id !== 'string' || typeof row.destination !== 'string')) {
    throw new Error('Hostinger forwarder inventory lacks source or destination identity; inspect hPanel before continuing');
  }
  const matches = forwarders.filter(row => row.mailbox?.id === mailboxId && row.destination?.toLowerCase() === destination.toLowerCase());
  if (matches.length > 1) throw new Error('Duplicate forwarding rules exist; review hPanel before continuing');
  return matches[0];
}

/** One Hostinger mailbox and one destination; existing passwords and other rules are preserved. */
export async function onboardHostingerMail(root, args, {client = createHostingerMailClient(), logger = () => {}} = {}) {
  const addresses = emailRouteAddresses(args);
  const {mailbox: address, notifyTo, domain, localPart} = addresses;
  const checkOnly = args.includes('--check');
  if (checkOnly && args.includes('--create-mailbox')) throw new Error('--check is read-only; omit --create-mailbox');
  const order = selectedOrder(await client.orders(), domain, argValue(args, '--mail-order'));
  if (!order) return {state: 'order-required', ...addresses};
  const plan = await client.plan(order.id);
  let mailboxes = await client.mailboxes(order.id);
  let mailbox = findMailbox(mailboxes, address);
  const stored = privateRecord(root, address);
  if (stored.data.orderId && stored.data.orderId !== order.id) throw new Error('Saved mailbox intent belongs to a different mail order; reconcile it before continuing');

  if (!mailbox && !checkOnly) {
    if (stored.data.creation) throw new Error(`Previous mailbox creation is unresolved; inspect ${stored.path} and hPanel. It will not be repeated.`);
    if (!args.includes('--create-mailbox')) return {state: 'mailbox-required', ...addresses, order, plan};
    if (!/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(localPart) || localPart.length > 64) throw new Error('Use a simple mailbox name starting and ending with a letter or digit');
    const capacity = Math.min(order.seats, plan.domain?.mailbox_quota);
    if (!Number.isFinite(capacity) || capacity <= mailboxes.length) throw new Error('No spare mailbox capacity was confirmed; review this order in hPanel before creating or purchasing anything');
    const password = `Aa9!${randomBytes(24).toString('base64url')}`;
    stored.save({orderId: order.id, address, password, creation: 'attempted', baselineIds: mailboxes.map(box => box.id), startedAt: new Date().toISOString()});
    const created = await client.createMailbox(order.id, localPart, password);
    stored.save({...stored.data, mailboxId: created.id, creation: 'accepted'});
    mailboxes = await client.mailboxes(order.id);
    mailbox = findMailbox(mailboxes, address);
    if (!mailbox || !created.id || mailbox.id !== created.id) throw new Error('New mailbox creation has not passed readback; keep the saved credentials and inspect hPanel before retrying');
    stored.save({...stored.data, creation: 'readback-confirmed'});
    logger(`  OK  Created Hostinger mailbox ${address}; password saved privately and reused for website setup.`);
  }
  if (!mailbox) return {state: 'mailbox-required', ...addresses, order, plan};
  if (mailbox.status !== 'active' || mailbox.protocols?.is_smtp_out_enabled !== true || mailbox.protocols?.is_smtp_in_enabled !== true) {
    return {state: 'mailbox-inactive', ...addresses, order, plan, mailbox};
  }
  if (stored.data.creation && stored.data.mailboxId !== mailbox.id) throw new Error('Mailbox creation identity is unresolved; reconcile the saved intent before using its generated password');

  let forwarders = await client.forwarders(order.id);
  let forwarder = findForwarder(forwarders, mailbox.id, notifyTo);
  if (!forwarder && !checkOnly) {
    if (stored.data.forwarding?.[notifyTo.toLowerCase()]) throw new Error('Previous forwarder creation is unresolved; inspect hPanel before any retry. No duplicate confirmation was sent.');
    const used = forwarders.filter(row => row.mailbox?.id === mailbox.id).length;
    if (!Number.isInteger(plan.mailbox?.forwarder_quota) || used >= plan.mailbox.forwarder_quota) throw new Error('No spare forwarding target was confirmed; review existing targets and this Hostinger plan');
    stored.save({...stored.data, orderId: order.id, address, forwarding: {
      ...stored.data.forwarding, [notifyTo.toLowerCase()]: {state: 'attempted', mailboxId: mailbox.id, startedAt: new Date().toISOString()},
    }});
    await client.createForwarder(mailbox.id, notifyTo);
    forwarders = await client.forwarders(order.id);
    forwarder = findForwarder(forwarders, mailbox.id, notifyTo);
    if (!forwarder) throw new Error('Forwarder creation has not passed readback; inspect hPanel before retrying');
    stored.save({...stored.data, forwarding: {...stored.data.forwarding, [notifyTo.toLowerCase()]: {state: 'readback-confirmed', mailboxId: mailbox.id, forwarderId: forwarder.id}}});
  }
  const forwarding = !forwarder ? 'missing' : forwarder.is_confirmed === false ? 'confirmation-required'
    : forwarder.is_confirmed !== true || typeof forwarder.is_active !== 'boolean' ? 'unknown'
    : forwarder.is_active ? 'active' : 'inactive';
  return {
    state: 'mailbox-ready', ...addresses, order, plan, mailbox, forwarder, forwarding,
    otherForwarders: forwarders.filter(row => row.mailbox?.id === mailbox.id && row.id !== forwarder?.id).length,
    password: stored.data.mailboxId === mailbox.id ? stored.data.password : undefined,
  };
}
