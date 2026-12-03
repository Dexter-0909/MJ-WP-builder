#!/usr/bin/env node
import {readProjectEvidence, saveVerificationEvidence} from './lib/evidence.mjs';
import {commandDiscovery, assertCommandMode} from './lib/command-map.mjs';
import {acquireOperationLock, withOperationLock} from './lib/operation-lock.mjs';
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadProject, resolveProjectRoot} from './lib/config.mjs';
import {createSSH} from './lib/ssh.mjs';
import {provisionHostinger} from './lib/hostinger.mjs';
import {listHostingerWebsites} from './lib/hostinger.mjs';
import {buildLocalSitesStatus, buildSitesStatus} from './lib/site-status.mjs';
import {configureRankMath, configureRankMathScope, rankMathScopeConfig, verifyRankMath} from './lib/seo.mjs';
import {indexingReminder, prepareReviewIndexing, readNativeIndexing, readReleaseChecklist, releaseSiteIndexing} from './lib/indexing.mjs';
import {auditProject} from './lib/quality.mjs';
import {inspectPublishedSitePlan, inspectSitePlan, syncPublishedSitePlanRoutes, syncSitePlanRoutes} from './lib/site-plan.mjs';
import {prepareAcfProProject, verifyAcfProProjectArchive} from './lib/acf-pro.mjs';
import {contentCountLines, verifyDatabase, verifyPages} from './lib/verify.mjs';
import {auditCmsModel, collectCmsAudit} from './lib/cms-audit.mjs';
import {auditEditorPatterns} from './lib/editor-audit.mjs';
import {isBlankMediaContract} from './lib/verify.mjs';
import {adoptExternalSite, auditExternalSite, inspectRemoteWordPress, saveRemoteRouteShapes} from './lib/external.mjs';

function managedMediaIds(projectRoot, project) {
  const contentDir = project.paths?.content ?? 'content';
  const mediaMapPath = join(projectRoot, contentDir, 'media-map.json');
  if (!existsSync(mediaMapPath)) return [];
  try {
    const map = JSON.parse(readFileSync(mediaMapPath, 'utf8'));
    return Object.values(map || {}).map(Number).filter(Number.isInteger).filter(id => id > 0);
  } catch {
    throw new Error(`media map is not valid JSON: ${mediaMapPath}`);
  }
}
import {prepareRfqVerification, readbackRfqVerification} from './lib/form-verify.mjs';
import {assignTemplate, argValue, auditFields, editPage, navAdd, navRemove, pushPost} from './lib/maintenance.mjs';
import {applyBlockNavigation, planBlockNavigation} from './lib/block-navigation.mjs';
import {applyBlockTemplate, planBlockTemplate} from './lib/block-template.mjs';
import {applyBuilderPage, planBuilderPage} from './lib/builder-page.mjs';
import {installBuilderForm} from './lib/builder-form.mjs';
import {rotateCredentials, showCredentials} from './lib/credentials.mjs';
import {configureSmtp, testSmtp} from './lib/smtp.mjs';
import {printEmailSetupGuide, setupEmailRoute} from './lib/email-setup.mjs';
import {promptSecret} from './lib/secret-prompt.mjs';
import {auditEnvironment, bootstrapActions, repositoryRoot} from './lib/environment.mjs';
import {setupProjectSsh} from './lib/ssh-setup.mjs';
import {setupHostinger} from '../.agents/skills/MJ-WP-builder/scripts/hostinger-setup.mjs';
import {
  backupProject,
  clearHostingerCache,
  importMedia,
  configureWordPress,
  restoreFiles,
  recoverDeployment,
  permitsDatabaseRestore,
  preflightRemotePlugins,
  preflightRemoteWordPress,
  seedContent,
  syncCode,
  syncRemotePlugins,
  installBuilderCore,
} from './lib/ops.mjs';
import {updateCode, updateRequest, recoverCodeUpdate, assertNoPendingCodeUpdates, inspectCodeFingerprint, recordCodeBaseline} from './lib/update.mjs';
import {assertCodeIdle, createUpdateTransport} from './lib/update-transport.mjs';
import {initFromStarter, initProject} from './init.mjs';

const HELP = `MJ-WP-builder v2
=====================

Usage:
  node MJ-WP-builder.mjs init <project-name> --root <projects-parent> [--from-starter] [--showroom excavator] [--no-git]
  node MJ-WP-builder.mjs init <project-name> --into <workspace-dir> [--from-starter] [--no-git]
  node MJ-WP-builder.mjs adopt <project-name> --domain <domain> [--root <projects-parent>] [--order <id>] [--no-git]
  node MJ-WP-builder.mjs --project <site-dir> <command> [args]
  node MJ-WP-builder.mjs <command> [args] --help  Show help without loading a project or executing the command

WP-CLI action help is forwarded through SSH: wp <action> --help.

Project commands:
  commands --json         Show runtime command ownership, checks and recovery contracts
  config                  Validate project.json
  plan inspect            Show client facts, route coverage and preparation gaps
  plan sync               Write derived site-plan routes to project.json
  plan inspect --published  Read actual published WordPress metadata (source project)
  plan sync --published --add <path>  Append selected published routes locally; repeat --add
  acf pro use --zip <file>  Stage a private ACF PRO package for this source project
  doctor                  Check tools, SSH and WP-CLI
  bootstrap               Audit and repair the local harness environment
  ssh setup               Create/configure an SSH key, save it, and test WP-CLI
  check                   Source projects: local quality gates; external: live-site checks
  check --preview-url <url>  Also check the current local WordPress routes and assets
  backup                  Back up remote files and database
  media [--force]         Import configured media sources
  content                 Upload the project seed package
  sites list              List Hostinger websites visible to the connected account
  sites status            Correlate Hostinger websites with local projects
  sites status --local    Find local projects without Hostinger (default: projects env or cwd)
  deploy                  First/full publish: plugins, configuration, content, verify
  update --scope <scope>  Routine code update: theme|plugin|code; no setup or imports
  update recover <id>     Resume the recorded scope; optional --baseline-project <before-project.json>
  verify                  Check live pages, assets, declared content counts and SEO
  verify-form prepare     Save intent only; --attribution-file file or explicit --attribution-unavailable reason
                          Optional --marker-field name / --marker-email-field name, --attachments-file manifest
  verify-form readback    Reconcile --operation UUID; exit 0 matched, 1 failed, 2 entry matched / attribution unverified
                          WordPress readback only; no browser submission, mail sending or inbox acceptance
  status                  Show remote content counts and active plugins
  rollback <backup-id>    Complete restore only on explicit disposable test projects
  cache                   Clear the Hostinger site cache
  provision [options]     Create Hostinger site/WP, then deploy
  configure-seo           Initial SEO setup; --post-type/--taxonomy updates selected types only
  configure-seo --release [file]  Complete homepage/core-category checklist and enable native indexing
  configure-seo --prepare-review  Set initial noindex on an explicitly verified new first-publish target
  setup                   Configure core WP, plugins and Rank Math
  edit-page <slug>        Push one page body (--file <html>, --adopt-remote on conflict)
  post push <article>     Create/update a single post from JSON (--adopt-remote on conflict)
  nav add|remove          Surgical classic menu operations (no full rebuild)
  nav block plan|apply    Plan and apply an owned wp_navigation update with live rollback
  block-template plan|apply Patch a selected FSE template/part with live rollback
  template assign         Assign a page/CPT template with a declared editable content source
  credentials show|rotate Hand over site credentials, or regenerate the admin password
  audit-fields           Audit stored ACF values and report retained-data findings
  cms-audit              Audit CPTs, taxonomies, ACF locations, REST and stored values
  editor-audit           Audit native editor module patterns and page compatibility
  builder install        Install theme-independent Builder Core CPT/ACF/templates
  builder status         Inspect Builder Core plugin and content types
  builder page plan|apply Create or update a Builder-managed page with live rollback
  builder form install     Install Fluent Forms and a reusable Builder RFQ form (--notify-to)
  project inspect        Inspect shape, templates, navigation, plugins, content and optional routes
  email-setup            Hostinger mailbox, personal-inbox forwarding and RFQ notifications
                        --mailbox <address> --notify-to <inbox> [--create-mailbox] [--form-id <id>]
                        Add --check for read-only forwarding status after confirming the destination
  smtp configure|test    Configure SMTP or send a direct test email
  wp <args...>            Run WP-CLI through SSH
  ssh open                Open this project's hPanel SSH-access page
  ssh                     Open an SSH session
  open                    Open the Hostinger SSH-access page

Environment commands:
  hostinger setup         Detect/install the Hostinger CLI and optionally verify account access

Content/deploy options:
  --with-media            Force a new media import
  --with-content          Include content seeding in deploy
  --replace-content       Allow re-import to overwrite existing WordPress edits
  --with-nav              Explicitly rebuild the seeded navigation
  --skip-content          Do not seed in this run
  --json                  Machine-readable output

Init options:
  --from-starter          Copy the industry-neutral B2B Starter; no demo seed is enabled
  --into <directory>      Initialize this workspace, preserving planning files and its Git repository; exclusive with --root
  --showroom <name>       Explicit local-only demo (excavator or precision-components)

Project inspect options:
  --routes <paths>        Diagnose explicit site paths, comma-separated (for example /,/about/)
  --route-set core        Sample homepage, page, post, CPT, taxonomy, search and 404 routes

Adopt options:
  --domain <domain>       Existing WordPress domain to inspect and manage
  --order <id>            Hostinger order id if website discovery is unavailable
  --ssh-host <host>       Optional override if DNS discovery is unavailable
  --ssh-port <port>       Optional SSH port override (default 65002)
  --ssh-user <user>       Optional SSH user override
                          Adopt creates mode=external: content/nav/template management is enabled,
                          but deploy/media/content/setup are blocked to protect existing code.

Bootstrap options:
  --fix                   Install npm dependencies, build Skill runtime and install Hostinger CLI when supported
  --dry-run               Show repair actions without changing anything

SSH setup options:
  --account-key           Force the reusable ~/.ssh/hostinger-<user>_ed25519 key (default)
  --ssh-host <host>       Override the Hostinger SSH host
  --ssh-port <port>       Override the SSH port (default 65002)
  --ssh-user <user>       Override the Hostinger SSH user
  --ssh-key <path>        Use an existing private key
  --rotate-key            Replace the managed key (old key is backed up locally)
  --open                  Open the hPanel SSH page when a first key handoff is required
  --copy-key              Copy the public key to the clipboard when handoff is required
  --install-key           Explicitly enable automatic key bootstrap (also the default)
  --no-install-key        Do not write the key through Hostinger; use hPanel fallback
  --no-copy-key           Do not copy the public key during fallback
  --no-open               Do not open hPanel during fallback

Provision options:
  --preview-url <url>     Check current loopback WordPress routes before provision/deploy writes
                          Also accepted by check/deploy; not combined with --no-deploy.
  --domain <domain>       Use a known domain instead of a generated subdomain
  --order <id>            Hostinger order id if absent from project.json
  --admin-user <user>     WordPress admin login (default codexadmin)
  --admin-email <email>   WordPress admin email
  --ssh-host <host>       SSH host to save after provisioning
  --ssh-port <port>       SSH port to save after provisioning
  --ssh-user <user>       SSH user to save after provisioning
  --ssh-key <path>        Private key path to save after provisioning
  --datacenter <code>     Required for the first site on a new plan
  --no-deploy             Create/install only; do not run the deploy pipeline
                          Provision automatically configures the reusable account SSH key first.
  WP_ADMIN_PASSWORD is read from the environment when supplied; otherwise a private random password is generated.
`;

function outputResult(payload, json, logger) {
  if (json) logger(JSON.stringify(payload, null, 2));
  else if (payload?.summary) logger(payload.summary);
}

function globalArgs(argv) {
  const options = {project: process.env.WORDPRESS_PROJECT_ROOT};
  const rest = [];
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === '--project') options.project = argv[++index];
    else if (value.startsWith('--project=')) options.project = value.slice(10);
    else if (value === '--json') options.json = true;
    else rest.push(value);
  }
  return {options, rest};
}

function context(options, connect = createSSH) {
  const root = resolveProjectRoot(options.project);
  const project = loadProject(root);
  return {root, project, ssh: project.ssh ? connect(project, {execFile: execFileSync}) : undefined};
}

function executeCommand(name, args, timeout = 30000) {
  return execFileSync(name, args, {
    encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], timeout, maxBuffer: 16 * 1024 * 1024,
  });
}

function printAudit(report, logger) {
  for (const gate of report.gates) {
    const checks = gate.checks ?? [];
    if (checks.length === 0) logger(`  ${gate.pass === null ? 'PENDING' : gate.pass ? 'OK ' : 'FAIL'} ${gate.name}`);
    const pending = checks.filter(check => check.pass === null);
    if (pending.length) logger(`  PENDING ${gate.name}: ${pending.length} source file(s) require rendered route verification; see --json for details`);
    for (const check of checks.filter(check => check.pass !== null).slice(0, 200)) {
      const label = check.file ? `${gate.name}/${check.file}` : `${gate.name}/${check.name ?? gate.name}`;
      const detail = check.detail || check.missingMedia?.length
        ? ` -- ${check.detail || `missing media: ${check.missingMedia.join(', ')}`}`
        : '';
      logger(`  ${check.pass === null ? 'PENDING' : check.pass ? 'OK ' : 'FAIL'} ${label}${detail}`);
    }
  }
}

function printBootstrap(report, logger) {
  logger('Local MJ-WP-builder environment');
  const labels = {
    node: 'Node.js 22+', npm: 'npm', git: 'Git', rsync: 'rsync', tar: 'tar', gzip: 'gzip',
    dependencies: 'NPM dependencies', skillRuntime: 'Skill runtime file', skillIntegrity: 'Skill runtime integrity',
    php: 'PHP', docker: 'Docker', hostinger: 'Hostinger CLI',
  };
  for (const [name, label] of Object.entries(labels)) {
    logger(`  ${report.checks[name] ? 'OK ' : 'WARN'} ${label}`);
  }
  for (const action of bootstrapActions(report, {fix: true})) logger(`  NEXT ${action}`);
}

async function commandBootstrap(args, json, logger) {
  const fix = args.includes('--fix') && !args.includes('--dry-run');
  let report = auditEnvironment({repoRoot: repositoryRoot});
  const actions = [];
  if (fix && !report.checks.dependencies) {
    execFileSync('npm', ['ci'], {encoding: 'utf8', timeout: 180000, maxBuffer: 16 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe']});
    actions.push('npm-ci');
    report = auditEnvironment({repoRoot: repositoryRoot});
  }
  if (fix && (!report.checks.skillRuntime || !report.checks.skillIntegrity)) {
    execFileSync('npm', ['run', 'build'], {encoding: 'utf8', timeout: 180000, maxBuffer: 16 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe']});
    actions.push('build-bundled-skill-runtime');
    report = auditEnvironment({repoRoot: repositoryRoot});
  }
  if (fix && !report.checks.hostinger) {
    const hostinger = setupHostinger({install: true, connect: false, platform: process.platform, run: executeCommand});
    actions.push(hostinger.installation === 'installed' ? 'install-hostinger-cli' : 'request-hostinger-cli-install');
    report = auditEnvironment({repoRoot: repositoryRoot});
  }
  report.actions = actions;
  report.nextSteps = bootstrapActions(report, {fix});
  report.pass = report.required.every(name => report.checks[name]);
  if (!json) {
    printBootstrap(report, logger);
    if (args.includes('--dry-run')) logger('\nDRY RUN: no repair actions were executed.');
    logger(`\n${report.pass ? 'OK: local MJ-WP-builder is ready.' : 'FAIL: local MJ-WP-builder is not ready yet.'}`);
    logger(`NEXT ${report.next}`);
  }
  return report;
}

async function commandDoctor({project, ssh}, json, logger) {
  const local = auditEnvironment({repoRoot: repositoryRoot});
  const checks = {...local.checks};
  if (project?.ssh) {
    try {
      ssh.run('echo ok', {operation: 'read'});
      checks.ssh = true;
      checks.wpCli = ssh.wp(['core', 'version'], {operation: 'read'}).trim();
    } catch (error) {
      checks.ssh = false;
      checks.wpCli = false;
      checks.sshError = error.message;
    }
  }
  const pass = checks.node && checks.npm && checks.git && checks.rsync && checks.tar && checks.gzip
    && checks.dependencies && checks.skillRuntime && checks.skillIntegrity
    && (!project?.ssh || (checks.ssh && Boolean(checks.wpCli)));
  if (!json) {
    for (const [name, value] of Object.entries(checks)) logger(`  ${value ? 'OK ' : 'FAIL'} ${name}: ${value}`);
    logger(`\n${pass ? 'OK: required operations available.' : 'FAIL: harness requirements are not ready.'}`);
  }
  return {pass, checks};
}

async function runCheck({root, project, ssh, base}, json, logger, previewUrl) {
  if (project.mode === 'external') {
    const report = await auditExternalSite({ssh, base});
    if (!json) {
      logger('External site checks');
      printAudit(report, logger);
      logger(`\n${report.pass ? 'OK: external site checks passed.' : 'FAIL: external site checks failed.'}`);
    }
    return report;
  }
  const report = await auditProject(root, project, {
    phpBin: 'wasm:8.3',
  });
  if (!json) {
    logger('Local quality gates');
    printAudit(report, logger);
    logger(`\n${report.pass ? 'OK: local source checks passed.' : 'FAIL: local source checks failed.'}`);
    if (report.runtimeRequirements?.length && !previewUrl) logger(`PENDING: ${report.runtimeRequirements.join(', ')} requires current candidate WordPress route verification; source checks are not page acceptance.`);
  }
  if (previewUrl && report.pass) {
    const pages = await verifyPages(previewUrl, project.livePages, project.contentMarkers, {redirects: project.routeRedirects});
    if (!json) {
      logger(`Local WordPress preview: ${previewUrl} (Agent must confirm the project and current code)`);
      printPages(pages, logger);
      logger(pages.pass ? 'OK: declared preview routes passed; live deployment and CMS acceptance remain separate.' : 'FAIL: local WordPress preview checks failed.');
    }
    return {...report, pass: pages.pass, scope: 'source-and-preview-checks', preview: {url: previewUrl, ...pages}};
  }
  return report;
}

function printPages(pages, logger) {
  for (const page of pages.results) {
    const details = [page.status, `H1 ${page.h1}`, `skips ${page.skips}`];
    if (page.fatal) details.push('WordPress critical error');
    if (page.detail) details.push(page.detail);
    if (page.missingMarkers.length > 0) details.push(`missing markers ${page.missingMarkers.join(', ')}`);
    logger(`  ${page.pass ? 'OK ' : 'FAIL'} ${page.path}: ${details.join(', ')}`);
  }
}

function previewArgument(command, args, project) {
  if (command === 'wp') return undefined; // Native WP-CLI arguments remain passthrough.
  const flags = args.filter(arg => arg === '--preview-url' || arg.startsWith('--preview-url='));
  if (!flags.length) return undefined;
  if (flags.length !== 1) throw new Error('Use --preview-url only once');
  if (!['check', 'provision', 'deploy'].includes(command) || project.mode === 'external') throw new Error('--preview-url is supported only by source check, provision and deploy');
  if (args.includes('--no-deploy')) throw new Error('--preview-url cannot be combined with --no-deploy; run check --preview-url separately');
  const value = optionValue(args, '--preview-url');
  const url = typeof value === 'string' ? URL.parse(value) : null;
  if (!url || value !== value.trim() || !['http:', 'https:'].includes(url.protocol)
    || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.pathname !== '/'
    || url.username || url.password || /[?#@]/.test(value)) {
    throw new Error('--preview-url requires the current local WordPress root URL, e.g. http://127.0.0.1:9482 (no path, credentials, query or fragment)');
  }
  return url.origin;
}

function assertDeployReady(root, project, args) {
  assertNoPendingCodeUpdates(root, project);
  if (project.sourceProfile === 'starter' && !project.seed.enabled) throw new Error('Starter has no client content yet. Add verified site data and enable seed before deploy.');
  if (project.seed.enabled && existsSync(join(root, '.seed-state.json'))
    && (args.includes('--with-content') || args.includes('--with-nav'))
    && !args.includes('--skip-content') && !args.includes('--replace-content')) {
    throw new Error('Content was already seeded. Re-import overwrites WordPress edits; pass --replace-content explicitly.');
  }
  if (project.sitePlan) {
    const readiness = inspectSitePlan(root, project);
    if (!readiness.ready) throw new Error(`Site plan is incomplete:\n${readiness.gaps.join('\n')}`);
  }
}

function firstValue(args) {
  return args.filter(item => !item.startsWith('--'))[0];
}

function optionValue(args, name) {
  const inline = args.find(item => item.startsWith(`${name}=`));
  return inline ? inline.slice(name.length + 1) : argValue(args, name);
}

function openExternalUrl(url) {
  if (process.platform === 'darwin') execFileSync('open', [url], {stdio: 'pipe'});
  else if (process.platform === 'linux') execFileSync('xdg-open', [url], {stdio: 'pipe'});
}

function assertSourceMode(project, command) {
  if (project.mode === 'external') {
    throw new Error(`${command} is blocked for external projects; it could overwrite an existing site's code/plugins. Use edit-page, post push, nav, template assign, backup or status.`);
  }
}

export async function verifyDeploymentSeo(project, ssh, logger = () => {}, verify = verifyRankMath) {
  if (!project.requiredPlugins.includes('seo-by-rank-math')) return {pass:true,scope:'not-required'};
  const result = await verify(project,ssh,{logger});
  if (!result.pass) throw new Error('Rank Math deployment verification failed');
  return result;
}

export async function main(argv = process.argv.slice(2), logger = console.log, errors = console.error, dependencies = {}) {
  const requestSecret = dependencies.requestSecret ?? promptSecret;
  const {options, rest} = globalArgs(argv);
  const [command, ...args] = rest;
  const json = Boolean(options.json);
  let releaseLock;
  try {
    const separator = args.indexOf('--');
    const ownArgs = separator < 0 ? args : args.slice(0, separator);
    // WP-CLI action arguments remain passthrough; Harness help is handled before any writes.
    const wpAction = command === 'wp' && args.length > 0 && args[0] !== '--help';
    if (!command || command === 'help' || command === '--help' || !wpAction && ownArgs.includes('--help')) {
      logger(HELP);
      return 0;
    }
    if (command !== 'wp' && !['check', 'provision', 'deploy'].includes(command)
      && ownArgs.some(arg => /^--preview-url(?:=|$)/.test(arg))) throw new Error('--preview-url is supported only by source check, provision and deploy');
    if (command === 'commands') { outputResult(commandDiscovery(), json, logger); return 0; }
    if (command === 'screenshot' || command === 'verify' && args.some(arg => /^--(?:screenshots|widths|mode|routes|concurrency|out)(?:=|$)/.test(arg))) {
      throw new Error('Fixed screenshot/browser execution has been removed. Use Codex browser tools or a task-specific script for visual acceptance; run verify for WordPress technical checks.');
    }
    if (command === 'verify-form' && (!['prepare', 'readback'].includes(args[0]) || args.some(arg => /^--(?:success-text|expected-redirect|timeout|entry-route)(?:=|$)/.test(arg)))) {
      throw new Error('Automatic form browser submission has been removed. Use verify-form prepare before one Agent-owned submission, then verify-form readback --operation UUID; reconcile unknown results without resubmitting.');
    }
    if (command === 'verify-form') {
      const limited = args.some(arg => /^--attribution-unavailable(?:=|$)/.test(arg));
      const attachments = args.some(arg => /^--attachments-file(?:=|$)/.test(arg));
      if ((limited || attachments) && args[0] !== 'prepare') throw new Error('Attribution limitations and attachment fingerprints must be fixed by verify-form prepare before submission');
      if (limited) {
        const reason = optionValue(args, '--attribution-unavailable');
        if (!reason?.trim() || reason.startsWith('--') || reason.length > 1000) throw new Error('--attribution-unavailable requires a specific tool limitation (1–1000 characters)');
        if (args.some(arg => /^--attribution-file(?:=|$)/.test(arg))) throw new Error('--attribution-unavailable cannot be combined with --attribution-file');
      }
      if (attachments) {
        const path = optionValue(args, '--attachments-file');
        if (!path?.trim() || path.startsWith('--')) throw new Error('--attachments-file requires a private pre-submit fingerprint manifest');
      }
    }

    if (command === 'init') {
      if (args.includes('--showroom') && !args.includes('--from-starter')) throw new Error('--showroom requires --from-starter');
      const showroomIndex = args.indexOf('--showroom');
      if (showroomIndex >= 0 && (!args[showroomIndex + 1] || args[showroomIndex + 1].startsWith('--'))) throw new Error('--showroom requires a name');
      const rootIndex = args.indexOf('--root');
      const intoIndex = args.indexOf('--into');
      for (const index of [rootIndex, intoIndex]) {
        if (index >= 0 && (!args[index + 1] || args[index + 1].startsWith('--'))) throw new Error(`${args[index]} requires a directory`);
      }
      if (rootIndex >= 0 && intoIndex >= 0) throw new Error('Use either --root or --into for init, not both');
      const into = intoIndex >= 0 ? args[intoIndex + 1] : undefined;
      const created = args.includes('--from-starter')
        ? initFromStarter({
          name: firstValue(args),
          into,
          projectsRoot: rootIndex >= 0 ? args[rootIndex + 1] : resolve(process.cwd(), '..'),
          git: !args.includes('--no-git'),
          showroom: showroomIndex >= 0 ? args[showroomIndex + 1] : '',
        })
        : initProject({
          name: firstValue(args),
          into,
          projectsRoot: rootIndex >= 0 ? args[rootIndex + 1] : resolve(process.cwd(), '..'),
          git: !args.includes('--no-git'),
        });
      outputResult({pass: true, projectRoot: created}, json, logger);
      if (!json) logger(`OK: project created: ${created}`);
      return 0;
    }

    if (command === 'bootstrap') {
      const report = await commandBootstrap(args, json, logger);
      outputResult(report, json, logger);
      return report.pass ? 0 : 1;
    }

    if (command === 'sites') {
      const sub = firstValue(args);
      if (sub !== 'list' && sub !== 'status') throw new Error('usage: MJ-WP-builder sites list|status [--root <projects-parent>]');
      if (args.includes('--local')) {
        if (sub !== 'status') throw new Error('--local is supported only by sites status');
        for (const flag of ['--root', '--projects-root']) {
          const index = args.indexOf(flag);
          if (index >= 0 && (!args[index + 1] || args[index + 1].startsWith('--'))) throw new Error(`${flag} requires a directory`);
        }
        const root = argValue(args, '--root') ?? argValue(args, '--projects-root') ?? process.env.WORDPRESS_PROJECTS_ROOT ?? process.cwd();
        const report = buildLocalSitesStatus(root);
        if (json) logger(JSON.stringify(report, null, 2));
        else {
          logger(`Local projects root: ${report.projectsRoot}${report.projectsRootExists ? '' : ' (not found)'}; remote inventory: not requested`);
          for (const project of report.projects) {
            logger(`  ${project.title} (${project.domain || 'no domain configured'}) — ${project.projectRoot}`);
            logger(`    AGENTS: ${project.entry.agentsReadable ? 'readable' : 'missing/unreadable'}; current summary: ${project.entry.currentDocument ?? 'not linked'} (${project.entry.currentReadable ? 'readable' : 'missing/unreadable'})`);
            if (project.entry.error) logger(`    WARN ${project.entry.error}`);
          }
          for (const project of report.invalidProjects) logger(`  FAIL ${project.projectRoot}: ${project.error}`);
          logger(`${report.projects.length} local project(s); candidates only, verify the intended target before changes.`);
        }
        return report.pass ? 0 : 1;
      }
      const hostingerWebsites = listHostingerWebsites(execFileSync);
      const websites = hostingerWebsites.map(website => ({
        domain: website.domain,
        url: `https://${website.domain}`,
        username: website.username,
        orderId: website.order_id,
        enabled: website.is_enabled,
        websiteType: website.website_type,
        rootDirectory: website.root_directory,
      }));
      if (sub === 'list') {
        outputResult({pass: true, count: websites.length, websites}, json, logger);
        if (!json) {
          for (const website of websites) {
            logger(`  ${website.enabled ? 'OK ' : 'OFF'} ${website.domain} (${website.websiteType})`);
            logger(`      user=${website.username} order=${website.orderId}`);
          }
          logger(`\n${websites.length} website${websites.length === 1 ? '' : 's'} found.`);
        }
        return 0;
      }

      const explicitRoot = argValue(args, '--root') ?? argValue(args, '--projects-root');
      const defaultRoot = process.env.WORDPRESS_PROJECTS_ROOT
        ?? (existsSync(resolve(process.cwd(), '..', 'projects')) ? resolve(process.cwd(), '..', 'projects') : undefined)
        ?? (existsSync(resolve(process.cwd(), '..', 'wordpress-projects')) ? resolve(process.cwd(), '..', 'wordpress-projects') : undefined)
        ?? resolve(process.cwd(), '..', 'projects');
      const report = buildSitesStatus(hostingerWebsites, explicitRoot ?? defaultRoot);
      if (json) {
        logger(JSON.stringify(report, null, 2));
      } else {
        logger(`\nProjects root: ${report.projectsRoot}${report.projectsRootExists ? '' : ' (not found)'}`);
        logger('Remote sites:');
        for (const website of report.websites) {
          const marker = !website.enabled ? 'OFF' : (website.matchState === 'ambiguous' ? 'WARN' : (website.matchState === 'unmatched' ? 'MISS' : 'OK '));
          logger(`  ${marker} ${website.domain} (${website.websiteType}) — ${website.matchState}`);
          logger(`      user=${website.username ?? '-'} order=${website.orderId ?? '-'} local=${website.localProjects.length}`);
          for (const project of website.localProjects) {
            logger(`      ${project.relativePath} [${project.mode}/${project.sourceProfile}] theme=${project.activeTheme ?? `${project.configuredTheme} (configured)`}`);
            logger(`      inspection=${project.remoteInspection.state} backup=${project.lastBackup?.id ?? '-'} deploy=${project.lastDeploy?.deployedAt ?? '-'}`);
          }
        }
        if (report.localOnlyProjects.length) {
          logger('Local projects without a remote inventory match:');
          for (const project of report.localOnlyProjects) {
            logger(`  ORPHAN ${project.relativePath} [${project.mode}/${project.sourceProfile}]`);
          }
        }
        if (report.invalidProjects.length) {
          logger('Invalid local projects:');
          for (const project of report.invalidProjects) logger(`  FAIL ${project.projectRoot}: ${project.error}`);
        }
        const summary = report.summary;
        logger(`\nRemote ${summary.remoteCount}, matched ${summary.matchedRemoteCount}, unmatched ${summary.unmatchedRemoteCount}, ambiguous ${summary.ambiguousRemoteCount}; local-only ${summary.localOnlyProjectCount}.`);
      }
      return 0;
    }

    if (command === 'adopt') {
      const name = firstValue(args);
      const rootIndex = args.indexOf('--root');
      const domain = argValue(args, '--domain');
      const order = argValue(args, '--order');
      const result = await adoptExternalSite({
        name,
        projectsRoot: rootIndex >= 0 ? args[rootIndex + 1] : resolve(process.cwd(), '..'),
        domain,
        order,
        git: !args.includes('--no-git'),
      }, {
        exec: execFileSync,
        setupProjectSsh,
        openUrl: openExternalUrl,
        logger: json ? () => {} : logger,
        setupArgs: ['--ssh-host', '--ssh-port', '--ssh-user'].flatMap(flag => {
          const index = args.indexOf(flag);
          return index >= 0 ? [flag, args[index + 1]] : [];
        }),
      });
      if (!json && result.pass) {
        logger(`OK: adopted external WordPress site: ${result.root}`);
        logger(`  Theme: ${result.remote.activeTheme}`);
        logger(`  WordPress: ${result.remote.wpVersion}`);
        logger(`  Plugins: ${result.remote.plugins.join(', ') || 'none'}`);
        logger(`  ${result.next}`);
      } else if (!json && result.setupReport?.next) {
        logger(`NEXT ${result.setupReport.next}`);
      }
      outputResult(result, json, logger);
      return result.pass ? 0 : 2;
    }

    if (command === 'hostinger') {
      const sub = firstValue(args);
      if (sub !== 'setup') throw new Error('usage: harness hostinger setup [--install] [--connect]');
      const install = args.includes('--install') || args.includes('--fix');
      const connect = args.includes('--connect');
      const report = setupHostinger({
        install, connect, platform: process.platform, run: executeCommand,
      });
      if (!json) {
        logger('Hostinger CLI setup');
        logger(`  ${report.cli === 'available' ? 'OK ' : 'WARN'} CLI: ${report.cli}${report.version ? ` (${report.version})` : ''}`);
        logger(`  ${report.installation === 'installed' ? 'OK ' : 'WARN'} Installation: ${report.installation}`);
        logger(`  ${report.account === 'hosting-orders-readable' ? 'OK ' : 'WARN'} Account: ${report.account}`);
        if (report.next) logger(`  NEXT ${report.next}`);
      }
      outputResult(report, json, logger);
      const pass = report.cli === 'available' && (!connect || report.account === 'hosting-orders-readable');
      return pass ? 0 : 1;
    }

    const site = context(options, dependencies.createSSH);
    const {root, project, ssh} = site;
    assertCommandMode(project, command, args);
    const previewUrl = previewArgument(command, args, project);
    const remoteCommands = ['backup', 'media', 'content', 'verify', 'verify-form', 'deploy', 'update', 'status', 'rollback', 'cache', 'wp', 'ssh', 'open', 'edit-page', 'post', 'nav', 'template', 'builder', 'credentials', 'audit-fields', 'smtp', 'email-setup', 'cms-audit'];
    remoteCommands.push('project');
    if (command === 'plan' && args.includes('--published')) remoteCommands.push('plan');
    if (project.showroom && [...remoteCommands, 'provision', 'configure-seo', 'setup'].includes(command)) {
      throw new Error(`Showroom ${project.showroom} is local-only and cannot use remote commands`);
    }
    const exampleUnsafeCommands = [...remoteCommands, 'provision', 'configure-seo', 'setup'];
    if (project._isExample && exampleUnsafeCommands.includes(command)) {
      throw new Error('Copy project.example.json to project.json and fill site values before running this command');
    }
    const initializesSsh = command === 'ssh' && firstValue(args) === 'setup';
    const emailReadOnly = command === 'email-setup' && (args.includes('--check') || !argValue(args, '--mailbox') || !argValue(args, '--notify-to'));
    if (remoteCommands.includes(command) && !ssh && !initializesSsh && !emailReadOnly) throw new Error('Complete project.json ssh before running remote commands' + (['media', 'content'].includes(command) ? '; for explicit local media/content/navigation import, use node scripts/lab.mjs --project <site-dir> --port <free-port> --with-content' : ''));
    const base = `https://${project.domain}`;

    if (command === 'plan') {
      const action = firstValue(args);
      if (args.includes('--published')) {
        const additions = [];
        const usage = 'usage: plan inspect --published | plan sync --published --add <path> [--add <path>]';
        if (!['inspect', 'sync'].includes(args[0]) || args.filter(arg => arg === '--published').length !== 1) throw new Error(usage);
        for (let index = 1; index < args.length; index++) {
          if (args[index] === '--published') continue;
          if (args[index] !== '--add' || action !== 'sync' || !args[index + 1] || args[index + 1].startsWith('--')) throw new Error(usage);
          additions.push(args[++index]);
        }
        if (action === 'sync' && !additions.length) throw new Error(usage);
        const wp = dependencies.publishedReader ?? ((args, options) => ssh.wp(args, options));
        const report = action === 'sync' ? await syncPublishedSitePlanRoutes(root, project, {wp, additions}) : await inspectPublishedSitePlan(root, project, {wp});
        if (json) outputResult(report, json, logger);
        else {
          logger(`Published metadata ${report.status}: ${report.inventory.routes.length} route(s)`);
          logger('  Scope: registered public objects and native entries; rendered pages not verified');
          for (const path of report.proposedAdditions) logger(`  CANDIDATE ${path}`);
          for (const path of report.unconfirmedAbsent) logger(`  KEEP ${path} (not observed; withdrawal unconfirmed)`);
          for (const gap of report.gaps) logger(`  GAP ${gap.code}`);
          if (report.writes.length) logger(`  UPDATED ${report.writes.join(', ')}`);
        }
        return action === 'sync' ? (report.pass ? 0 : 1) : (report.canProposeAdditions ? 0 : 1);
      }
      if (!['inspect', 'sync'].includes(action) || args.some(arg => !['inspect', 'sync', '--design'].includes(arg))
        || action === 'inspect' && args.includes('--design')) throw new Error('usage: plan inspect | plan sync [--design]');
      const report = action === 'sync' ? syncSitePlanRoutes(root, project, {syncDesign: args.includes('--design')}) : inspectSitePlan(root, project);
      if (json) outputResult({ready: report.ready, routes: report.routes, gaps: report.gaps, writes: report.writes,
        plannedRoutes: report.plannedRoutes, routeChanges: report.routeChanges, excludedRecords: report.excludedRecords,
        readinessScope: report.readinessScope, liveInventory: report.liveInventory}, json, logger);
      else {
        logger(`Site plan ${report.ready ? 'ready' : 'incomplete'}: ${report.routes.length} route(s), ${report.gaps.length} gap(s)`);
        logger('  Scope: source inputs; published WordPress inventory not inspected');
        for (const path of report.routeChanges.added) logger(`  ADD ${path}`);
        for (const path of report.routeChanges.proposedRemoval) logger(`  KEEP ${path} (absent from local input; withdrawal unconfirmed)`);
        if (report.writes) logger(`  UPDATED ${report.writes.join(', ')}`);
        for (const gap of report.gaps) logger(`  GAP ${gap}`);
      }
      return action === 'sync' || report.ready ? 0 : 1;
    }

    if (command === 'acf') {
      assertSourceMode(project, command);
      if (args[0] !== 'pro' || args[1] !== 'use') throw new Error('usage: acf pro use --zip <local-acf-pro.zip>');
      const zip = optionValue(args, '--zip');
      if (!zip) throw new Error('acf pro use requires --zip <local-acf-pro.zip>');
      const result = prepareAcfProProject(root, project, zip);
      outputResult({...result, licenseActivation: 'Complete separately for each site'}, json, logger);
      return 0;
    }

    if (command === 'provision') {
      assertSourceMode(project, command);
      const deployArgs = ['--with-media', '--with-content', ...(previewUrl ? ['--preview-url', previewUrl] : [])];
      if (!args.includes('--no-deploy')) {
        assertDeployReady(root, project, deployArgs);
        const report = await runCheck({...site, base}, json, logger, previewUrl);
        if (!report.pass) {outputResult(report, json, logger); throw new Error('local quality gates failed before Hostinger provisioning');}
        if (project.requiredPlugins.includes('advanced-custom-fields-pro')) verifyAcfProProjectArchive(root, project);
      } else if (project.sitePlan) {
        const readiness = inspectSitePlan(root, project);
        if (!readiness.ready) throw new Error(`Site plan is incomplete:\n${readiness.gaps.join('\n')}`);
      }
      const result = await (dependencies.provisionHostinger ?? provisionHostinger)(root, project, args, {execFile: execFileSync, logger});
      const sshArgs = ['--account-key'];
      if (args.includes('--no-install-key')) sshArgs.push('--no-install-key');
      const sshSetup = await (dependencies.setupProjectSsh ?? setupProjectSsh)(root, loadProject(root), sshArgs, {
        exec: execFileSync,
        openUrl: openExternalUrl,
        logger: json ? () => {} : logger,
      });
      if (!sshSetup.pass) throw new Error('Hostinger account SSH setup is incomplete; follow the fallback steps above.');
      result.sshSetup = sshSetup;
      const provisionedProject = loadProject(root);
      if (provisionedProject.seo?.initialIndexing === 'noindex') {
        const provisionedSsh = createSSH(provisionedProject, {execFile: execFileSync});
        result.indexing = await withOperationLock(provisionedProject, provisionedSsh, {operation: 'initial-indexing', root}, async () => {
          const state = prepareReviewIndexing(root, provisionedProject, provisionedSsh);
          if (state.scope === 'first-publish-review') {
            const cache = clearHostingerCache(provisionedProject, {execFile: execFileSync});
            logger(`  ${cache.pass ? 'OK' : 'WARN'} Hostinger cache ${cache.detail}`);
          }
          logger(indexingReminder(provisionedProject, state));
          return state;
        });
      }
      if (args.includes('--no-deploy')) {
        // Even without a full deploy, required plugins must be installed and active.
        const freshProject = loadProject(root);
        const freshSsh = createSSH(freshProject, {execFile: execFileSync});
        await backupProject(root, freshProject, freshSsh, logger);
        await syncRemotePlugins(freshProject, freshSsh, logger, {projectRoot: root});
        outputResult(result, json, logger);
        return 0;
      }
      logger('\nContinuing with first deployment');
      return main(['--project', root, 'deploy', ...deployArgs], logger, errors, dependencies);
    }
    if (command === 'configure-seo') {
      assertSourceMode(project, command);
      if (!ssh) throw new Error('SSH configuration is required for Rank Math');
      const formalRelease = args.some(arg => /^--release(?:=|$)/.test(arg));
      if (formalRelease || args.includes('--prepare-review')) {
        if (formalRelease && args.includes('--prepare-review') || args.some(arg => /^(--post-type|--taxonomy)(=|$)/.test(arg))) throw new Error('Native indexing operations cannot be combined with SEO setup/type changes');
        const releaseArgument = optionValue(args, '--release');
        const checklist = formalRelease ? readReleaseChecklist(resolve(root, releaseArgument && !releaseArgument.startsWith('--') ? releaseArgument : 'docs/release-checklist.json'), project) : null;
        assertNoPendingCodeUpdates(root, project);
        const result = await withOperationLock(project, ssh, {operation: formalRelease ? 'formal-release' : 'initial-indexing', root}, async () => {
          if (formalRelease) return releaseSiteIndexing(root, project, ssh, checklist, {
            fetchImpl: dependencies.fetchImpl,
            clearCache: () => (dependencies.clearHostingerCache ?? clearHostingerCache)(project, {execFile: execFileSync}), logger: json ? () => {} : logger,
          });
          const state = prepareReviewIndexing(root, project, ssh, {explicit: true});
          const cache = (dependencies.clearHostingerCache ?? clearHostingerCache)(project, {execFile: execFileSync});
          if (!json) logger(indexingReminder(project, state));
          return {...state, cache};
        });
        outputResult(result, json, logger);
        return 0;
      }
      if (args.some(arg => /^(--post-type|--taxonomy)(=|$)/.test(arg))) {
        const selected = {postTypes: (optionValue(args, '--post-type') ?? '').split(',').filter(Boolean),
          taxonomies: (optionValue(args, '--taxonomy') ?? '').split(',').filter(Boolean)};
        rankMathScopeConfig(project, selected);
        const backup = await backupProject(root, project, ssh, logger);
        const result = configureRankMathScope(project, ssh, selected, {logger});
        const cache = clearHostingerCache(project, {execFile: execFileSync});
        logger(`  ${cache.pass ? 'OK' : 'WARN'} Hostinger cache ${cache.detail}`);
        outputResult({...result, backup: backup.manifest.id, scope: 'selected-types'}, json, logger);
        return 0;
      }
      const backup = await backupProject(root, project, ssh, logger);
      configureWordPress(project, ssh, logger);
      await syncRemotePlugins(project, ssh, logger, {projectRoot: root});
      configureRankMath(project, ssh, {logger});
      const cache = clearHostingerCache(project, {execFile: execFileSync});
      logger(`  ${cache.pass ? 'OK ' : 'WARN'} Hostinger cache ${cache.detail}`);
      await verifyRankMath(project, ssh, {logger});
      outputResult({pass: true, backup: backup.manifest.id}, json, logger);
      return 0;
    }
    if (command === 'setup') {
      assertSourceMode(project, command);
      if (!ssh) throw new Error('SSH configuration is required for setup');
      const backup = await backupProject(root, project, ssh, logger);
      configureWordPress(project, ssh, logger);
      await syncRemotePlugins(project, ssh, logger, {projectRoot: root});
      configureRankMath(project, ssh, {logger});
      outputResult({pass: true, backup: backup.manifest.id}, json, logger);
      return 0;
    }
    if (command === 'edit-page') {
      await editPage(site, args, logger);
      return 0;
    }
    if (command === 'post') {
      if (firstValue(args) !== 'push') throw new Error('usage: harness post push <article.json>');
      await pushPost(site, args.slice(1), logger);
      return 0;
    }
    if (command === 'nav') {
      const sub = firstValue(args);
      const rest = args.slice(1);
      if (sub === 'block') {
        const action = firstValue(rest);
        if (action === 'plan') {
          const result = await planBlockNavigation(site, rest.slice(1), logger);
          outputResult({
            ...result,
            summary: `Planned wp_navigation ${result.navigationId} for ${result.route}; apply with --plan ${result.planId}`,
          }, json, logger);
        } else if (action === 'apply') {
          const result = await applyBlockNavigation(site, rest.slice(1), logger);
          outputResult({
            ...result,
            summary: `${result.action === 'noop' ? 'No change needed' : 'Updated'} wp_navigation ${result.navigationId}; live labels verified`,
          }, json, logger);
        } else {
          throw new Error('usage: nav block plan --route </path/> --file <links.json> [--navigation <id>] | nav block apply --plan <id>');
        }
      } else if (sub === 'add') await navAdd(site, rest, logger);
      else if (sub === 'remove') await navRemove(site, rest, logger);
      else throw new Error('usage: nav add|remove ... or nav block plan|apply');
      return 0;
    }
    if (command === 'template') {
      if (firstValue(args) !== 'assign') throw new Error('usage: harness template assign <slug> --template <file.php> [--post-type page]');
      await assignTemplate(site, args.slice(1), logger);
      return 0;
    }

    if (command === 'block-template') {
      const sub = firstValue(args);
      const rest = args.slice(1);
      if (sub === 'plan') {
        const result = await planBlockTemplate(site, rest, logger);
        outputResult({
          ...result,
          summary: `Planned ${result.target.kind} ${result.target.slug} for ${result.route}; apply with --plan ${result.planId}`,
        }, json, logger);
      } else if (sub === 'apply') {
        const result = await applyBlockTemplate(site, rest, logger);
        outputResult({
          ...result,
          summary: `${result.action === 'noop' ? 'No change needed' : 'Updated'} ${result.target.kind} ${result.target.slug}; live text verified`,
        }, json, logger);
      } else {
        throw new Error('usage: block-template plan --route </path/> (--part <slug>|--template <slug>) --file <patch.json> | block-template apply --plan <id>');
      }
      return 0;
    }

    if (command === 'builder') {
      const sub = firstValue(args);
      if (sub === 'install') {
        const result = await installBuilderCore(root, project, ssh, {
          sourceDir: resolve(repositoryRoot, 'harness/assets/wordpress-builder-core'),
          backup: !args.includes('--skip-backup'),
          withAcf: !args.includes('--without-acf'),
          logger,
        });
        outputResult(result, json, logger);
        return 0;
      }
      if (sub === 'status') {
        const pluginRows = JSON.parse(ssh.wp(['plugin', 'list', '--format=json']));
        const builderPlugin = pluginRows.find(plugin => plugin.name === 'wordpress-builder-core');
        const inventory = await inspectRemoteWordPress(project, {exec: execFileSync});
        const payload = {
          mode: project.mode,
          pluginInstalled: Boolean(builderPlugin),
          pluginActive: builderPlugin?.status === 'active',
          contentTypes: {
            builderProject: inventory.publicPostTypes.includes('builder_project'),
            builderService: inventory.publicPostTypes.includes('builder_service'),
          },
          renderingSystem: inventory.renderingSystem,
          navigation: inventory.navigation,
          authoringSystems: inventory.authoringSystems,
          pageBuilder: inventory.pageBuilder,
        };
        if (!json) {
          logger(`\n=== MJ-WP-builder Core ===`);
          logger(`Mode: ${payload.mode}`);
          logger(`Plugin installed/active: ${payload.pluginInstalled ? 'yes' : 'no'} / ${payload.pluginActive ? 'yes' : 'no'}`);
          logger(`Project CPT: ${payload.contentTypes.builderProject ? 'ready' : 'missing'}, ${payload.contentTypes.builderService ? 'ready' : 'missing'}`);
          logger(`Rendering system: ${payload.renderingSystem}`);
          logger(`Navigation: ${payload.navigation}`);
        }
        outputResult(payload, json, logger);
        return payload.pluginActive && payload.contentTypes.builderProject && payload.contentTypes.builderService ? 0 : 1;
      }
      if (sub === 'form' && args[1] === 'install') {
        const result = await installBuilderForm(site, args.slice(2), logger);
        outputResult({
          ...result,
          summary: `Builder RFQ form ${result.action}: ${result.shortcode}; notify ${result.notificationTo}`,
        }, json, logger);
        return 0;
      }
      if (sub === 'page') {
        const action = args[1];
        const rest = args.slice(2);
        if (action === 'plan') {
          const result = await planBuilderPage(site, rest, logger);
          outputResult({
            ...result,
            summary: `Planned ${result.action} ${result.type}:${result.slug}; apply with --plan ${result.planId}`,
          }, json, logger);
        } else if (action === 'apply') {
          const result = await applyBuilderPage(site, rest, logger);
          outputResult({
            ...result,
            summary: `${result.action === 'noop' ? 'No change needed' : result.action === 'create' ? 'Created' : 'Updated'} ${result.url}`,
          }, json, logger);
        } else {
          throw new Error('usage: builder page plan --file <builder-page.json> | builder page apply --plan <id>');
        }
        return 0;
      }
      throw new Error('usage: builder install|status|form install|page plan|page apply');
    }
    if (command === 'credentials') {
      const sub = firstValue(args) ?? 'show';
      const rest = args.filter(item => item !== sub);
      if (sub === 'show') await showCredentials(site, rest, logger);
      else if (sub === 'rotate') await rotateCredentials(site, rest, logger);
      else throw new Error('usage: harness credentials show|rotate [--json]');
      return 0;
    }
    if (command === 'audit-fields') {
      const report = await auditFields(site, json ? [...args, '--json'] : args, logger);
      return report.pass ? 0 : 1;
    }
    if (command === 'smtp') {
      const sub = firstValue(args);
      const rest = args.slice(1);
      if (sub === 'configure') await configureSmtp(site, rest, logger, requestSecret);
      else if (sub === 'test') await testSmtp(site, rest, logger);
      else throw new Error('usage: harness smtp configure|test');
      return 0;
    }
    if (command === 'email-setup') {
      const mailbox = argValue(args, '--mailbox');
      const notifyTo = argValue(args, '--notify-to');
      if (args.includes('--mailbox-pass')) {
        throw new Error('Do not pass mailbox passwords as command-line arguments. Rerun without --mailbox-pass to enter the password through the hidden terminal prompt.');
      }
      if (!mailbox || !notifyTo) {
        printEmailSetupGuide(project, logger);
        return 0;
      }
      const result = await setupEmailRoute(site, args, json ? () => {} : logger, {client: dependencies.hostingerMail, requestSecret});
      outputResult(result, json, logger);
      return result.pass ? 0 : 2;
    }
    if (command === 'config') {
      logger(JSON.stringify({...project, ssh: {...project.ssh, keyPath: project.ssh ? '[redacted]' : undefined}}, null, 2));
      return 0;
    }
    if (command === 'editor-audit') {
      const report = auditEditorPatterns(root, project);
      if (!json) {
        logger(`  ${report.pass ? 'OK ' : 'FAIL'} ${report.name}`);
        for (const check of report.checks) logger(`    ${check.pass ? 'OK ' : 'FAIL'} ${check.name}${check.detail ? ` -- ${check.detail}` : ''}`);
        for (const problem of report.problems ?? []) logger(`    FAIL ${problem.name}: ${problem.issue}`);
      }
      outputResult(report, json, logger);
      return report.pass ? 0 : 1;
    }

    if (command === 'project') {
      if (firstValue(args) !== 'inspect') throw new Error('usage: project inspect [--json] [--routes /,/about/ | --route-set core]');
      const routes = optionValue(args, '--routes');
      const routeSet = optionValue(args, '--route-set');
      const inventory = await inspectRemoteWordPress(project, {exec: execFileSync, routes, routeSet});
      if (inventory.routeShapes) saveRemoteRouteShapes(root, project, inventory);
      const routeCount = inventory.routeShapes?.routes.length ?? 0;
      const summary = `Inspected ${inventory.activeTheme || 'unknown theme'}${routeCount ? `; ${routeCount} route shape(s), ${inventory.routeShapes.routes.filter(route => route.confidence === 'high').length} high confidence` : ''}`;
      outputResult({...inventory, summary}, json, logger);
      return 0;
    }

    if (command === 'cms-audit') {
      const remote = await collectCmsAudit({ssh}, project);
      const report = auditCmsModel(remote, project);
      if (!json) {
        if (report.pass) logger(`  OK  CMS model audit: ${report.checks.length} checks, no blocking findings; ${report.warnings?.length ?? 0} review notes`);
        for (const problem of report.problems.slice(0, 100)) {
          const subject = [problem.kind, problem.name, problem.term, problem.post].filter(Boolean).join(':');
          logger(`    FAIL ${subject}${problem.field ? ` field "${problem.field}"` : ''} — ${problem.issue}`);
        }
        for (const warning of (report.warnings ?? []).slice(0, 30)) {
          const subject = [warning.kind, warning.name, warning.term, warning.post].filter(Boolean).join(':');
          logger(`    WARN ${subject}${warning.field ? ` field "${warning.field}"` : ''} — ${warning.issue}`);
        }
      }
      outputResult(report, json, logger);
      return report.pass ? 0 : 1;
    }
    if (command === 'doctor') {
      const result = await commandDoctor(site, json, logger);
      outputResult(result, json, logger);
      return result.pass ? 0 : 1;
    }
    if (command === 'check') {
      const result = await runCheck({...site, base}, json, logger, previewUrl);
      outputResult(result, json, logger);
      return result.pass ? 0 : 1;
    }
    if (command === 'backup') {
      const backup = await backupProject(root, project, ssh, logger);
      outputResult({...backup.manifest, backupDir: backup.backupDir}, json, logger);
      return 0;
    }
    if (command === 'media' || command === 'content') {
      assertSourceMode(project, command);
      assertNoPendingCodeUpdates(root, project);
      const map = await withOperationLock(project, ssh, {operation: command, root}, async lease => {
        assertNoPendingCodeUpdates(root, project);
        assertCodeIdle(project, ssh);
        const guarded = createUpdateTransport(project, ssh, lease);
        await backupProject(root, project, guarded, logger);
        if (command === 'media') return importMedia(root, project, guarded, {force: args.includes('--force'), logger});
        await seedContent(root, project, guarded, logger, {
          rebuildNav: args.includes('--with-nav'),
          replaceContent: args.includes('--replace-content'),
        });
      });
      if (command === 'media') outputResult({pass: true, count: Object.keys(map).length}, json, logger);
      return 0;
    }
    if (command === 'verify') {
      if (!project.domain) throw new Error('project.domain is empty');
      const pages = await verifyPages(base, project.livePages, project.contentMarkers, {redirects: project.routeRedirects});
      const database = await verifyDatabase(project, {
        wp: input => ssh.wp(input),
        blankMedia: isBlankMediaContract(root, project),
        managedMediaIds: managedMediaIds(root, project),
      });
      const seo = project.requiredPlugins.includes('seo-by-rank-math') ? await verifyRankMath(project, ssh) : {pass: true};
      const release = readProjectEvidence(root, project).verification.find(item => item.kind === 'release');
      const indexing = typeof seo.state?.blogPublic === 'number' ? {allowed: seo.state.blogPublic === 1,
        instructions: indexingReminder(project, {allowed: seo.state.blogPublic === 1}, release)} : undefined;
      const result = {pass: pages.pass && database.pass && seo.pass, pages, database, seo, indexing};
      saveVerificationEvidence(root, project, 'verify', result);
      if (!json) {
        printPages(pages, logger);
        for (const line of contentCountLines(database)) logger(`  ${line}`);
        if (indexing) logger(indexing.instructions);
      }
      outputResult(result, json, logger);
      return result.pass ? 0 : 1;
    }
    if (command === 'verify-form') {
      if (!project.domain) throw new Error('project.domain is empty');
      let result;
      if (args[0] === 'prepare') {
        const fieldsArg = optionValue(args, '--fields');
        const attributionFile = optionValue(args, '--attribution-file');
        const attachmentsFile = optionValue(args, '--attachments-file');
        result = await (dependencies.prepareRfqVerification ?? prepareRfqVerification)({
          root, project, base, route:optionValue(args, '--route') ?? '/contact/',
          formId:Number(optionValue(args, '--form-id') ?? 0),
          fields:fieldsArg ? JSON.parse(fieldsArg) : undefined,
          markerField:optionValue(args, '--marker-field'),
          markerEmailField:optionValue(args, '--marker-email-field'),
          expectedAttribution:attributionFile ? JSON.parse(readFileSync(resolve(attributionFile), 'utf8')) : null,
          attributionUnavailableReason:optionValue(args, '--attribution-unavailable') ?? null,
          attachments:attachmentsFile ? JSON.parse(readFileSync(resolve(attachmentsFile), 'utf8')) : null,
          requireAttribution:project.inquiryAttribution?.required === true || args.includes('--attribution'),
          wp:input => ssh.wp(input),
        });
        if (!json) {
          if (result.pass) logger(`Intent saved only: operation ${result.operationId}; private expectations: ${result.preparationFile}`);
          else logger(`FAIL ${result.reason}`);
          logger('Use the prepared fields for one authorized browser submission, then read back the same operation; never automatically resubmit.');
          if (result.attributionUnavailableReason) logger('PENDING: attribution remains required and unverified; matched entry readback will be partial (exit 2).');
        }
      } else {
        result = await (dependencies.readbackRfqVerification ?? readbackRfqVerification)({root, project, base,
          operationId:optionValue(args, '--operation'), wp:input => ssh.wp(input),
          countTimeoutMs:Number(optionValue(args, '--readback-timeout') ?? 20000)});
        saveVerificationEvidence(root, project, 'verify-form', result);
        if (!json) {
          logger(`${result.pass ? 'OK' : result.status === 'partial' ? 'PARTIAL' : 'FAIL'} exact WordPress entry: ${result.databaseStatus}; operation ${result.operationId}`);
          if (result.reason) logger(result.reason);
          logger('PENDING: verify browser confirmation, native admin display and matching recipient inbox separately.');
        }
      }
      outputResult(result, json, logger);
      return result.pass ? 0 : result.status === 'partial' && result.entryPass === true ? 2 : 1;
    }
    if (command === 'update') {
      assertSourceMode(project, command);
      const request = updateRequest(args);
      const dependencies = {
        check: () => runCheck({...site, base}, json, logger),
        logger: json ? () => {} : logger,
      };
      const result = request.action === 'recover' ? await recoverCodeUpdate(site, request.id, dependencies, request)
        : await updateCode(site, request.scope, dependencies);
      outputResult(result, json, logger);
      return 0;
    }
    if (command === 'deploy') {
      assertSourceMode(project, command);
      assertDeployReady(root, project, args);
      const report = await runCheck({...site, base}, json, logger, previewUrl);
      if (!report.pass) {outputResult(report, json, logger); throw new Error('local quality gates failed');}
      if (!ssh) throw new Error('SSH configuration is required before deploy');
      releaseLock = acquireOperationLock(project, ssh, {operation: command, root});
      assertNoPendingCodeUpdates(root, project);
      const deploySsh = (dependencies.transport ?? createUpdateTransport)(project, ssh, releaseLock);
      deploySsh.assertIdle();
      logger(`\nDeploying ${project.title} -> ${project.domain}`);
      const {version} = preflightRemoteWordPress(project, deploySsh);
      logger(`  OK  SSH/WP-CLI preflight (WordPress ${version})`);
      preflightRemotePlugins(project, deploySsh, root);
      const initialIndexing = prepareReviewIndexing(root, project, deploySsh);
      if (initialIndexing.scope === 'first-publish-review') {
        const cache = clearHostingerCache(project, {execFile: execFileSync});
        logger(`  ${cache.pass ? 'OK' : 'WARN'} Hostinger cache ${cache.detail}`);
      }
      const backup = await backupProject(root, project, deploySsh, logger, {captureCodeState:true});
      let codeSyncStarted = false;
      try {
        await syncRemotePlugins(project, deploySsh, logger, {projectRoot: root});
        // A lost sync response can follow a partial upload. Mark it before the
        // first code write; dependency installation alone cannot require code recovery.
        codeSyncStarted = true;
        await syncCode(root, project, deploySsh, logger);
        configureWordPress(project, deploySsh, logger);
        configureRankMath(project, deploySsh, {logger});
        await importMedia(root, project, deploySsh, {force: args.includes('--with-media'), logger});
        if (project.seed.enabled && !args.includes('--skip-content') && (args.includes('--with-content') || args.includes('--with-nav') || !existsSync(join(root, '.seed-state.json')))) {
          const rebuildNav = !existsSync(join(root, '.seed-state.json')) || args.includes('--with-nav');
          await seedContent(root, project, deploySsh, logger, {rebuildNav, replaceContent: args.includes('--replace-content')});
        }
        const cache = clearHostingerCache(project, {execFile: execFileSync});
        logger(`  ${cache.pass ? 'OK ' : 'WARN'} Hostinger cache ${cache.detail}`);
        const verification = await verifyPages(base, project.livePages, project.contentMarkers, {redirects: project.routeRedirects});
        const database = await verifyDatabase(project, {
        wp: input => deploySsh.wp(input, {operation: 'read'}),
        wpRetries: 0,
        blankMedia: isBlankMediaContract(root, project),
        managedMediaIds: managedMediaIds(root, project),
      });
        await verifyDeploymentSeo(project,ssh,logger,dependencies.verifyRankMath);
        const indexing = readNativeIndexing(project, deploySsh);
        for (const line of contentCountLines(database)) logger(`    ${line}`);
        if (!verification.pass || !database.pass) {
          for (const page of verification.results.filter(item => !item.pass)) {
            logger(`    FAIL ${page.path}: ${page.detail ?? `status ${page.status}, H1 ${page.h1}, skips ${page.skips}`}`);
          }
          throw new Error('remote verification failed');
        }
        for (const page of verification.results) logger(`    OK ${page.path}: ${page.status}, H1 ${page.h1}, skips ${page.skips}`);
        recordCodeBaseline(root, project, inspectCodeFingerprint(root, project, deploySsh, 'code'));
        writeFileSync(join(root, '.deploy-state.json'), JSON.stringify({
          deployedAt: new Date().toISOString(),
          domain: project.domain,
          backup: backup.manifest.id,
        }, null, 2));
        logger(`\nOK: deploy complete: ${base}`);
        const priorRelease = readProjectEvidence(root, project).verification.find(item => item.kind === 'release');
        logger(indexingReminder(project, indexing, priorRelease));
        return 0;
      } catch (error) {
        logger('  WARN deployment failed; applying project recovery policy');
        try {
          deploySsh.assertIdle();
          await recoverDeployment(root, project, deploySsh, backup.backupDir, logger, {codeSyncStarted});
        } catch (rollbackError) {
          logger(`  FAIL rollback failed: ${rollbackError.message}`);
        }
        throw error;
      }
    }
    if (command === 'status') {
      const database = await verifyDatabase(project, {wp: input => ssh.wp(input, {operation: 'read'}), wpRetries: 0});
      const plugins = JSON.parse(ssh.wp(['plugin', 'list', '--status=active', '--format=json'], {operation: 'read'})).map(plugin => plugin.name);
      const evidence = readProjectEvidence(root, project);
      const nativeIndexing = readNativeIndexing(project, ssh);
      const release = evidence.verification.find(item => item.kind === 'release');
      const indexing = {...nativeIndexing, formalRelease: nativeIndexing.allowed && release?.pass && release.contractState === 'matches-local-contract' ? 'recorded' : 'pending',
        instructions: indexingReminder(project, nativeIndexing, release)};
      const payload = {domain: project.domain, content: database.results, contentCounts: database, activePlugins: plugins, evidence, indexing};
      if (!json) {
        logger(`\n=== ${project.title} ===\nLive: ${base}`);
        for (const line of contentCountLines(database)) logger(line);
        logger(`Active plugins: ${plugins.join(', ')}`);
        logger(`Search indexing: ${indexing.allowed ? 'allowed' : 'disabled'}; formal release: ${indexing.formalRelease}`);
        logger(indexing.instructions);
        logger(`Last update: ${payload.evidence.lastUpdate?.status ?? 'not-recorded'}`);
        for (const receipt of payload.evidence.verification) {
          logger(`${receipt.kind}: ${receipt.pass ? 'passed' : 'failed'} (${receipt.contractState}, ${receipt.at}); manual acceptance remains separate`);
          if (receipt.kind === 'verify') logger(`  Recorded content counts: ${receipt.checks?.contentCounts?.status ?? 'not-recorded (legacy receipt)'}`);
        }
      } else outputResult(payload, json, logger);
      return database.pass ? 0 : 1;
    }
    if (command === 'rollback') {
      assertSourceMode(project, command);
      const id = firstValue(args);
      if (!id || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) || id === '..') throw new Error('usage: harness rollback <backup-id>');
      if (!permitsDatabaseRestore(project)) throw new Error('Database rollback requires an explicitly disposable test project; production inquiries must be preserved');
      releaseLock = acquireOperationLock(project, ssh, {operation: command, root});
      await restoreFiles(project, ssh, resolve(root, '.backups', id), logger);
      return 0;
    }
    if (command === 'cache') {
      const result = clearHostingerCache(project, {execFile: execFileSync});
      outputResult(result, json, logger);
      return result.pass ? 0 : 1;
    }
    if (command === 'wp') {
      if (args.length === 0) throw new Error('usage: harness wp <wp-cli arguments>');
      logger(ssh.wp(args));
      return 0;
    }
    if (command === 'ssh') {
      if (firstValue(args) === 'setup') {
        const report = await (dependencies.setupProjectSsh ?? setupProjectSsh)(root, project, args, {
          exec: execFileSync,
          openUrl: openExternalUrl,
          logger: json ? () => {} : logger,
        });
        outputResult(report, json, logger);
        return report.pass ? 0 : 2;
      }
      if (firstValue(args) === 'open') {
        const url = `https://hpanel.hostinger.com/websites/${project.domain}/advanced/ssh-access?redirectLocation=side_menu`;
        openExternalUrl(url);
        logger(url);
        return 0;
      }
      execFileSync('ssh', ssh.baseArgs, {stdio: 'inherit'});
      return 0;
    }
    if (command === 'open') {
      const url = `https://hpanel.hostinger.com/websites/${project.domain}/advanced/ssh-access?redirectLocation=side_menu`;
      if (process.platform === 'darwin') execFileSync('open', [url], {stdio: 'pipe'});
      logger(url);
      return 0;
    }

    errors(`Unknown command: ${command}\n`);
    logger(HELP);
    return 2;
  } catch (error) {
    errors(`FAIL ${error.message}`);
    if (process.env.HARNESS_DEBUG && error.stack) errors(error.stack);
    return 1;
  } finally {
    if (releaseLock) {
      try { releaseLock(); } catch (error) { errors(`WARN target lock release failed: ${error.message}`); }
    }
  }
}
// Node resolves module symlinks; compare file identities so the retained
// root alias executes too, while importing this module remains side-effect free.
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await main();
}
