import {copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {basename, extname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {projectFile} from './config.mjs';

/** Explicit local import; never consumes or writes a remote media map/seed receipt. */
export function prepareLocalContent(projectRoot, project, artifacts, {replaceContent = false, withNav = false} = {}) {
  if (project.mode === 'external') throw new Error('Local content import requires a source project');
  if (!project.seed.enabled) throw new Error('Seed is disabled in project.json; prepare client data before local import');
  mkdirSync(artifacts, {recursive:true, mode:0o700});
  const state = join(artifacts, 'local-content-state.json');
  const previous = existsSync(state) ? JSON.parse(readFileSync(state, 'utf8')) : null;
  if (existsSync(state) && !replaceContent) {
    throw new Error('Local content import was already attempted. Inspect saved content/state; use --replace-content explicitly to re-import, or restart without --with-content.');
  }
  const data = projectFile(projectRoot, project.seed.data);
  const script = projectFile(projectRoot, project.seed.script);
  if (!existsSync(data) || !existsSync(script)) throw new Error('Local content script or site data is missing');
  const siteData = JSON.parse(readFileSync(data, 'utf8'));
  if (!siteData || Array.isArray(siteData) || typeof siteData !== 'object') throw new Error('Local site data must be a JSON object');
  const media = [], mounts = [], keys = new Set(), sources = new Set();
  for (const source of project.media.sources) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(source.name) || sources.has(source.name)) throw new Error(`Invalid or duplicate media source name: ${source.name}`);
    sources.add(source.name);
    const dir = projectFile(projectRoot, source.path);
    mounts.push('--mount-dir', dir, '/client-media/' + source.name);
    for (const entry of readdirSync(dir, {withFileTypes:true}).sort((a,b) => a.name.localeCompare(b.name))) {
      if (!entry.isFile() || !/\.(jpe?g|png|webp|gif|pdf|mp4)$/i.test(entry.name)) continue;
      const key = basename(entry.name, extname(entry.name));
      if (keys.has(key)) throw new Error(`Duplicate media key across sources: ${key}`);
      keys.add(key);
      media.push({key, path:'/client-media/' + source.name + '/' + entry.name});
    }
  }
  copyFileSync(data, join(artifacts, 'local-site-data.json'));
  copyFileSync(script, join(artifacts, 'local-seed.php'));
  const importedBefore = previous?.status === 'complete' || typeof previous?.lastSuccessfulAt === 'string';
  writeFileSync(join(artifacts, 'local-content-input.json'), JSON.stringify({media, replaceContent, rebuildNav: !importedBefore || withNav}), {mode:0o600});
  const fixture = fileURLToPath(new URL('../../scripts/fixtures/local-content.php', import.meta.url));
  copyFileSync(fixture, join(artifacts, 'local-content.php'));
  return {mounts, step:{step:'runPHP', code:"<?php require '/wordpress/wp-load.php'; try { require '/artifacts/local-content.php'; } catch (Throwable $error) { echo $error->getMessage(); exit(1); }"}};
}

export function localRuntimeVersions({wp, php = '8.3'} = {}, installedWordPress) {
  wp ??= installedWordPress ?? 'latest';
  if (!/^(?:\d+\.\d+(?:\.\d+)?|latest)$/.test(wp) || !/^(?:7\.4|8\.[0-5]|latest)$/.test(php)) throw new Error('Invalid local WordPress/PHP version');
  return {wp, php};
}

export function localRuntimeCheckPhp(versions, {receipt = false, maxInputVars} = {}) {
  return `<?php
require_once '/wordpress/wp-load.php';
try {
$requested = json_decode('${JSON.stringify(versions)}', true);
$actual = ['wp' => get_bloginfo('version'), 'php' => PHP_VERSION, 'theme' => get_stylesheet(), 'isBlockTheme' => wp_is_block_theme(), 'permalinkStructure' => get_option('permalink_structure'), 'phpIni' => ['max_input_vars' => (int) ini_get('max_input_vars')], 'fixture' => true, 'requested' => $requested, 'checkedAt' => gmdate('c')];
$wp_matches = $actual['wp'] === $requested['wp'] || (substr_count($requested['wp'], '.') === 1 && strpos($actual['wp'], $requested['wp'] . '.') === 0);
if ($requested['wp'] !== 'latest' && !$wp_matches) throw new RuntimeException('Local WordPress version mismatch: requested ' . $requested['wp'] . ', actual ' . $actual['wp'] . '. Preserve this state; restart without --wp or upgrade the existing local installation separately.');
if ($requested['php'] !== 'latest' && strpos(PHP_VERSION, $requested['php'] . '.') !== 0) throw new RuntimeException('Local PHP version mismatch: requested ' . $requested['php'] . ', actual ' . PHP_VERSION);
${maxInputVars === undefined ? '' : `if ($actual['phpIni']['max_input_vars'] !== ${Number(maxInputVars)}) throw new RuntimeException('Local PHP max_input_vars mismatch');`}
${receipt ? "file_put_contents('/artifacts/environment.json', wp_json_encode($actual));" : ''}
} catch (Throwable $error) { echo $error->getMessage(); exit(1); }
`;
}
