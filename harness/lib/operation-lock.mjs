import {hostname} from 'node:os';
import {randomUUID} from 'node:crypto';
import {shellQuote} from './ssh.mjs';

/** Atomic lock on the actual WordPress target, shared by checkouts and hosts. Never steal a stale lock. */
export function acquireOperationLock(project, ssh, {operation = 'maintenance', root} = {}) {
  const path = `${project.ssh.wpPath}/.wordpress-builder-operation-lock`;
  const token = randomUUID();
  const q = shellQuote(path);
  const details = JSON.stringify({token, operation, domain: project.domain, root, host: hostname(), pid: process.pid, startedAt: new Date().toISOString()});
  const output = String(ssh.run(`umask 077; if mkdir ${q}; then if printf '%s' ${shellQuote(token)} > ${q}/owner && printf '%s' ${shellQuote(details)} > ${q}/info.json; then printf 'acquired'; else exit 1; fi; else printf 'locked'; fi`));
  if (output.trim() !== 'acquired') throw new Error(`WordPress target is locked: ${path}; inspect its owner before manually removing an abandoned lock`);
  const release = () => {
    // A lost response may follow a completed release. Repeat only this
    // token-guarded cleanup; acquiring a lock remains a single write.
    ssh.run(`if ! test -e ${q}; then exit 0; fi; if test "$(cat ${q}/owner)" = ${shellQuote(token)}; then rm ${q}/owner ${q}/info.json && rmdir ${q}; else exit 1; fi`, {operation: 'idempotent'});
  };
  release.token = token;
  release.path = path;
  return release;
}

/** Report cleanup failures without losing a task's original error or replaying its writes. */
export async function withOperationLock(project, ssh, options, task) {
  const release = acquireOperationLock(project, ssh, options);
  let result;
  let failure;
  try { result = await task(release); } catch (error) { failure = error; }
  try { release(); } catch (error) {
    if (failure) throw new AggregateError([failure, error], `${failure.message}; target lock release failed: ${error.message}`, {cause: error});
    throw new Error(`Maintenance completed but target lock release failed: ${error.message}; inspect the target before another write`, {cause: error});
  }
  if (failure) throw failure;
  return result;
}
