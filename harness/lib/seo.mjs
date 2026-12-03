import {fetchPage} from './verify.mjs';
import {verifyCoreSitemaps} from './indexing-checks.mjs';

const MODULES = ['sitemap', 'rich-snippet', 'acf', 'redirections', '404-monitor'];

const PHP = `<?php
if (!defined('ABSPATH')) exit('CLI only');
if (!defined('RANK_MATH_VERSION')) throw new RuntimeException('Rank Math must be active');
if (defined('RANK_MATH_PRO_VERSION')) throw new RuntimeException('Rank Math Pro is not the approved free baseline');
$argsFile = isset($args[0]) ? $args[0] : '';
if (!$argsFile || !file_exists($argsFile)) throw new RuntimeException('Rank Math config file is required');
$config = json_decode(file_get_contents($argsFile), true);
if (!is_array($config)) throw new RuntimeException('Invalid Rank Math config');

// The setup screen offers "Skip account connection"; this is its supported CLI equivalent.
update_option('rank_math_registration_skip', true);
update_option('rank_math_mode', 'advanced');
update_option('rank_math_is_configured', true);
update_option('rank_math_modules', $config['modules']);
if (class_exists('\\RankMath\\Installer')) \\RankMath\\Installer::create_tables($config['modules']);

$titles = get_option('rank-math-options-titles', []);
$titles = array_merge($titles, [
  'title_separator' => '-',
  'twitter_card_type' => 'summary_large_image',
  'knowledgegraph_type' => 'company',
  'knowledgegraph_name' => $config['organization'],
  'website_name' => $config['organization'],
  'local_business_type' => 'Organization',
  'noindex_search' => 'on',
  'noindex_archive_subpages' => 'off',
  'author_add_meta_box' => 'on',
  'author_custom_robots' => 'on',
  'author_robots' => ['noindex'],
  'pt_attachment_add_meta_box' => 'on',
  'pt_attachment_description' => '%excerpt%',
  'pt_attachment_custom_robots' => 'on',
  'pt_attachment_robots' => ['noindex'],
  'pt_attachment_default_rich_snippet' => 'off',
]);
foreach ($config['postTypes'] as $type) {
  $name = $type['name'];
  $titles['pt_' . $name . '_add_meta_box'] = $type['metaBox'] ? 'on' : 'off';
  $titles['pt_' . $name . '_description'] = '%excerpt%';
  $titles['pt_' . $name . '_custom_robots'] = 'on';
  $titles['pt_' . $name . '_robots'] = in_array($name, $config['noindex'], true) ? ['noindex'] : ['index'];
  $titles['pt_' . $name . '_default_rich_snippet'] = $type['richSnippet'];
}
foreach ($config['taxonomies'] as $taxonomy) {
  $name = $taxonomy['name'];
  $titles['tax_' . $name . '_add_meta_box'] = $taxonomy['metaBox'] ? 'on' : 'off';
  $titles['tax_' . $name . '_description'] = '%term_description%';
  $titles['tax_' . $name . '_custom_robots'] = 'on';
  $titles['tax_' . $name . '_robots'] = in_array($name, $config['noindex'], true) ? ['noindex'] : ['index'];
}
update_option('rank-math-options-titles', $titles);

$sitemap = get_option('rank-math-options-sitemap', []);
$sitemap['items_per_page'] = 200;
$sitemap['include_images'] = 'on';
$sitemap['include_featured_image'] = 'off';
$sitemap['html_sitemap'] = 'on';
$sitemap['html_sitemap_display'] = 'shortcode';
$sitemap['html_sitemap_sort'] = 'published';
$sitemap['html_sitemap_seo_titles'] = 'titles';
$sitemap['authors_sitemap'] = 'off';
$sitemap['pt_attachment_sitemap'] = 'off';
foreach ($config['postTypes'] as $type) $sitemap['pt_' . $type['name'] . '_sitemap'] = $type['sitemap'] ? 'on' : 'off';
foreach ($config['taxonomies'] as $taxonomy) $sitemap['tax_' . $taxonomy['name'] . '_sitemap'] = $taxonomy['sitemap'] ? 'on' : 'off';
update_option('rank-math-options-sitemap', $sitemap);

$known = array_values(array_unique(array_merge(
  get_post_types(['public' => true], 'names'),
  array_map(static function ($type) { return $type['name']; }, $config['postTypes']),
  ['post', 'page', 'attachment']
)));
update_option('rank_math_known_post_types', $known);
flush_rewrite_rules();
echo wp_json_encode([
  'provider' => 'rank-math-free',
  'version' => RANK_MATH_VERSION,
  'pro' => defined('RANK_MATH_PRO_VERSION'),
  'modules' => get_option('rank_math_modules'),
  'registrationSkip' => (bool) get_option('rank_math_registration_skip'),
  'configured' => (bool) get_option('rank_math_is_configured'),
  'sitemap' => get_option('rank-math-options-sitemap'),
  'titles' => get_option('rank-math-options-titles'),
  'knownPostTypes' => $known,
]);
`;

export function rankMathSetupPhp() { return PHP; }

function normalizePostType(value, index) {
  const name = String(value?.name ?? value ?? '').trim();
  if (!/^[a-z0-9_-]+$/.test(name)) throw new Error(`Invalid SEO post type at index ${index}: ${name}`);
  return {name, sitemap: value?.sitemap !== false, metaBox: value?.metaBox !== false, richSnippet: value?.richSnippet || 'off'};
}

export function rankMathConfig(project) {
  const seo = project.seo ?? {};
  const derived = (project.contentCounts ?? [])
    .map(item => item.postType)
    // Core attachment plus any project's RFQ model (suffix rule, no hardcoded project names).
    .filter(name => name !== 'attachment' && !name.endsWith('_rfq'));
  const postTypes = (seo.postTypes?.length ? seo.postTypes : ['post', 'page', ...derived]).map(normalizePostType);
  const taxonomies = (seo.taxonomies ?? []).map(normalizePostType);
  const names = postTypes.map(type => type.name);
  for (const required of ['post', 'page']) {
    if (!names.includes(required)) postTypes.push(normalizePostType(required));
  }
  return {
    organization: seo.organization || project.title,
    modules: MODULES,
    postTypes,
    taxonomies,
    noindex: seo.noindex ?? [],
  };
}

export function rankMathSitemapPaths(project) {
  const config = rankMathConfig(project);
  const leaves = [
    ...config.postTypes.filter(type => type.sitemap).map(type => `/${type.name}-sitemap.xml`),
    ...config.taxonomies.filter(taxonomy => taxonomy.sitemap).map(taxonomy => `/${taxonomy.name}-sitemap.xml`),
  ];
  return [...new Set(['/sitemap_index.xml', ...leaves])];
}

function parseState(output) {
  const start = output.indexOf('{');
  const end = output.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error(`Rank Math did not return state: ${output.slice(0, 500)}`);
  return JSON.parse(output.slice(start, end + 1));
}

export async function configureRankMath(project, ssh, {logger = () => {}} = {}) {
  const staging = `/tmp/${project.slug}-rank-math`;
  ssh.run(`rm -rf ${staging} && mkdir -p ${staging}`);
  ssh.run(`cat > ${staging}/config.json`, {input: Buffer.from(JSON.stringify(rankMathConfig(project)))});
  ssh.run(`cat > ${staging}/configure.php`, {input: Buffer.from(PHP)});
  const output = ssh.wp(['eval-file', `${staging}/configure.php`, `${staging}/config.json`]);
  const state = parseState(output);
  const errors = [];
  if (state.pro) errors.push('Rank Math Pro is active');
  if (state.registrationSkip !== true) errors.push('account connection was not skipped');
  if (state.configured !== true) errors.push('Rank Math is not configured');
  for (const module of MODULES) if (!state.modules?.includes(module)) errors.push(`module missing: ${module}`);
  if (errors.length) throw new Error(`Rank Math configuration failed: ${errors.join(', ')}`);
  ssh.wp(['rewrite', 'flush']);
  ssh.wp(['cache', 'flush']);
  logger(`  OK  Rank Math Free ${state.version} configured (${state.modules.join(', ')})`);
  return state;
}

export async function verifyRankMath(project, ssh, {fetchImpl = fetch, logger = () => {}, expectedIndexing, corePaths, base = `https://${project.domain}`} = {}) {
  const state = parseState(ssh.wp(['eval', [
    'echo wp_json_encode([',
    "'version'=>RANK_MATH_VERSION,'pro'=>defined('RANK_MATH_PRO_VERSION'),",
    "'modules'=>get_option('rank_math_modules'),",
    "'registrationSkip'=>(bool)get_option('rank_math_registration_skip'),",
    "'configured'=>(bool)get_option('rank_math_is_configured'),",
    "'frontend'=>isset(rank_math()->frontend),",
    "'blogPublic'=>(int)get_option('blog_public', 1),",
    "'sitemapOption'=>get_option('rank-math-options-sitemap'),",
    ']);',
  ].join(' ')]));
  const preview = state.blogPublic === 0;
  if (expectedIndexing === 'public' && state.blogPublic !== 1) throw new Error('Formal SEO verification requires native indexing enabled; preview noindex cannot pass a formal release');
  if (corePaths) {
    if (!corePaths.length || preview) throw new Error('Core sitemap verification requires public indexing and selected core URLs');
    const sitemap = await verifyCoreSitemaps(base, corePaths, {fetchImpl});
    const result = {pass: !state.pro && state.registrationSkip && state.configured && state.frontend && sitemap.pass, state, sitemap};
    if (!result.pass) throw new Error(`Rank Math core release verification failed: ${JSON.stringify(result)}`);
    return result;
  }
  const sitemapChecks = [];
  for (const path of preview ? ['/'] : rankMathSitemapPaths(project)) {
    let attemptsLeft = 2;
    let check;
    for (;;) {
      try {
        const {response, html} = await fetchPage(base, path, {fetchImpl});
        const isXml = response.status === 200 && /<\?xml|<sitemapindex|<urlset/i.test(html.slice(0, 500));
        const isNoindex = response.status === 200 && /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html);
        check = {path, status: response.status, isXml, isNoindex, pass: preview ? isNoindex : isXml};
      } catch (error) {
        check = {path, status: 0, isXml: false, pass: false, detail: error.message};
      }
      // Host sitemaps can drop single requests while the same host serves the rest; retry transports only.
      if (check.pass || check.status !== 0 || attemptsLeft === 0) break;
      attemptsLeft -= 1;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    sitemapChecks.push(check);
  }
  const sitemap = {pass: sitemapChecks.every(item => item.pass), results: sitemapChecks};
  const pass = !state.pro && state.registrationSkip && state.configured && state.frontend && sitemap.pass;
  const result = {pass, state, sitemap};
  if (!pass) throw new Error(`Rank Math verification failed: ${JSON.stringify(result)}`);
  logger(preview ? '  OK  Rank Math frontend and preview noindex verified' : '  OK  Rank Math frontend and XML sitemap verified');
  return result;
}

/** Configure only explicitly selected registered types; preserve every other SEO setting. */
export function rankMathScopeConfig(project, {postTypes = [], taxonomies = []} = {}) {
  const config = rankMathConfig(project);
  const select = (names, available, kind) => [...new Set(names)].map(name => {
    if (!/^[a-z0-9_-]+$/.test(name)) throw new Error(`Invalid SEO ${kind}: ${name}`);
    const item = available.find(type => type.name === name);
    if (!item) throw new Error(`Declare SEO ${kind} ${name} in project.json before configuring it`);
    return item;
  });
  const result = {postTypes: select(postTypes, config.postTypes, 'post type'),
    taxonomies: select(taxonomies, config.taxonomies, 'taxonomy'), noindex: config.noindex};
  if (!result.postTypes.length && !result.taxonomies.length) throw new Error('Scoped SEO requires --post-type or --taxonomy');
  return result;
}

const SCOPED_PHP = `<?php
if (!defined('ABSPATH')) exit('CLI only');
if (!defined('RANK_MATH_VERSION') || !get_option('rank_math_is_configured')) throw new RuntimeException('Complete initial Rank Math setup first');
$config = json_decode(file_get_contents($args[0]), true);
foreach ($config['postTypes'] as $type) {
  $object = get_post_type_object($type['name']);
  if (!$object || ($type['sitemap'] && !$object->public)) throw new RuntimeException('SEO post type is missing or not public: ' . $type['name']);
}
foreach ($config['taxonomies'] as $type) {
  $object = get_taxonomy($type['name']);
  if (!$object || ($type['sitemap'] && !$object->public)) throw new RuntimeException('SEO taxonomy is missing or not public: ' . $type['name']);
}
$titles = get_option('rank-math-options-titles', []);
$sitemap = get_option('rank-math-options-sitemap', []);
$known = get_option('rank_math_known_post_types', []);
if (!is_array($titles) || !is_array($sitemap) || !is_array($known)) throw new RuntimeException('Invalid existing Rank Math options');
$expected = ['titles'=>[], 'sitemap'=>[]];
foreach (['postTypes'=>'pt_', 'taxonomies'=>'tax_'] as $kind=>$prefix) {
  foreach ($config[$kind] as $type) {
    $name = $type['name'];
    $values = [
      $prefix.$name.'_add_meta_box'=>$type['metaBox'] ? 'on' : 'off',
      $prefix.$name.'_custom_robots'=>'on',
      $prefix.$name.'_robots'=>in_array($name, $config['noindex'], true) ? ['noindex'] : ['index'],
    ];
    if ($kind === 'postTypes') {
      $values[$prefix.$name.'_default_rich_snippet'] = $type['richSnippet'];
      $known[] = $name;
    }
    $titles = array_merge($titles, $values);
    $expected['titles'] = array_merge($expected['titles'], $values);
    $sitemap[$prefix.$name.'_sitemap'] = $type['sitemap'] ? 'on' : 'off';
    $expected['sitemap'][$prefix.$name.'_sitemap'] = $sitemap[$prefix.$name.'_sitemap'];
  }
}
update_option('rank-math-options-titles', $titles);
update_option('rank-math-options-sitemap', $sitemap);
update_option('rank_math_known_post_types', array_values(array_unique($known)));
foreach (['titles'=>'rank-math-options-titles','sitemap'=>'rank-math-options-sitemap'] as $kind=>$option) {
  $saved = get_option($option);
  foreach ($expected[$kind] as $key=>$value) if (($saved[$key] ?? null) !== $value) throw new RuntimeException('SEO readback failed: '.$key);
}
echo wp_json_encode(['pass'=>true, 'postTypes'=>array_column($config['postTypes'],'name'), 'taxonomies'=>array_column($config['taxonomies'],'name')]);
`;

export function rankMathScopePhp() {return SCOPED_PHP;}

export function configureRankMathScope(project, ssh, selection, {logger = () => {}} = {}) {
  const config = rankMathScopeConfig(project, selection);
  const staging = `/tmp/wordpress-builder-seo-scope-${globalThis.crypto.randomUUID()}`;
  ssh.run(`umask 077; mkdir -p ${staging}`);
  try {
    ssh.run(`cat > ${staging}/config.json`, {input: Buffer.from(JSON.stringify(config))});
    ssh.run(`cat > ${staging}/configure.php`, {input: Buffer.from(SCOPED_PHP)});
    const state = parseState(ssh.wp(['eval-file', `${staging}/configure.php`, `${staging}/config.json`]));
    if (!state.pass) throw new Error('Scoped SEO readback failed');
    ssh.wp(['cache', 'flush']);
    logger(`  OK  SEO configured only for ${[...state.postTypes, ...state.taxonomies].join(', ')}`);
    return state;
  } finally {
    ssh.run(`rm -rf ${staging}`);
  }
}
