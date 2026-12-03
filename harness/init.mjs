import {cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {dirname} from 'node:path';
import {slug as projectSlugPattern, slugify} from './lib/config.mjs';
import {initializeProjectWorkspace} from './lib/project-workspace.mjs';
import {verifyAcfProProjectArchive} from './lib/acf-pro.mjs';
import {attachmentFiles,defaultAttachmentContract} from './lib/inquiry-attachments.mjs';
import {defaultAttributionContract} from './lib/inquiry-attribution.mjs';
import {productPostTypeKey} from './lib/model-keys.mjs';
import {defaultPermalinkStructure} from './lib/wordpress-core.mjs';

const moduleDir = dirname(fileURLToPath(import.meta.url));
const referenceDir = resolve(moduleDir, '../.agents/skills/MJ-WP-builder/assets/php-reference');
const starterDir = resolve(moduleDir, '../examples/classic-b2b-starter');
const showroomDir = resolve(moduleDir, '../examples/starter-showrooms');

function copyDir(from, to) {
  mkdirSync(to, {recursive: true});
  cpSync(from, to, {recursive: true});
}

function replaceRecursive(root, replacements) {
  for (const entry of readdirSync(root, {withFileTypes: true})) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) replaceRecursive(path, replacements);
    else if (/\.(php|css|js|json|md)$/.test(entry.name)) {
      const content = readFileSync(path, 'utf8');
      const replaced = Object.entries(replacements).reduce((text, [from, to]) => text.replaceAll(from, to), content);
      writeFileSync(path, replaced);
    }
  }
}

export function initProject(options) {
  return initializeProjectWorkspace({...options, sources: [options.reference ?? referenceDir]}, root => scaffoldProject(root, options));
}

function scaffoldProject(root, {name, reference = referenceDir}) {
  const slug = slugify(name);
  if (!slug || slug !== name) throw new Error('Project name must already be kebab-case (a-z, 0-9, hyphen).');
  if (!existsSync(join(reference, 'theme/functions.php')) || !existsSync(join(reference, 'plugin/site-model.php'))) {
    throw new Error(`PHP reference template not found: ${reference}`);
  }
  const bundledAcf = JSON.parse(readFileSync(join(starterDir, 'project.example.json'), 'utf8')).acfPro;
  const pluginVersions = JSON.parse(readFileSync(resolve(moduleDir, '../config/wordpress-plugins.json'), 'utf8')).classicStarter.wordpressOrgVersions;
  verifyAcfProProjectArchive(starterDir, {acfPro: bundledAcf});
  for (const relative of [defaultAttributionContract.module,defaultAttributionContract.script,...attachmentFiles]) {
    if (!existsSync(join(starterDir,'plugin',relative))) throw new Error(`Inquiry attribution source missing: ${relative}`);
  }

  mkdirSync(join(root, 'content'), {recursive: true});
  mkdirSync(join(root, 'docs', 'acceptance'), {recursive: true});
  mkdirSync(join(root, 'docs', 'process'), {recursive: true});
  mkdirSync(join(root, 'docs', 'research'), {recursive: true});
  cpSync(join(starterDir, 'config/release-checklist.example.json'), join(root, 'docs/release-checklist.json'));
  cpSync(join(starterDir, 'docs/RELEASE-CHECKLIST.md'), join(root, 'docs/RELEASE-CHECKLIST.md'));
  cpSync(join(starterDir,'docs/INQUIRY-ATTRIBUTION.md'),join(root,'docs/INQUIRY-ATTRIBUTION.md'));
  cpSync(join(starterDir,'docs/INQUIRY-ATTACHMENTS.md'),join(root,'docs/INQUIRY-ATTACHMENTS.md'));
  mkdirSync(join(root, 'docs', 'media', 'products'), {recursive: true});
  mkdirSync(join(root, '.wordpress-builder'), {recursive: true});
  mkdirSync(join(root, 'vendor'), {recursive: true});
  cpSync(join(starterDir, 'vendor/acf-pro.zip'), join(root, 'vendor/acf-pro.zip'));
  cpSync(join(starterDir, 'vendor/README.md'), join(root, 'vendor/README.md'));

  const themeSlug = `${slug}-theme`;
  const pluginSlug = `${slug}-model`;
  const productPostType = productPostTypeKey(slug);
  copyDir(join(reference, 'theme'), join(root, 'theme'));
  rmSync(join(root, 'theme/theme.json'), {force: true});
  copyDir(join(reference, 'plugin'), join(root, 'plugin'));
  replaceRecursive(join(root, 'theme'), {'New Site Reference': name, 'new-site': slug, site_product: productPostType, 'New Site': name});
  replaceRecursive(join(root, 'plugin'), {'New Site Content Model': `${name} Content Model`, 'new-site': slug, site_product: productPostType});
  renameSync(join(root, 'theme/single-site_product.php'), join(root, 'theme', `single-${productPostType}.php`));
  const oldPlugin = join(root, 'plugin', 'site-model.php');
  const newPlugin = join(root, 'plugin', `${pluginSlug}.php`);
  if (existsSync(oldPlugin)) {
    const php = readFileSync(oldPlugin, 'utf8').replace('site-model.php', `${pluginSlug}.php`);
    writeFileSync(newPlugin, php);
    rmSync(oldPlugin);
  }
  for (const relative of [defaultAttributionContract.module,defaultAttributionContract.script,...attachmentFiles]) {
    const target=join(root,'plugin',relative);
    mkdirSync(dirname(target),{recursive:true});
    cpSync(join(starterDir,'plugin',relative),target);
  }
  writeFileSync(newPlugin,readFileSync(newPlugin,'utf8')+`\n// Theme-independent global inquiry attribution; Fluent Forms owns inquiry records.\nrequire_once __DIR__ . '/${defaultAttributionContract.module}';\n\\WordPressBuilder\\Attribution\\Module::boot(plugins_url('${defaultAttributionContract.script}', __FILE__));\nrequire_once __DIR__ . '/includes/inquiry-attachments.php';\n\\WordPressBuilder\\Attachments\\Module::boot(plugins_url('assets', __FILE__));\n`);

  writeFileSync(join(root, '.gitignore'), [
    '.backups/', '.deploy-staging/', '.wordpress-builder/', '.DS_Store', 'node_modules/', '*.log', '*.env', '!*.example.env',
    '.seed-state.json', '.content-state.json', '.deploy-state.json',
  ].join('\n') + '\n');
  writeFileSync(join(root, 'project.json'), JSON.stringify({
    title: name,
    slug,
    sourceProfile: 'custom',
    type: 'wordpress-b2b',
    domain: '',
    permalinkStructure: defaultPermalinkStructure,
    theme: themeSlug,
    plugin: pluginSlug,
    inquiryAttribution: {...defaultAttributionContract},
    inquiryAttachments: {...defaultAttachmentContract},
    livePages: ['/', '/products/'],
    contentMarkers: [],
    contentCounts: [{label: 'Products', postType: productPostType}],
    requiredPlugins: ['advanced-custom-fields-pro', 'seo-by-rank-math', 'fluentform', 'fluent-smtp', 'classic-editor', 'google-site-kit', 'gtranslate', 'tidio-live-chat', 'litespeed-cache'],
    pluginVersions,
    disabledPlugins: ['advanced-custom-fields'],
    acfPro: bundledAcf,
    seo: {initialIndexing: 'noindex'},
    ssh: undefined,
    hostinger: undefined,
    media: {sources: [{name: 'products', path: 'docs/media/products'}]},
    seed: {enabled: false, script: 'scripts/seed.php', data: 'content/site-data.json'},
    paths: {theme: 'theme', plugin: 'plugin', content: 'content'},
  }, null, 2));
  writeFileSync(join(root, 'content/site-data.json'), JSON.stringify({terms: [], products: [], guides: [], pages: {}}, null, 2));
  writeFileSync(join(root, 'AGENTS.md'), `# ${name}\n\nClassic PHP theme + ACF project.\n\n- Presentation lives in \`theme/\`; business models and ACF fields live in \`plugin/\`.\n- Fill \`project.json\` before deploy. Never commit credentials.\n- Run the central harness \`check\` before deploy and verify the original public URL after deploy.\n`);
  writeFileSync(join(root, 'docs/brief.md'), `# ${name} brief\n\n- Business goal:\n- Buyers:\n- Primary conversion:\n- Facts and evidence:\n- Brand assets:\n`);
}

/** Create an industry-neutral client project, or an explicitly marked local showroom. */
export function initFromStarter(options) {
  return initializeProjectWorkspace({...options, sources: [options.starter ?? starterDir]}, root => scaffoldStarter(root, options));
}

function scaffoldStarter(root, {name, starter = starterDir, showroom = ''}) {
  const slug = slugify(name);
  if (!slug || slug !== name) throw new Error('Project name must already be kebab-case (a-z, 0-9, hyphen).');
  const sourceRoot = resolve(starter);
  if (!existsSync(join(sourceRoot, 'theme/style.css')) || !existsSync(join(sourceRoot, 'plugin/starter-model.php')) || !existsSync(join(sourceRoot, 'project.example.json'))) {
    throw new Error(`B2B starter template not found: ${sourceRoot}`);
  }
  const starterContract = JSON.parse(readFileSync(join(sourceRoot, 'project.example.json'), 'utf8'));
  verifyAcfProProjectArchive(sourceRoot, {acfPro: starterContract.acfPro});

  let fixture = null;
  let fixtureRoot = '';
  if (showroom) {
    if (!projectSlugPattern.test(showroom) || showroom === 'legacy-led') throw new Error(`Unknown showroom: ${showroom}`);
    fixtureRoot = join(showroomDir, showroom);
    if (!existsSync(join(fixtureRoot, 'site-data.json')) || !existsSync(join(fixtureRoot, 'project.overlay.json'))) {
      throw new Error(`Unknown showroom: ${showroom}`);
    }
    fixture = JSON.parse(readFileSync(join(fixtureRoot, 'project.overlay.json'), 'utf8'));
  }

  cpSync(sourceRoot, root, {recursive: true});
  mkdirSync(join(root, 'docs'), {recursive: true});
  cpSync(join(starterDir, 'config/release-checklist.example.json'), join(root, 'docs/release-checklist.json'));
  cpSync(join(starterDir, 'docs/RELEASE-CHECKLIST.md'), join(root, 'docs/RELEASE-CHECKLIST.md'));
  const example = JSON.parse(readFileSync(join(root, 'project.example.json'), 'utf8'));
  cpSync(join(root, 'site-plan.example.json'), join(root, 'site-plan.json'));
  if (showroom) {
    cpSync(join(fixtureRoot, 'site-data.json'), join(root, 'content/site-data.json'));
    if (existsSync(join(fixtureRoot, 'media'))) {
      cpSync(join(fixtureRoot, 'media'), join(root, 'content/showroom-media'), {recursive: true});
    }
  }
  const project = {
    ...example,
    ...(fixture ?? {}),
    title: name,
    slug,
    sourceProfile: 'starter',
    domain: '',
    permalinkStructure: fixture?.permalinkStructure ?? example.permalinkStructure ?? defaultPermalinkStructure,
    seo: {...example.seo, ...fixture?.seo, initialIndexing: 'noindex'},
    showroom: showroom || undefined,
    sitePlan: 'site-plan.json',
    contentMarkers: showroom ? (fixture?.contentMarkers ?? []) : [],
    seed: {...(example.seed ?? {}), enabled: Boolean(showroom)},
  };
  delete project.ssh;
  delete project.hostinger;
  writeFileSync(join(root, 'project.json'), `${JSON.stringify(project, null, 2)}\n`);
  if (!existsSync(join(root, '.gitignore'))) {
    writeFileSync(join(root, '.gitignore'), [
      '.backups/', '.deploy-staging/', '.wordpress-builder/', '.DS_Store', 'node_modules/', '*.log', '*.env', '!*.example.env',
      '.seed-state.json', '.content-state.json', '.deploy-state.json',
    ].join('\n') + '\n');
  }
}
