import {fileURLToPath} from 'node:url';

const managedContentContract = {prechecks: ['record-editor-ownership', 'managed-field-drift'], postchecks: ['managed-fields', 'native-author'], recovery: 'prior-existing-fields-if-operation-owned', manualAcceptance: ['rendered-content', 'CMS-editing']};
const executionContracts = {
  'edit-page': managedContentContract,
  'post push': managedContentContract,
  update: {prechecks: ['owned-source', 'no-unfinished-update', 'complete-local-check', 'target-identity', 'active-plugin-pins', 'target-lock', 'remote-command-idle', 'remote-code-drift', 'backup'], postchecks: ['original-routes', 'same-origin-assets'], recovery: 'selected-owned-code-no-sql', manualAcceptance: ['visual', 'CMS-editing', 'migration-review']},
  'update recover': {prechecks: ['owned-source', 'original-operation-and-target', 'target-lock', 'remote-command-idle', 'backup-checksums', 'recorded-file-state'], postchecks: ['selected-file-readback', 'original-routes', 'same-origin-assets', 'linked-recovery-record'], recovery: 'selected-owned-code-no-sql', manualAcceptance: ['visual', 'CMS-editing', 'migration-review']},
  deploy: {prechecks: ['owned-source', 'no-unfinished-update', 'target-identity', 'site-plan-if-declared', 'complete-local-check', 'declared-local-preview-if-supplied', 'plugin-contract', 'target-lock', 'prior-guarded-code-command-idle', 'backup'], postchecks: ['original-routes', 'same-origin-assets', 'declared-content-counts', 'declared-Rank-Math-frontend-and-sitemap'], recovery: 'project-recovery-policy', manualAcceptance: ['visual', 'CMS-editing', 'form-and-inbox']},
  media: {prechecks: ['owned-source', 'no-unfinished-update', 'target-lock', 'remote-command-idle', 'backup', 'destination-media-map'], postchecks: ['imported-attachment-type-and-bytes', 'confirmed-local-map'], recovery: 'read-only-reconciliation-no-unknown-write-replay', manualAcceptance: ['selective-field-binding', 'original-page-media']},
  content: {prechecks: ['owned-source', 'no-unfinished-update', 'target-lock', 'remote-command-idle', 'backup', 'explicit-seed-replacement-if-needed', 'destination-media-map'], postchecks: ['confirmed-local-seed-state'], recovery: 'scoped-content-reconciliation-no-automatic-sql-restore', manualAcceptance: ['affected-fields-and-relationships', 'CMS-editing', 'original-routes', 'existing-business-data']},
  rollback: {prechecks: ['owned-source', 'explicit-disposable-test-policy', 'backup-checksums', 'target-lock'], postchecks: ['WordPress-core', 'cache-flush'], recovery: 'staged-current-files-and-database', manualAcceptance: ['affected-routes', 'media', 'form']},
  'smtp configure': {prechecks: ['mail-transport-conflicts', 'plugin-pin', 'hidden-secret', 'target-lock', 'private-config-and-settings-snapshot'], postchecks: ['connection-readback'], recovery: 'config-settings-and-transport', manualAcceptance: ['inbox-receipt']},
  'email-setup': {prechecks: ['active-mail-order-for-sender-domain', 'existing-mailbox-and-forwarders', 'confirmed-capacity-before-creation', 'private-creation-intent', 'explicit-form-on-custom-site'], postchecks: ['mailbox-and-forwarder-readback', 'SMTP-connection-and-form-recipient'], recovery: 'readback-before-retry-no-password-reset-or-automatic-deletion', manualAcceptance: ['destination-confirmation', 'form-notification-inbox', 'external-mail-forwarding-inbox', 'mail-DNS']},
  'email-setup --check': {prechecks: ['active-mail-order-for-sender-domain'], postchecks: ['mailbox-and-forwarder-readback'], recovery: 'read-only', manualAcceptance: ['form-notification-inbox', 'external-mail-forwarding-inbox', 'mail-DNS']},
  'verify-form prepare': {prechecks:['rendered-form-identity', 'native-confirmation-settings', 'starter-mail-route-if-applicable', 'actual-attribution-expectation-or-explicit-tool-limitation'], postchecks:['private-pre-submit-intent', 'unique-marker', 'entry-watermark'], recovery:'retain-original-operation; no-browser-or-send', manualAcceptance:['Agent-owned-single-submit', 'browser-confirmation', 'all-inquiry-form-coverage']},
  'verify-form readback': {prechecks:['prepared-operation', 'unchanged-target-and-contract'], postchecks:['exact-new-entry', 'declared-attribution-exact-fields-or-not-verified', 'duplicate-entry-detection'], recovery:'read-only-reconcile-same-operation; never-resubmit', manualAcceptance:['browser-confirmation', 'entry-admin-display', 'matching-inbox-notification']},
  verify: {prechecks: ['target-domain', 'project-contract'], postchecks: ['original-routes', 'same-origin-assets', 'declared-content-counts', 'SEO-if-declared'], recovery: 'read-only', manualAcceptance: ['visual', 'CMS-editing', 'inbox']},
  'configure-seo --release': {prechecks: ['owned-source', 'target-lock', 'approved-homepage-and-core-categories', 'reviewed-content-and-SEO-titles', 'private-native-option-snapshot'], postchecks: ['native-indexing-enabled', 'reviewed-core-page-output', 'robots-access', 'actual-core-sitemap-coverage'], recovery: 'this-operation-native-option-only-no-SQL', manualAcceptance: ['Google-indexing-separate']},
  'plan sync': {prechecks: ['source-contract', 'valid-site-plan'], postchecks: ['explicit-file-write-list', 'existing-layout-preserved'], recovery: 'local-git-diff', manualAcceptance: []},
  'plan inspect --published': {prechecks: ['source-contract', 'target-identity', 'bounded-published-metadata'], postchecks: ['complete-partial-failed-report', 'existing-routes-retained'], recovery: 'read-only', manualAcceptance: ['rendered-pages-and-assets']},
  'plan sync --published': {prechecks: ['source-contract', 'target-identity', 'complete-published-metadata', 'selected-additions', 'local-project-lock', 'unchanged-config-bytes'], postchecks: ['only-livePages-changed', 'config-readback', 'existing-routes-retained'], recovery: 'local-git-diff-no-automatic-restore', manualAcceptance: ['rendered-pages-and-assets']},
};

export const commandMap = [
  {command: 'configure-seo --release', projectMode: 'source-only', skill: 'MJ-WP-builder-delivery', risk: 'scoped-remote-setting-write', destructive: false},
  {command: 'commands', projectMode: 'not-loaded', skill: 'MJ-WP-builder', risk: 'read-only', destructive: false},
  {command: 'sites list', projectMode: 'not-loaded', skill: 'MJ-WP-builder-setup', risk: 'account-read', destructive: false},
  {command: 'sites status', projectMode: 'not-loaded', skill: 'MJ-WP-builder-setup', risk: 'account-read', destructive: false},
  {command: 'sites status --local', projectMode: 'not-loaded', skill: 'MJ-WP-builder-setup', risk: 'read-only', destructive: false},
  {command: 'init', projectMode: 'not-loaded', skill: 'MJ-WP-builder-setup', risk: 'local-write', destructive: false},
  {command: 'adopt', projectMode: 'creates-external', skill: 'MJ-WP-builder-setup', risk: 'remote-write', destructive: false},
  {command: 'hostinger setup', projectMode: 'any', skill: 'MJ-WP-builder-setup', risk: 'account-read-or-install', destructive: false},
  {command: 'bootstrap', projectMode: 'any', skill: 'MJ-WP-builder-setup', risk: 'environment-write', destructive: false},
  {command: 'doctor', projectMode: 'any', skill: 'MJ-WP-builder-setup', risk: 'read-only', destructive: false},
  {command: 'ssh setup', projectMode: 'any', skill: 'MJ-WP-builder-setup', risk: 'remote-write', destructive: false},
  {command: 'config', projectMode: 'any', skill: 'MJ-WP-builder', risk: 'read-only', destructive: false},
  {command: 'plan inspect', projectMode: 'source-only', skill: 'MJ-WP-builder-setup', risk: 'read-only', destructive: false},
  {command: 'plan sync', projectMode: 'source-only', skill: 'MJ-WP-builder-setup', risk: 'local-write', destructive: false},
  {command: 'plan inspect --published', projectMode: 'source-only', skill: 'MJ-WP-builder-content', risk: 'remote-read', destructive: false},
  {command: 'plan sync --published', projectMode: 'source-only', skill: 'MJ-WP-builder-content', risk: 'local-write-remote-read', destructive: false},
  {command: 'acf pro use', projectMode: 'source-only', skill: 'MJ-WP-builder-setup', risk: 'local-private-package-write', destructive: false},
  {command: 'provision', projectMode: 'source-only', skill: 'MJ-WP-builder-setup', risk: 'account-and-site-write', destructive: true},
  {command: 'project inspect', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'read-only', destructive: false},
  {command: 'builder install', projectMode: 'source-or-external', skill: 'MJ-WP-builder-setup', risk: 'scoped-remote-write', destructive: false},
  {command: 'builder status', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'read-only', destructive: false},
  {command: 'builder form install', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'remote-write-with-backup', destructive: false},
  {command: 'builder page plan', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'local-plan-write', destructive: false},
  {command: 'builder page apply', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'remote-write-with-rollback', destructive: false},
  {command: 'check', projectMode: 'source-or-external', skill: 'MJ-WP-builder-delivery', risk: 'read-only', destructive: false},
  {command: 'backup', projectMode: 'source-or-external', skill: 'MJ-WP-builder-delivery', risk: 'read-only', destructive: false},
  {command: 'status', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'read-only', destructive: false},
  {command: 'edit-page', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'remote-write', destructive: false},
  {command: 'post push', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'remote-write', destructive: false},
  {command: 'nav add|remove', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'remote-write', destructive: false},
  {command: 'nav block plan', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'local-plan-write', destructive: false},
  {command: 'nav block apply', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'remote-write-with-rollback', destructive: false},
  {command: 'block-template plan', projectMode: 'source-or-external', skill: 'MJ-WP-builder-design', risk: 'local-plan-write', destructive: false},
  {command: 'block-template apply', projectMode: 'source-or-external', skill: 'MJ-WP-builder-design', risk: 'remote-write-with-rollback', destructive: false},
  {command: 'template assign', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'remote-write', destructive: false},
  {command: 'cms-audit', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'read-only', destructive: false},
  {command: 'audit-fields', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'read-only', destructive: false},
  {command: 'editor-audit', projectMode: 'source-only', skill: 'MJ-WP-builder-design', risk: 'read-only', destructive: false},
  {command: 'verify', projectMode: 'source-or-external', skill: 'MJ-WP-builder-delivery', risk: 'read-only', destructive: false},
  {command: 'verify-form prepare', projectMode: 'source-or-external', skill: 'MJ-WP-builder-delivery', risk: 'remote-read-private-local-write', destructive: false},
  {command: 'verify-form readback', projectMode: 'source-or-external', skill: 'MJ-WP-builder-delivery', risk: 'remote-read-private-local-write', destructive: false},
  {command: 'update', projectMode: 'source-only', skill: 'MJ-WP-builder-delivery', risk: 'remote-code-write-with-file-recovery', destructive: true},
  {command: 'update recover', projectMode: 'source-only', skill: 'MJ-WP-builder-delivery', risk: 'remote-code-write-with-file-recovery', destructive: true},
  {command: 'deploy', projectMode: 'source-only', skill: 'MJ-WP-builder-delivery', risk: 'remote-write', destructive: true},
  {command: 'media', projectMode: 'source-only', skill: 'MJ-WP-builder-delivery', risk: 'remote-write', destructive: false},
  {command: 'content', projectMode: 'source-only', skill: 'MJ-WP-builder-content', risk: 'remote-write', destructive: true},
  {command: 'setup', projectMode: 'source-only', skill: 'MJ-WP-builder-setup', risk: 'remote-write', destructive: false},
  {command: 'configure-seo', projectMode: 'source-only', skill: 'MJ-WP-builder-delivery', risk: 'remote-write', destructive: false},
  {command: 'rollback', projectMode: 'source-only', skill: 'MJ-WP-builder-delivery', risk: 'remote-write', destructive: true},
  {command: 'cache', projectMode: 'source-or-external', skill: 'MJ-WP-builder-delivery', risk: 'remote-write', destructive: false},
  {command: 'wp', projectMode: 'source-or-external', skill: 'MJ-WP-builder-content', risk: 'depends-on-arguments', destructive: false},
  {command: 'smtp configure', projectMode: 'source-or-external', skill: 'MJ-WP-builder-setup', risk: 'remote-write-with-snapshot', destructive: false},
  {command: 'email-setup', projectMode: 'source-or-external', skill: 'MJ-WP-builder-setup', risk: 'account-mailbox-forwarder-and-site-write-with-test-email', destructive: false},
  {command: 'email-setup --check', projectMode: 'source-or-external', skill: 'MJ-WP-builder-setup', risk: 'account-read', destructive: false},
  {command: 'smtp test', projectMode: 'source-or-external', skill: 'MJ-WP-builder-delivery', risk: 'outbound-test-email', destructive: false},
  {command: 'credentials show', projectMode: 'source-or-external', skill: 'MJ-WP-builder-setup', risk: 'private-credential-read', destructive: false},
  {command: 'ssh open', projectMode: 'source-or-external', skill: 'MJ-WP-builder-setup', risk: 'browser-navigation', destructive: false},
  {command: 'ssh', projectMode: 'source-or-external', skill: 'MJ-WP-builder-setup', risk: 'interactive-session', destructive: false},
  {command: 'open', projectMode: 'source-or-external', skill: 'MJ-WP-builder-setup', risk: 'browser-navigation', destructive: false},
  {command: 'credentials rotate', projectMode: 'source-or-external', skill: 'MJ-WP-builder-setup', risk: 'remote-write', destructive: false},
].map(item => ({...item,
  allowedModes: item.projectMode === 'source-only' ? ['source'] : ['source', 'external'],
  prechecks: ['command-specific-contract'], postchecks: ['command-specific-readback'],
  recovery: item.risk === 'read-only' || item.risk === 'account-read' ? 'read-only' : 'command-specific',
  manualAcceptance: [], ...(executionContracts[item.command] ?? {}),
}));

/** Canonical metadata also drives mode enforcement and machine-readable command discovery. */
export function commandContract(command, args = []) {
  if (command === 'sites' && args[0] === 'status' && args.includes('--local')) return commandMap.find(item => item.command === 'sites status --local');
  if (command === 'email-setup' && args.includes('--check')) return commandMap.find(item => item.command === 'email-setup --check');
  if (command === 'configure-seo' && args.some(arg => /^--release(?:=|$)/.test(arg))) return commandMap.find(item => item.command === 'configure-seo --release');
  if (command === 'plan' && args.includes('--published')) return commandMap.find(item => item.command === `plan ${args[0]} --published`);
  const input = [command, ...args.filter(arg => !arg.startsWith('--')).slice(0, 3)].join(' ');
  return commandMap.flatMap(item => {
    const parts = item.command.split(' ');
    const alternatives = parts.at(-1).split('|');
    return alternatives.map(action => ({...item, match: [...parts.slice(0, -1), action].join(' ')}));
  }).sort((a, b) => b.match.length - a.match.length)
    .find(item => input === item.match || input.startsWith(`${item.match} `));
}

export function assertCommandMode(project, command, args = []) {
  const contract = commandContract(command, args);
  if (project.mode === 'external' && contract && !contract.allowedModes.includes(project.mode)) {
    throw new Error(`${command} is blocked for external projects; use a scoped content/template operation or establish source custody`);
  }
  return contract;
}

/** Discovery links adapters without making their commands aliases of this CLI. */
export function commandDiscovery() {
  return {scope: 'canonical-lifecycle-and-ssh', commands: commandMap, relatedInterfaces: [{
    name: 'wordpress-content-rest', transport: 'WordPress REST API',
    entrypoint: fileURLToPath(new URL('../../.agents/skills/MJ-WP-builder/scripts/wp.mjs', import.meta.url)),
    reference: fileURLToPath(new URL('../../.agents/skills/MJ-WP-builder-content/references/content-maintenance.md', import.meta.url)),
    purpose: 'Actual content schema discovery, nested ACF plan/apply and media; select the adapter and private connection from this reference',
  }]};
}
