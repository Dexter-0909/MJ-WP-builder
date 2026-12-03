import {mkdirSync, writeFileSync, readFileSync, copyFileSync, existsSync, unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {rankMathConfig, rankMathSetupPhp} from './seo.mjs';
import {acfProSetupHint, verifyAcfProProjectArchive} from './acf-pro.mjs';
import {gtranslateInitializationPhp} from './gtranslate.mjs';
import {litespeedSetupPhp} from './litespeed.mjs';

export function localPluginContract(project) {
  if (project.mode === 'external') throw new Error('Local provisioning requires a source project');
  if (project.requiredPlugins.includes('advanced-custom-fields-pro') && !project.acfPro) throw new Error(acfProSetupHint);
  return project.requiredPlugins.map(slug => {
    const version = slug === 'advanced-custom-fields-pro' ? project.acfPro?.version : project.pluginVersions?.[slug];
    if (!/^[a-z0-9-]+$/.test(slug) || !/^\d+(\.\d+)+$/.test(version ?? '')) throw new Error(`Missing fixed plugin version: ${slug}`);
    return {slug, version, archive: `/artifacts/${slug}.zip`};
  });
}

export async function prepareLocalPlugins(projectRoot, project, artifacts) {
  const plugins = localPluginContract(project);
  mkdirSync(artifacts, {recursive:true, mode:0o700});
  const receipt = join(artifacts, 'plugins-ready.json');
  if (existsSync(receipt)) unlinkSync(receipt);
  for (const plugin of plugins) {
    const dest = join(artifacts, `${plugin.slug}.zip`);
    if (plugin.slug === 'advanced-custom-fields-pro') {
      copyFileSync(verifyAcfProProjectArchive(projectRoot, project).archive, dest);
    } else {
      const url = `https://downloads.wordpress.org/plugin/${plugin.slug}.${plugin.version}.zip`;
      let response, bytes;
      try {
        response = await fetch(url, {signal:globalThis.AbortSignal.timeout(120000)});
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        bytes = Buffer.from(await response.arrayBuffer());
      } catch (error) {
        const code = error?.cause?.code ?? error?.code;
        const length = response?.headers.get('content-length');
        const context = response ? `; HTTP ${response.status}${/^\d+$/.test(length ?? '') ? `; declared bytes ${length}` : ''}` : '';
        const detail = error instanceof Error ? error.message : String(error);
        throw new Error(`Plugin download failed: ${plugin.slug}@${plugin.version} (${url}${context}): ${detail}${code ? ` [${code}]` : ''}`, {cause:error});
      }
      // A truncated body never replaces an existing package or reaches the installer.
      writeFileSync(dest, bytes, {mode:0o600});
    }
  }
  writeFileSync(join(artifacts, 'plugin-contract.json'), JSON.stringify({plugins, business:project.plugin, disabled:project.disabledPlugins ?? []}), {mode:0o600});
  if (project.requiredPlugins.includes('gtranslate')) {
    writeFileSync(join(artifacts, 'gtranslate-setup.php'), '<?php\n' + gtranslateInitializationPhp(), {mode:0o600});
  }
  if (project.requiredPlugins.includes('litespeed-cache')) {
    writeFileSync(join(artifacts, 'litespeed-setup.php'), '<?php\n' + litespeedSetupPhp(), {mode:0o600});
  }
  const code = readFileSync(fileURLToPath(new URL('../../scripts/fixtures/local-plugins.php', import.meta.url)), 'utf8');
  writeFileSync(join(artifacts, 'local-plugins.php'), code, {mode:0o600});
  return {step:'runPHP', code:"<?php require '/wordpress/wp-load.php'; try { require '/artifacts/local-plugins.php'; } catch (Throwable $error) { echo $error->getMessage(); exit(1); }"};
}

/** Configure a newly installed local SEO provider once; preserve subsequent admin edits. */
export function prepareLocalSeo(project, artifacts) {
  if (!project.requiredPlugins.includes('seo-by-rank-math')) return null;
  mkdirSync(artifacts, {recursive:true, mode:0o700});
  writeFileSync(join(artifacts, 'rankmath-config.json'), JSON.stringify(rankMathConfig(project)), {mode:0o600});
  writeFileSync(join(artifacts, 'rankmath-setup.php'), rankMathSetupPhp(), {mode:0o600});
  const code = `<?php
require_once '/wordpress/wp-load.php';
if (!in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['127.0.0.1', 'localhost'], true)) throw new RuntimeException('Local SEO requires loopback');
if (!defined('RANK_MATH_VERSION')) throw new RuntimeException('Rank Math is not active');
if (!get_option('rank_math_is_configured')) {
  $args = ['/artifacts/rankmath-config.json'];
  require '/artifacts/rankmath-setup.php';
}
if (!get_option('rank_math_is_configured')) throw new RuntimeException('Local SEO initialization failed');
`;
  writeFileSync(join(artifacts, 'local-seo.php'), code, {mode:0o600});
  return {step:'runPHP', code:"<?php try { require '/artifacts/local-seo.php'; } catch (Throwable $error) { echo $error->getMessage(); exit(1); }"};
}
