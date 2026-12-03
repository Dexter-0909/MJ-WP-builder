import {mkdir, readFile, writeFile, access} from 'node:fs/promises';
import { resolve } from 'node:path';
import {parseArgs} from 'node:util';
import {loadProject, projectFile} from '../harness/lib/config.mjs';
import {prepareLocalPlugins, prepareLocalSeo} from '../harness/lib/local-plugins.mjs';
import {prepareLocalContent, localRuntimeVersions, localRuntimeCheckPhp} from '../harness/lib/local-content.mjs';
import {localWordPressCoreStep} from '../harness/lib/wordpress-core.mjs';
import {localMaxInputVars, resolveLocalWordPressRelease, startLocalRuntime} from '../harness/lib/local-runtime.mjs';

// Only creates a private local fixture. No customer credentials or production host changes.
const {values} = parseArgs({options:{project:{type:'string'},port:{type:'string'},wp:{type:'string'},php:{type:'string'},'max-input-vars':{type:'string'},'with-content':{type:'boolean'},'replace-content':{type:'boolean'},'with-nav':{type:'boolean'}}});
const projectRoot = values.project ? resolve(values.project) : null;
const project = projectRoot ? loadProject(projectRoot) : null;
if (!values['with-content'] && (values['replace-content'] || values['with-nav'])) throw new Error('--replace-content/--with-nav require --with-content');
if (values['with-content'] && !project) throw new Error('--with-content requires a customer --project');
const maxInputVars = localMaxInputVars(values['max-input-vars']);
const port = Number(values.port ?? 9462);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid local port');
const out = projectRoot ? resolve(projectRoot, '.wordpress-builder/local') : resolve('.lab');
await mkdir(out, { recursive: true, mode: 0o700 });
await mkdir(resolve(out, 'artifacts'), { recursive: true, mode: 0o700 });
await mkdir(resolve(out, 'wordpress'), { recursive: true, mode: 0o700 });
await mkdir(resolve(out, 'inquiry-private'), { recursive: true, mode: 0o700 });
let installed = false;
try { await access(resolve(out, 'wordpress/wp-load.php')); installed = true; }
catch (error) { if (error.code !== 'ENOENT') throw error; }
let installedWordPress;
if (installed) {
  const versionPhp = await readFile(resolve(out, 'wordpress/wp-includes/version.php'), 'utf8');
  installedWordPress = versionPhp.match(/^\s*\$wp_version\s*=\s*['"]([^'"]+)['"]/m)?.[1];
  if (!installedWordPress) throw new Error('Could not read the installed WordPress version; preserve this preview and inspect its core files.');
}
const requested = localRuntimeVersions(values, installedWordPress);
const release = !installed || requested.wp === 'latest' ? await resolveLocalWordPressRelease(requested.wp) : null;
const versions = release ? {...requested, wp:release.version} : requested;
const bootstrap = `<?php
require '/wordpress/wp-load.php';
$user = get_user_by('login', 'admin');
if (!$user) throw new Exception('Missing lab administrator');
$path = '/artifacts/connection.json';
if (!file_exists($path)) {
  update_option('blogname', 'Codex WordPress Lab');
  update_option('blog_public', '0');
  $result = WP_Application_Passwords::create_new_application_password($user->ID, array('name' => 'Codex isolated lab'));
  if (is_wp_error($result)) throw new Exception('Cannot create application password');
  file_put_contents($path, json_encode(array('site' => home_url(), 'username' => 'admin', 'password' => $result[0])));
}
chmod($path, 0600);

`;
const auth = "<?php\n// Local fixture only: enable real application-password authentication on loopback HTTP.\nadd_filter('wp_is_application_passwords_available', '__return_true');\n";
const blueprint = { preferredVersions:versions, steps: [
  { step: 'runPHP', code: localRuntimeCheckPhp(versions, {maxInputVars}) },
  { step: 'mkdir', path: '/wordpress/wp-content/mu-plugins' },
  { step: 'writeFile', path: '/wordpress/wp-content/mu-plugins/codex-lab.php', data: auth },
  { step: 'runPHP', code: bootstrap },
] };
const mounts = [];
if (project) {
  const content = values['with-content'] ? prepareLocalContent(projectRoot, project, resolve(out, 'artifacts'), {replaceContent:values['replace-content'], withNav:values['with-nav']}) : null;
  blueprint.steps.push(await prepareLocalPlugins(projectRoot, project, resolve(out, 'artifacts')));
  blueprint.steps.push({step:'activateTheme',themeFolderName:project.theme});
  const coreStep = localWordPressCoreStep(project, {installed});
  if (coreStep) blueprint.steps.push(coreStep);
  const seoStep = prepareLocalSeo(project, resolve(out, 'artifacts'));
  if (seoStep) blueprint.steps.push(seoStep);
  mounts.push({hostPath:projectFile(projectRoot, project.paths.theme), vfsPath:'/wordpress/wp-content/themes/' + project.theme}, {hostPath:projectFile(projectRoot, project.paths.plugin), vfsPath:'/wordpress/wp-content/plugins/' + project.plugin});
  if (content) {
    blueprint.steps.push(content.step);
    for (let index = 0; index < content.mounts.length; index += 3) mounts.push({hostPath:content.mounts[index + 1], vfsPath:content.mounts[index + 2]});
  }
}
blueprint.steps.push({step:'runPHP', code:localRuntimeCheckPhp(versions, {receipt:true, maxInputVars})});
await writeFile(resolve(out, 'blueprint.json'), JSON.stringify(blueprint, null, 2), { mode: 0o600 });
console.log(`Starting ${project ? 'project preview with required plugins' : 'generic test fixture (not a Starter preview)'} at http://127.0.0.1:${port}; private state: ${out}`);
const runtime = await startLocalRuntime({release, port, installed, blueprint, maxInputVars, mounts:[
  {hostPath:resolve(out, 'wordpress'), vfsPath:'/wordpress'},
  {hostPath:resolve(out, 'artifacts'), vfsPath:'/artifacts'},
  {hostPath:resolve(out, 'inquiry-private'), vfsPath:'/wordpress-builder-private'},
  ...mounts,
]});
console.log(`Local preview ready at http://127.0.0.1:${port}; max_input_vars=${maxInputVars}`);
let closing = false;
const close = async () => { if (closing) return; closing = true; await runtime.dispose(); };
process.on('SIGINT', close);
process.on('SIGTERM', close);
