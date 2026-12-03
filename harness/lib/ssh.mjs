import {isTransientError, runWithRetry} from './process.mjs';
import {spawn} from 'node:child_process';
import {createReadStream, createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';

const SSH_OPTIONS = [
  '-o', 'ConnectTimeout=15',
  '-o', 'ServerAliveInterval=15',
  '-o', 'ServerAliveCountMax=3',
  '-o', 'StrictHostKeyChecking=accept-new',
];

export function shellQuote(value) {
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(value)) return value;
  return `'${String(value).replaceAll("'", `'\\''`)}'`;
}

export function createSSH(config, {execFile, spawnProcess = spawn} = {}) {
  const baseArgs = ['-p', config.ssh.port, '-i', config.ssh.keyPath, ...SSH_OPTIONS, `${config.ssh.user}@${config.ssh.host}`];
  const run = (remoteCommand, options = {}) => {
    const {operation = 'write', attempts, delayMs = 3000, onRetry, ...execOptions} = options;
    if (!['read', 'idempotent', 'write'].includes(operation)) throw new Error('SSH operation must be read, idempotent or write');
    const policy = {attempts: operation === 'write' ? 1 : (attempts ?? 3), delayMs, onRetry};
    try {return runWithRetry(execFile, 'ssh', [...baseArgs, remoteCommand], {
      encoding: 'utf8',
      timeout: 180000,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
      ...execOptions,
    }, policy);} catch (error) {
      if (operation === 'write' && isTransientError(error)) {
        const unknown = new Error('Remote write outcome is unknown; inspect the target before retrying. The command was not replayed.', {cause: error});
        unknown.outcomeUnknown = true;
        throw unknown;
      }
      throw error;
    }
  };
  const wp = (args, options = {}) => {
    const list = Array.isArray(args) ? args.map(shellQuote).join(' ') : args;
    return run(`wp --path=${shellQuote(config.ssh.wpPath)} ${list}`, options);
  };
  const rsync = (localPath, remotePath, options = {}) => {
    try {return runWithRetry(execFile, 'rsync', [
    '-az', options.delete ? '--delete' : '', '-e', `ssh -p ${config.ssh.port} -i ${config.ssh.keyPath} ${SSH_OPTIONS.join(' ')}`,
    ...(options.rsyncPath ? ['--rsync-path', options.rsyncPath] : []),
    `${localPath.replace(/\/$/, '')}/`, `${config.ssh.user}@${config.ssh.host}:${remotePath}`,
  ].filter(Boolean), {
    encoding: 'utf8',
    timeout: options.timeout ?? 300000,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
    }, {attempts: options.operation === 'write' ? 1 : (options.attempts ?? 3), delayMs: options.delayMs ?? 3000, onRetry: options.onRetry});}
    catch (error) {
      if (options.operation === 'write' && isTransientError(error)) {
        const unknown = new Error('Remote write outcome is unknown; inspect the target before retrying. The command was not replayed.', {cause: error});
        unknown.outcomeUnknown = true;
        throw unknown;
      }
      throw error;
    }
  };
  const transfer = async (remoteCommand, localPath, direction, {timeout = 1800000} = {}) => {
    const child = spawnProcess('ssh', [...baseArgs, remoteCommand], {stdio: ['pipe', 'pipe', 'pipe']});
    let stderr = '';
    let timedOut = false;
    child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-8192); });
    const finished = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code, signal) => {
        if (code === 0) resolve();
        else {
          const error = new Error(`SSH transfer ${timedOut ? 'timed out' : `failed (${signal || code})`}: ${stderr.trim()}`);
          error.status = code;
          error.signal = signal;
          if (timedOut) error.code = 'ETIMEDOUT';
          reject(error);
        }
      });
    });
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeout);
    try {
      let copied;
      if (direction === 'download') {
        child.stdin.end();
        copied = pipeline(child.stdout, createWriteStream(localPath, {mode: 0o600}));
      } else {
        child.stdout.resume();
        copied = pipeline(createReadStream(localPath), child.stdin);
      }
      // A failed child can finish before the file stream opens/closes. Settle both
      // before returning, so recovery/cleanup cannot race a pending local write.
      const outcomes = await Promise.allSettled([finished, copied.catch(error => {child.kill('SIGKILL'); throw error;})]);
      const failure = outcomes.find(result => result.status === 'rejected');
      if (failure) throw failure.reason;
    } catch (error) {
      child.kill('SIGKILL');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };
  const readToFile = async (remoteCommand, localPath, {attempts = 3, delayMs = 3000, onRetry, ...options} = {}) => {
    // Backup downloads are read-only. A failed attempt closes/truncates its local
    // destination before retrying; uploads and remote writes must never replay.
    for (let attempt = 1; ; attempt += 1) {
      try { return await transfer(remoteCommand, localPath, 'download', options); }
      catch (error) {
        const transient = isTransientError(error);
        if (attempt >= attempts || !transient) throw error;
        if (onRetry) onRetry(attempt, error);
        await new Promise(resolve => setTimeout(resolve, delayMs * attempt));
      }
    }
  };
  const writeFromFile = async (remoteCommand, localPath, options) => {
    try {return await transfer(remoteCommand, localPath, 'upload', options);}
    catch (error) {
      if (isTransientError(error)) {
        const unknown = new Error('Remote write outcome is unknown; inspect the target before retrying. The command was not replayed.', {cause: error});
        unknown.outcomeUnknown = true;
        throw unknown;
      }
      throw error;
    }
  };
  return {config, baseArgs, run, wp, rsync, readToFile, writeFromFile};
}
