import {shellQuote} from './ssh.mjs';

const activityPath = project => `${project.ssh.wpPath}/.wordpress-builder-code-activity.lock`;

/** A server-side lock survives a lost SSH response while the command is still running. */
export function assertCodeIdle(project, ssh, {requireCapability = true} = {}) {
  const path = shellQuote(activityPath(project));
  const capability = 'command -v flock >/dev/null || exit 69;';
  const result = String(ssh.run(`${requireCapability ? capability : ''} if test -e ${path}; then ${requireCapability ? '' : capability} flock -n ${path} printf idle; else printf idle; fi`, {operation: 'read'})).trim();
  if (result !== 'idle') throw new Error('Cannot confirm that the previous guarded remote command has stopped');
}

/** Code updates/recovery and standalone media/seed writes share the guard; reads retain bounded SSH retries. */
export function createUpdateTransport(project, ssh, lease) {
  if (!lease?.token || !lease?.path) throw new Error('Guarded maintenance requires a token-bound target lock');
  const lock = shellQuote(activityPath(project));
  const owner = shellQuote(`${lease.path}/owner`);
  const token = shellQuote(lease.token);
  // A delayed command from an old connection must fail after its lease has ended.
  // Do not use flock --close: descendants must retain the descriptor until they stop.
  const guard = body => `umask 077; flock -n ${lock} sh -c ${shellQuote(`test "$(cat ${owner})" = ${token} || exit 76; ${body}`)}`;
  const run = (command, options = {}) => options.operation === 'read'
    ? ssh.run(command, options) : ssh.run(guard(`sh -c ${shellQuote(command)}`), {...options, attempts: 1});
  return {
    ...ssh,
    guarded: true,
    run,
    wp: (args, options = {}) => {
      const list = Array.isArray(args) ? args.map(shellQuote).join(' ') : args;
      return run(`wp --path=${shellQuote(project.ssh.wpPath)} ${list}`, options);
    },
    rsync: (source, remote, options = {}) => ssh.rsync(source, remote, {...options, attempts: 1, operation: 'write',
      rsyncPath: `${guard('rsync "$@"')} builder-code-rsync`}),
    writeFromFile: (command, path, options) => ssh.writeFromFile(guard(`sh -c ${shellQuote(command)}`), path, options),
    assertIdle: () => assertCodeIdle(project, ssh),
  };
}
