import {execFileSync} from 'node:child_process';
import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {basename, dirname, join, relative, resolve, sep} from 'node:path';
import {projectFile} from './config.mjs';
import {modelKeyError} from './model-keys.mjs';
import {auditEditorPatterns} from './editor-audit.mjs';
import {fileURLToPath} from 'node:url';
import {checkInquiryAttachmentSource} from './inquiry-attachments.mjs';
import {checkInquiryAttributionSource} from './inquiry-attribution.mjs';
import {deriveSeedRoutes, inspectSitePlan} from './site-plan.mjs';
import {parse} from 'parse5';

function walk(root, extensions = []) {
  const output = [];
  if (!existsSync(root)) return output;
  for (const entry of readdirSync(root, {withFileTypes: true})) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) output.push(...walk(path, extensions));
    else if (!extensions.length || extensions.some(ext => entry.name.endsWith(ext))) output.push(path);
  }
  return output;
}

function htmlHeadings(html, sourceCodeLocationInfo = false) {
  const headings = [];
  const pending = [parse(html, {sourceCodeLocationInfo})];
  while (pending.length) {
    const node = pending.pop();
    if (node.namespaceURI === 'http://www.w3.org/1999/xhtml' && /^h[1-6]$/.test(node.tagName)) {
      headings.push({level: Number(node.tagName[1]), offset: node.sourceCodeLocation?.startOffset});
    }
    // Template content lives in node.content, not the active document tree.
    // Comments and raw-text strings never become heading elements. This does
    // not execute scripts or resolve CSS visibility; browser checks stay separate.
    if (node.childNodes) pending.push(...node.childNodes.toReversed());
  }
  return headings;
}

export function headingReport(html, source = 'input') {
  const headings = htmlHeadings(html).map(heading => heading.level);
  let previous = 0;
  const violations = [];
  for (const [index, level] of headings.entries()) {
    if (previous && level > previous + 1) violations.push({source, index, level, previousLevel: previous});
    previous = level;
  }
  return {headings: headings.length, h1: headings.filter(level => level === 1).length, skips: violations.length, violations};
}

export function checkTemplateHeadings(themePath, pluginPath = '') {
  const files = [...walk(themePath, ['.php', '.html']), ...walk(pluginPath, ['.php'])];
  const checks = files.map(file => {
    const source = readFileSync(file, 'utf8');
    let previous = 0;
    let dynamicBetween = false;
    let dynamic = false;
    const levels = [], violations = [], uncertain = [];
    // Preserve offsets while masking PHP: it may emit or conditionally omit
    // headings. Parsing the remaining HTML excludes inert text from this scan.
    const tokens = [];
    const html = source.replace(/<\?[\s\S]*?(?:\?>|$)/g, (region, offset) => {
      tokens.push({offset});
      return region.replace(/[^\r\n]/g, ' ');
    });
    tokens.push(...htmlHeadings(html, true));
    tokens.sort((left, right) => left.offset - right.offset);
    for (const token of tokens) {
      if (token.level === undefined) { dynamic = true; dynamicBetween = true; continue; }
      const level = token.level;
      if (previous && level > previous + 1) {
        (dynamicBetween ? uncertain : violations).push({source: relative(process.cwd(), file), index: levels.length, level, previousLevel: previous});
      }
      levels.push(level);
      previous = level;
      dynamicBetween = false;
    }
    const pass = violations.length ? false : dynamic ? null : true;
    return {file, headings: levels.length, h1: levels.filter(level => level === 1).length,
      skips: violations.length, violations, uncertain, pass,
      status: pass === false ? 'failed' : pass === null ? 'requires-rendered-verification' : 'static-pass',
      ...(dynamic ? {detail: 'PHP composition is not proven by source scanning; verify the current candidate in WordPress on affected routes'} : {})};
  });
  const pass = checks.some(item => item.pass === false) ? false : checks.some(item => item.pass === null) ? null : true;
  return {name: 'heading-hierarchy', pass, status: pass === null ? 'requires-rendered-verification' : pass ? 'static-pass' : 'failed', checks};
}

export function checkStructure(projectRoot, project) {
  const checks = [];
  const themeDir = projectFile(projectRoot, project.paths.theme);
  const pluginDir = projectFile(projectRoot, project.paths.plugin);
  const requiredTheme = ['style.css', 'functions.php', 'index.php'];
  for (const file of requiredTheme) {
    checks.push({name: `theme/${file}`, pass: existsSync(join(themeDir, file))});
  }
  const style = existsSync(join(themeDir, 'style.css')) ? readFileSync(join(themeDir, 'style.css'), 'utf8') : '';
  checks.push({name: 'theme/style-header', pass: /Theme Name:/.test(style) && /Version:/.test(style)});
  checks.push({name: 'theme/block-free', pass: !existsSync(join(themeDir, 'theme.json')) && !existsSync(join(themeDir, 'templates/index.html'))});
  checks.push({name: 'plugin/main', pass: existsSync(join(pluginDir, project.pluginMain))});
  const pluginMain = join(pluginDir, project.pluginMain);
  if (existsSync(pluginMain)) {
    const php = readFileSync(pluginMain, 'utf8');
    checks.push({name: 'plugin/header', pass: /Plugin Name:/.test(php) && /Version:/.test(php)});
    checks.push({name: 'plugin/abspath-guard', pass: /defined\(\s*'ABSPATH'\s*\)/.test(php)});
  }
  return {name: 'structure', pass: checks.every(item => item.pass), checks};
}

/** WordPress's minimum executable structure, independent of Starter's UI. */
export function checkSourceStructure(projectRoot, project) {
  const theme = projectFile(projectRoot, project.paths.theme);
  const plugin = projectFile(projectRoot, project.paths.plugin);
  const stylePath = join(theme, 'style.css');
  const style = existsSync(stylePath) ? readFileSync(stylePath, 'utf8') : '';
  const mainPath = join(plugin, project.pluginMain ?? `${project.plugin}.php`);
  const main = existsSync(mainPath) ? readFileSync(mainPath, 'utf8') : '';
  const checks = [
    {name: 'theme/style-header', pass: /Theme Name:\s*\S/.test(style)},
    {name: 'theme/index', pass: existsSync(join(theme, 'index.php')) || existsSync(join(theme, 'templates/index.html'))},
    {name: 'plugin/main', pass: existsSync(mainPath)},
    {name: 'plugin/header', pass: /Plugin Name:\s*\S/.test(main)},
  ];
  if (project.sourceProfile === 'starter') {
    checks.push({name: 'plugin/abspath-guard', pass: /defined\(\s*['"]ABSPATH['"]\s*\)/.test(main)});
  }
  return {name: 'source-structure', pass: checks.every(check => check.pass), checks};
}

export function checkContent(projectRoot, project, {starterReference = false} = {}) {
  if (!project.seed?.enabled && !starterReference) return {name: 'content-data', pass: true, status: 'not-required', checks: [], coverage: 'Seed disabled; historical data is not an active import contract'};
  const path = projectFile(projectRoot, project.seed.data);
  if (!existsSync(path)) return {name: 'content-data', pass: false, checks: [{name: 'content-data', pass: false, detail: 'Enabled seed data is missing'}]};
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'));
    // Arbitrary customer importers own their schema. Even the bundled importer
    // accepts omitted terms/pages; neither is a universal required collection.
    if (!starterReference) return {name: 'content-data', pass: true, checks: [{name: 'seed-json', pass: true}],
      coverage: 'Active JSON parses; importer-specific fields/media require its preflight and targeted CMS readback'};
    // Raw "<" that is not an HTML tag gets swallowed by WordPress text helpers
    // (e.g. an excerpt "UGR<19 panel" renders as "UGR"). Flag it before shipping.
    const strayTags = [];
    const walk = (value, trail) => {
      if (typeof value === 'string') {
        for (const match of value.matchAll(/<(?![a-zA-Z/!])/g)) {
          strayTags.push({path: trail, sample: value.slice(Math.max(0, match.index - 20), match.index + 30).trim()});
          if (strayTags.length >= 10) return;
        }
      } else if (Array.isArray(value)) {
        value.forEach((item, index) => walk(item, `${trail}[${index}]`));
      } else if (value && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) walk(item, trail ? `${trail}.${key}` : key);
      }
    };
    walk(data, '');
    if (strayTags.length >= 10) strayTags.push({path: '…', sample: 'further findings truncated'});
    const mediaMap = join(projectRoot, 'content/media-map.json');
    const map = existsSync(mediaMap) ? JSON.parse(readFileSync(mediaMap, 'utf8')) : {};
    const sourceKeys = new Set();
    for (const source of project.media?.sources ?? []) {
      const sourceDir = projectFile(projectRoot, source.path);
      if (!existsSync(sourceDir)) continue;
      for (const file of readdirSync(sourceDir)) {
        if (/\.(jpe?g|png|webp|gif|pdf)$/i.test(file)) sourceKeys.add(file.replace(/\.[^.]+$/, ''));
      }
    }
    const used = JSON.stringify(data).match(/"image_key"\s*:\s*"([^"]+)"/g) ?? [];
    const missingMedia = [...new Set(used.map(value => value.match(/"([^"]+)"$/)[1]))].filter(key => !(key in map) && !sourceKeys.has(key));
    return {
      name: 'content-data',
      pass: missingMedia.length === 0 && strayTags.length === 0,
      checks: [{name: 'content-data', pass: missingMedia.length === 0 && strayTags.length === 0,
        missingMedia, strayAngleBrackets: strayTags}],
    };
  } catch (error) {
    return {name: 'content-data', pass: false, checks: [{name: 'content-data', pass: false, detail: error.message}]};
  }
}

export function checkSecrets(projectRoot, project) {
  const paths = [projectFile(projectRoot, project.paths.theme), projectFile(projectRoot, project.paths.plugin), projectFile(projectRoot, project.paths.content)];
  const findings = [];
  const patterns = [
    [/BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY/, 'private key'],
    [/(?:password|api[_-]?key|app[_-]?password)\s*[:=]\s*['"][^'"$\s]{8,}/i, 'literal credential'],
  ];
  for (const root of paths) {
    for (const file of walk(root, ['.php', '.js', '.css', '.json', '.env'])) {
      const text = readFileSync(file, 'utf8');
      for (const [pattern, label] of patterns) {
        if (pattern.test(text)) findings.push({file: relative(projectRoot, file), label});
      }
    }
  }
  return {name: 'secret-scan', pass: findings.length === 0, checks: findings};
}

/** Templates may only compose; known section markup must live in inc/ or parts/. */
export function checkComponentDuplication(projectRoot, project) {
  const themeDir = projectFile(projectRoot, project.paths.theme);
  const reserved = new Set(['functions.php', 'header.php', 'footer.php', 'sidebar.php']);
  const offenders = [];
  const markers = [
    'class="section-heading"',
    'class="faq-item"',
    'class="spec-table"',
    'class="cta-band"',
    'class="app-list"',
    'class="quick-specs"',
    'class="check-list"',
    'class="trust-strip"',
    'class="term-grid',
    'class="stats"',
  ];
  for (const file of walk(themeDir, ['.php'])) {
    const rel = relative(themeDir, file).replace(/\\/g, '/');
    if (rel.startsWith('inc/') || rel.startsWith('parts/') || reserved.has(rel)) continue;
    const text = readFileSync(file, 'utf8');
    for (const marker of markers) {
      if (text.includes(marker)) offenders.push({file: relative(projectRoot, file), marker});
    }
  }
  return {name: 'component-duplication', pass: offenders.length === 0, checks: offenders};
}

/** Starter content and theme ship zero binary media; slots are dimension placeholders. */
export function checkZeroMedia(projectRoot, project) {
  const findings = [];
  const contentDir = projectFile(projectRoot, project.paths.content);
  for (const file of walk(contentDir, ['.json'])) {
    const text = readFileSync(file, 'utf8');
    if (text.includes('image_key')) findings.push({file: relative(projectRoot, file), issue: 'image_key reference'});
    if (text.includes('/uploads/')) findings.push({file: relative(projectRoot, file), issue: 'uploads URL'});
  }
  const mediaMap = join(contentDir, 'media-map.json');
  if (existsSync(mediaMap)) {
    const map = JSON.parse(readFileSync(mediaMap, 'utf8'));
    if (Object.keys(map).length > 0) findings.push({file: relative(projectRoot, mediaMap), issue: 'non-empty media map'});
  }
  const themeDir = projectFile(projectRoot, project.paths.theme);
  const binaryExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'];
  for (const file of walk(themeDir, binaryExt)) {
    findings.push({file: relative(projectRoot, file), issue: 'binary image asset'});
  }
  if (existsSync(join(themeDir, 'assets', 'img'))) {
    findings.push({file: 'theme/assets/img', issue: 'image asset directory'});
  }
  for (const file of walk(themeDir, ['.php'])) {
    const text = readFileSync(file, 'utf8');
    if (/set_post_thumbnail|wp_insert_attachment|media_handle_upload|media_sideload/.test(text)) {
      findings.push({file: relative(projectRoot, file), issue: 'media write call in theme'});
    }
  }
  return {name: 'zero-media', pass: findings.length === 0, checks: findings};
}

/** Every ACF field the theme reads must be registered by the plugin. */
export function checkAcfBinding(projectRoot, project) {
  const themeDir = projectFile(projectRoot, project.paths.theme);
  const pluginDir = projectFile(projectRoot, project.paths.plugin);
  const used = new Set();
  for (const file of walk(themeDir, ['.php'])) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/field_(?:text|rows|lines|option)\(\s*'([a-z0-9_]+)'/g)) {
      used.add(match[1]);
    }
  }
  const defined = new Set();
  for (const file of walk(pluginDir, ['.php'])) {
    const text = readFileSync(file, 'utf8');
    for (const match of [
      ...text.matchAll(/'name'\s*=>\s*'([a-z0-9_]+)'/g),
      ...text.matchAll(/\$field\(\s*'field_[a-z0-9_]*'\s*,\s*'([a-z0-9_]+)'/g),
    ]) {
      defined.add(match[1]);
    }
  }
  const missing = [...used].filter(name => !defined.has(name)).sort();
  return {name: 'acf-binding', pass: missing.length === 0, checks: missing.map(name => ({field: name, issue: 'used in theme but not registered'}))};
}

/** Route lists are project-owned; seed records must be covered without a fixed industry count. */
export function checkRoutes(projectRoot, project) {
  const pages = (project.livePages ?? []).map(String);
  const checks = [
    {name: 'unique', pass: new Set(pages).size === pages.length},
    {name: 'format', pass: pages.every(page => {
      if (!/^(?:\/(?!\/)|#[\w-]+$)/.test(page) || /[\s\\]/.test(page)
          || [...page].some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) return false;
      const origin = 'https://mj-wp-builder.invalid';
      return new URL(page, origin).origin === origin;
    })},
  ];
  if (project.seed?.enabled && (project.sourceProfile === 'starter' || project.sitePlan)) {
    const dataPath = projectFile(projectRoot, project.seed.data);
    if (existsSync(dataPath)) {
      try {
        const report = project.sitePlan ? inspectSitePlan(projectRoot, project) : deriveSeedRoutes(JSON.parse(readFileSync(dataPath, 'utf8')));
        const required = project.sitePlan ? report.seedRoutes : report.routes;
        const issues = project.sitePlan ? report.seedRouteGaps : report.gaps;
        const missing = required.filter(route => !pages.includes(route));
        checks.push({name: 'seed-routes', pass: missing.length === 0 && issues.length === 0, missing, ...(issues.length ? {issues} : {})});
      } catch (error) {
        checks.push({name: 'seed-routes', pass: false, detail: error.message});
      }
    }
  }
  return {name: 'routes', pass: checks.every(item => item.pass), checks};
}

/** Official page templates are assigned; slug-bound page templates are forbidden. */
export function checkPageTemplates(projectRoot, project) {
  const themeDir = projectFile(projectRoot, project.paths.theme);
  const checks = [];
  const slugBound = walk(themeDir, ['.php']).filter(file => {
    const name = basename(file);
    return /^page-.+\.php$/.test(name) && !['page.php', 'page-data.php'].includes(name);
  }).map(file => relative(projectRoot, file));
  checks.push({name: 'no-slug-bound-page-templates', pass: slugBound.length === 0, offenders: slugBound});
  const required = {
    'page-templates/about.php': 'About page',
    'page-templates/contact.php': 'Contact / RFQ',
    'page-templates/landing.php': 'Landing page',
    'page-templates/full-width.php': 'Full width page',
  };
  for (const [file, label] of Object.entries(required)) {
    const path = join(themeDir, file);
    const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
    checks.push({name: `template:${file}`, pass: text.includes(`Template Name: ${label}`) && /Template Post Type:\s*page/.test(text)});
  }
  return {name: 'page-template-contract', pass: checks.every(item => item.pass), checks};
}

/** Check the active import's explicit native Page assignments, not past seed data. */
export function checkTemplateAssignments(projectRoot, project) {
  const name = 'template-assignment-map';
  if (!project.seed?.enabled) return {name, pass: true, status: 'not-required', checks: [], coverage: 'Seed disabled; live assignments require CMS readback'};
  const dataPath = projectFile(projectRoot, project.seed.data);
  if (!existsSync(dataPath)) return {name, pass: true, status: 'not-required', checks: [], coverage: 'No seed input'};
  let data;
  try {data = JSON.parse(readFileSync(dataPath, 'utf8'));} catch (error) {
    return {name, pass: false, checks: [{name: 'seed-data-parse', pass: false, detail: error.message}]};
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.page_templates === undefined) return {name, pass: true, status: 'not-required', checks: [], coverage: 'Implicit seed assignments and live assignments are not statically proven'};
  if (!data.page_templates || typeof data.page_templates !== 'object' || Array.isArray(data.page_templates)) {
    return {name, pass: false, checks: [{name: 'assignment-map', pass: false, detail: 'page_templates must be an object'}]};
  }
  const theme = projectFile(projectRoot, project.paths.theme);
  const checks = [];
  for (const [key, template] of Object.entries(data.page_templates)) {
    if (!Object.hasOwn(data.pages ?? {}, key)) continue; // Only records in this import.
    if (template === '' || template === 'default') {
      checks.push({name: `template:${key}`, pass: true, template: 'default'});
      continue;
    }
    const path = typeof template === 'string' ? resolve(theme, template) : '';
    const safe = typeof template === 'string' && !template.includes('\\') && !template.startsWith('/') && path.startsWith(theme + sep);
    // Match WP's bounded, line-based file headers (including CR-only files).
    const text = safe && existsSync(path) && statSync(path).isFile() && path.endsWith('.php') ? readFileSync(path).subarray(0, 8192).toString().replaceAll('\r', '\n') : '';
    const header = key => text.match(new RegExp(`^(?:[ \\t]*<\\?(?:php)?)?[ \\t/*#@]*${key}:(.*)$`, 'mi'))?.[1]?.replace(/\s*(?:\*\/|\?>).*$/, '').trim() ?? '';
    const label = header('Template Name');
    const types = header('Template Post Type') ? header('Template Post Type').split(/\s*,\s*/) : ['page'];
    checks.push({name: `template:${key}`, template, pass: Boolean(label) && types.includes('page'),
      detail: !text ? 'Missing or invalid theme PHP template' : !label ? 'Missing native Template Name' : !types.includes('page') ? 'Template does not support page' : 'Native Page template declared'});
  }
  return {name, pass: checks.every(check => check.pass), checks,
    coverage: 'Explicit Page import mappings only; dynamic PHP, implicit seed assignments and live metadata require targeted CMS acceptance'};
}

/** Resolve imports using native PHP tokens; this does not prove runtime class availability. */
export function checkWordPressClasses(projectRoot, project) {
  const files = [project.paths.theme, project.paths.plugin].flatMap(path => walk(projectFile(projectRoot, path), ['.php']))
    .map(file => ({file, source: readFileSync(file).toString('base64')}));
  if (!files.length) return {name: 'wordpress-classes', pass: true, status: 'not-required', checks: []};
  try {
    const output = execFileSync(process.execPath, [fileURLToPath(new URL('./php-syntax-worker.mjs', import.meta.url))], {
      input: JSON.stringify({version: '8.3', classes: true, files}), encoding: 'utf8', timeout: 120000,
      maxBuffer: 8 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
    });
    const result = JSON.parse(output);
    if (result.checks?.length !== files.length || result.checks.some((check, index) => check.file !== files[index].file
      || typeof check.pass !== 'boolean' || (check.pass && !Array.isArray(check.findings)))) throw new Error('Incomplete PHP class coverage');
    const checks = result.checks.flatMap(check => check.pass
      ? check.findings.map(finding => ({file: relative(projectRoot, check.file), ...finding}))
      : [{file: relative(projectRoot, check.file), issue: check.detail}]);
    return {name: 'wordpress-classes', pass: checks.length === 0, status: 'tested', checks,
      coverage: 'Native PHP tokens: unqualified new/instanceof WP_* in namespaces, including class imports/declarations; dynamic runtime availability requires WordPress acceptance'};
  } catch (error) {
    return {name: 'wordpress-classes', pass: false, status: 'not-tested', checks: [{issue: `PHP class analysis unavailable: ${error.message}`} ]};
  }
}

/** Semantic components must have the markup, hierarchy and CSS contracts that make them usable. */
export function checkUiComponentContracts(projectRoot, project) {
  const themeDir = projectFile(projectRoot, project.paths.theme);
  const phpFiles = walk(themeDir, ['.php']).map(file => ({file, text: readFileSync(file, 'utf8')}));
  const css = walk(themeDir, ['.css']).map(file => readFileSync(file, 'utf8')).join('\n');
  const php = phpFiles.map(file => file.text).join('\n');
  const checks = [
    {
      name: 'breadcrumb-list-reset',
      pass: /<nav class="breadcrumbs"[^>]*><ol>/.test(php) && /\.breadcrumbs\s+ol\{[^}]*display:\s*flex/.test(css),
    },
    {
      name: 'navigation-hierarchy',
      // Zero means unlimited in WordPress; any depth >= 2 can render a hierarchy.
      pass: /wp_nav_menu\s*\(/.test(php) && [...php.matchAll(/'depth'\s*=>\s*(\d+)\s*(?=[,\]])/g)]
        .some(match => Number(match[1]) === 0 || Number(match[1]) >= 2),
    },
    {
      name: 'navigation-submenu-css',
      pass: /\.site-header nav ul ul\{[^}]*position:\s*absolute/.test(css) &&
            /\.site-header nav li:(?:hover|focus-within)>ul/.test(css),
    },
    {
      name: 'navigation-accessibility',
      pass: /aria-controls="primary-nav"/.test(php) && /id="primary-nav"/.test(php),
    },
  ];
  return {name: 'ui-component-contracts', pass: checks.every(item => item.pass), checks};
}

export async function checkPhpSyntax(files, {phpBin = 'php', execFile = execFileSync} = {}) {
  if (phpBin?.startsWith('wasm:')) {
    try {
      const output = execFile(process.execPath, [fileURLToPath(new URL('./php-syntax-worker.mjs', import.meta.url))], {
        input: JSON.stringify({version: phpBin.slice(5), files: files.map(file => ({file, source: readFileSync(file).toString('base64')}))}),
        encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
      });
      const result = JSON.parse(output);
      if (!Array.isArray(result.checks) || result.checks.length !== files.length
        || result.checks.some((check, index) => check.file !== files[index] || typeof check.pass !== 'boolean')) throw new Error('PHP parser returned incomplete coverage');
      return {name: 'php-syntax', backend: phpBin, version: result.version, status: 'tested',
        pass: result.checks.every(check => check.pass), checks: result.checks};
    } catch (error) {
      return {name: 'php-syntax', backend: phpBin, status: 'not-tested', pass: false,
        checks: files.map(file => ({file, pass: false, detail: `PHP checker unavailable: ${error.message}`}))};
    }
  }
  const dockerImage = phpBin?.startsWith('docker:') ? phpBin.slice(7) : undefined;
  if (dockerImage && files.length) {
    const absolute = files.map(file => resolve(file));
    let mountRoot = dirname(absolute[0]);
    while (absolute.some(file => file !== mountRoot && !file.startsWith(mountRoot + sep))) {
      mountRoot = dirname(mountRoot);
    }
    const names = absolute.map(file => relative(mountRoot, file).replace(/\\/g, '/'));
    const input = Buffer.from(names.join('\0') + '\0');
    let output = '';
    let errorDetail = '';
    try {
      output = execFile('docker', [
        'run', '--rm', '--interactive', '--volume', `${mountRoot}:/work:ro`, '--workdir', '/work',
        dockerImage, 'sh', '-c', 'xargs -0 -n1 php -l',
      ], {input, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe']});
    } catch (error) {
      output = String(error.stdout ?? '');
      errorDetail = String(error.stderr || error.message);
    }
    const checks = files.map((file, index) => {
      const pass = output.includes(`No syntax errors detected in ${names[index]}`);
      return {file, pass, ...(!pass ? {detail: errorDetail || output} : {})};
    });
    return {name: 'php-syntax', pass: checks.every(item => item.pass), checks};
  }
  const checks = files.map(file => {
    try {
      const options = {encoding: 'utf8', timeout: 30000, stdio: ['pipe', 'pipe', 'pipe']};
      options.maxBuffer = 1024 * 1024;
      execFile(phpBin, ['-l', file], options);
      return {file, pass: true};
    } catch (error) {
      return {file, pass: false, detail: error.stderr || error.stdout || error.message};
    }
  });
  return {name: 'php-syntax', pass: checks.every(item => item.pass), checks};
}

export function checkModelKeys(project) {
  const declarations = [
    ...(project.contentCounts ?? []).map(item => ({name:item.postType,kind:item.kind ?? 'post'})),
    ...(project.seo?.postTypes ?? []).map(item => ({name:item.name,kind:'post'})),
    ...(project.seo?.taxonomies ?? []).map(item => ({name:item.name,kind:'term'})),
  ];
  const checks = declarations.map(item => {
    const detail = modelKeyError(item.name,item.kind);
    return {...item,pass:!detail,...(detail ? {detail} : {})};
  });
  return {name:'model-keys',pass:checks.every(item => item.pass),checks};
}

export async function auditProject(projectRoot, project, options = {}) {
  const isStarter = project.sourceProfile === 'starter';
  const gates = [
    checkModelKeys(project),
    checkSourceStructure(projectRoot, project),
    checkTemplateHeadings(projectFile(projectRoot, project.paths.theme), projectFile(projectRoot, project.paths.plugin)),
    checkContent(projectRoot, project, {starterReference: isStarter && options.starterReference === true}),
    checkSecrets(projectRoot, project),
    checkRoutes(projectRoot, project),
    checkWordPressClasses(projectRoot, project),
    checkTemplateAssignments(projectRoot, project),
    checkInquiryAttributionSource(projectRoot, project),
    checkInquiryAttachmentSource(projectRoot, project),
  ];

  if (isStarter) gates.push(checkAcfBinding(projectRoot, project));

  if (isStarter && options.starterReference === true) {
    gates.push(
      checkStructure(projectRoot, project),
      checkComponentDuplication(projectRoot, project),
      checkPageTemplates(projectRoot, project),
      auditEditorPatterns(projectRoot, project),
      checkUiComponentContracts(projectRoot, project),
    );
  }

  const phpBin = options.phpBin;
  const phpFiles = [
    ...walk(projectFile(projectRoot, project.paths.theme), ['.php']),
    ...walk(projectFile(projectRoot, project.paths.plugin), ['.php']),
  ];
  if (phpFiles.length) {
    if (!phpBin) gates.push({name: 'php-syntax', pass: false, status: 'not-tested',
      checks: [{pass: false, detail: 'PHP syntax checker is required; run check with the managed Playground PHP 8.3 runtime'}]});
    else {
      const selected = phpFiles.slice(0, options.phpFileLimit ?? phpFiles.length);
      const syntax = await checkPhpSyntax(selected, {phpBin, execFile: options.execFile ?? execFileSync});
      const omitted = phpFiles.length - selected.length;
      if (omitted) {
        syntax.pass = false;
        syntax.checks.push({pass: false, detail: `${omitted} PHP file(s) were not checked`});
      }
      gates.push(syntax);
    }
  }

  const runtimeRequirements = gates.filter(gate => gate.name === 'heading-hierarchy' && gate.status === 'requires-rendered-verification').map(gate => gate.name);
  return {pass: gates.every(gate => gate.pass === true || runtimeRequirements.includes(gate.name)),
    scope: 'source-checks', runtimeRequirements, gates};
}
