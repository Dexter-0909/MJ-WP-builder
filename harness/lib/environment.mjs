import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const moduleDirectory = dirname(fileURLToPath(import.meta.url));
export const repositoryRoot = resolve(moduleDirectory, '../..');

/** Classify commands as required for remote work or useful/recommended only. */
export const commandRequirements = [
  {name: 'git', args: ['--version'], required: true, why: 'reads repository state and creates isolated project history'},
  {name: 'rsync', args: ['--version'], required: true, why: 'syncs theme and plugin files to Hostinger'},
  {name: 'tar', args: ['--version'], required: true, why: 'creates safe deployment and backup archives'},
  {name: 'gzip', args: ['--version'], required: true, why: 'compresses database backups'},
  {name: 'unzip', args: ['-v'], required: true, why: 'verifies the pinned ACF PRO package before project creation or deployment'},
];

export const optionalCommands = [
  {name: 'php', args: ['-v'], required: false, why: 'optional native syntax-check backend; installed Playground PHP is also supported'},
  {name: 'docker', args: ['--version'], required: false, why: 'optional PHP/WordPress backend; source syntax checks also support installed Playground PHP'},
  {name: 'hostinger', args: ['version'], required: false, why: 'provisions and inspects Hostinger websites'},
];

/**
 * Audit the repository host. This intentionally does not require WordPress
 * credentials: “Skill integrity” means the bundled runtime is built and can
 * describe itself, not that a WordPress site is already connected.
 */
export function auditEnvironment({
  repoRoot = repositoryRoot,
  run = execFileSync,
  exists = existsSync,
  nodeVersion = process.versions.node,
  dependenciesDirectory = join(repoRoot, 'node_modules'),
} = {}) {
  const probe = (name, args) => {
    try {
      const value = run(name, args, {encoding: 'utf8', timeout: 5000, maxBuffer: 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe']});
      return {available: true, detail: String(value).trim().split('\n')[0]};
    } catch (error) {
      return {available: false, detail: error?.message ?? 'not available'};
    }
  };

  const checks = {};
  checks.node = Number(String(nodeVersion).split('.')[0]) >= 22;
  checks.npm = probe('npm', ['--version']).available;
  for (const requirement of commandRequirements) {
    checks[requirement.name] = probe(requirement.name, requirement.args).available;
  }
  checks.dependencies = exists(join(dependenciesDirectory, '.package-lock.json'));

  const skillRuntime = join(repoRoot, '.agents/skills/MJ-WP-builder/scripts/wp.mjs');
  checks.skillRuntime = exists(skillRuntime);
  checks.skillIntegrity = false;
  if (checks.skillRuntime) {
    try {
      const raw = run(process.execPath, [skillRuntime, '--help'], {
        encoding: 'utf8', timeout: 15000, maxBuffer: 8 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
      });
      const payload = JSON.parse(raw);
      checks.skillIntegrity = payload?.ok === true && Array.isArray(payload?.result?.commands);
    } catch {
      checks.skillIntegrity = false;
    }
  }

  for (const requirement of optionalCommands) {
    checks[requirement.name] = probe(requirement.name, requirement.args).available;
  }


  const required = [
    'node', 'npm', ...commandRequirements.filter(item => item.required).map(item => item.name),
    'dependencies', 'skillRuntime', 'skillIntegrity',
  ];
  const pass = required.every(name => checks[name]);
  return {
    repoRoot,
    pass,
    required,
    checks,
    reasons: [
      ...required.filter(name => !checks[name]).map(name => `${name} is required`),
    ],
    next: pass
      ? 'Local tooling is ready. Return to the matching MJ-WP-builder Router and continue the current authorized customer stage. Planning, source initialization, local preview and deployment follow that workflow; this tooling check does not create or accept a website.'
      : 'Run the displayed repair actions, or rerun bootstrap with --fix where repair is supported.',
  };
}

/** Human-readable repair/next actions for CLI users. */
export function bootstrapActions(report, {fix = false} = {}) {
  const actions = [];
  if (!report.checks.node) {
    actions.push('Codex should prepare Node.js 22+ from an official package, refresh its execution PATH, and rerun this check; request only any required user-owned system confirmation.');
  }
  if (!report.checks.npm) {
    actions.push('Install npm with Node.js 22+ (npm is included in the official Node.js release).');
  }
  for (const requirement of commandRequirements) {
    if (!report.checks[requirement.name]) {
      actions.push(`Install ${requirement.name} using your operating system package manager. ${requirement.why}.`);
    }
  }
  if (!report.checks.dependencies) {
    actions.push(fix ? 'Run `npm ci` now.' : 'Run `npm ci`, or rerun bootstrap with --fix.');
  }
  if (!report.checks.skillRuntime || !report.checks.skillIntegrity) {
    actions.push(fix ? 'Run `npm run build` now.' : 'Run `npm run build`, or rerun bootstrap with --fix.');
  }
  if (!report.checks.hostinger) {
    actions.push(fix ? 'Run `node MJ-WP-builder.mjs hostinger setup --install` now.' : 'Install the Hostinger CLI, or run `node MJ-WP-builder.mjs hostinger setup --install --connect`.');
  }
  if (!report.checks.php && !report.checks.docker) {
    actions.push('Source checks use the managed Playground PHP 8.3 standard lint after npm dependencies are ready; system PHP and Docker are not required.');
  }

  return actions;
}
