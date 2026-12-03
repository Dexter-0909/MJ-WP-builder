import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadNodeRuntime} from '@php-wasm/node';
import {PHP} from '@php-wasm/universal';
import {litespeedDefaults, litespeedSetupPhp} from '../../harness/lib/litespeed.mjs';
import {syncRemotePlugins} from '../../harness/lib/ops.mjs';

test('LiteSpeed initializes through native hooks once; existing false, empty, legacy and network settings survive', async () => {
  const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions: {processId: 1}}));
  try {
    const result = await php.run({code: `<?php
define('LSCWP_V', '7.9.2');
$options = []; $runtime = []; $writes = 0; $network = false; $bad_readback = false; $cache_readback = null;
$wpdb = new class {
    public $options = 'wp_options', $last_error = '';
    public function prepare($query, $value) { return $query; }
    public function esc_like($value) { return $value; }
    public function get_var($query) {
        if ($GLOBALS['query_failed'] ?? false) { $this->last_error = 'synthetic read failure'; return null; }
        foreach (array_keys($GLOBALS['options']) as $key) if (str_starts_with($key, 'litespeed.conf.')) return $key;
        return null;
    }
};
function is_multisite() { return $GLOBALS['network']; }
function get_option($name, $default = false) { return array_key_exists($name, $GLOBALS['options']) ? $GLOBALS['options'][$name] : $default; }
function has_action($name) { return 10; }
function has_filter($name) { return 10; }
function do_action($name, $values) {
    if ($name !== 'litespeed_save_conf') throw new Exception('Unexpected action');
    $GLOBALS['writes']++;
    foreach ($values as $key => $value) $GLOBALS['options']['litespeed.conf.' . $key] = $value;
    $GLOBALS['runtime'] = $values;
    if ($GLOBALS['bad_readback']) $GLOBALS['runtime']['cache-browser'] = false;
}
function apply_filters($name, $key) { return $key === 'cache' && $GLOBALS['cache_readback'] !== null ? $GLOBALS['cache_readback'] : $GLOBALS['runtime'][$key]; }
${litespeedSetupPhp()}
$fresh = !wordpress_builder_litespeed_has_settings();
if ($fresh) wordpress_builder_litespeed_initialize();
$first = $runtime;
if (!wordpress_builder_litespeed_has_settings()) wordpress_builder_litespeed_initialize();
$preserved = [];
foreach ([['litespeed.conf.cache-browser' => false], ['litespeed.conf.cache-force_uri' => []], ['litespeed-cache-conf' => []], ['litespeed-cache-conf' => false], ['litespeed-cache-conf' => null]] as $saved) {
    $options = $saved;
    if (!wordpress_builder_litespeed_has_settings()) wordpress_builder_litespeed_initialize();
    $preserved[] = $options === $saved;
}
$options = []; $network = true; $network_preserved = wordpress_builder_litespeed_has_settings(); $network = false;
$initialization_writes = $writes; $cache_cases = [];
foreach ([false, 0, true, 1, 2, '0'] as $cache_value) {
    $cache_readback = $cache_value;
    try { wordpress_builder_litespeed_initialize(); $cache_cases[] = 'accepted'; }
    catch (Throwable $caught) { $cache_cases[] = $caught->getMessage(); }
}
$cache_readback = null; $options = []; $query_failed = true; $before_failed_capture = $writes;
try { if (!wordpress_builder_litespeed_has_settings()) wordpress_builder_litespeed_initialize(); $inspection_failed = false; }
catch (RuntimeException $caught) { $inspection_failed = $caught->getMessage() === 'LiteSpeed Cache settings inspection failed' && $writes === $before_failed_capture; }
$query_failed = false; $wpdb->last_error = ''; $bad_readback = true; $error = '';
try { wordpress_builder_litespeed_initialize(); } catch (Throwable $caught) { $error = $caught->getMessage(); }
echo json_encode(compact('first', 'preserved', 'network_preserved', 'initialization_writes', 'cache_cases', 'inspection_failed', 'error'));
`});
    assert.equal(result.exitCode, 0, result.errors);
    const value = JSON.parse(result.text);
    assert.deepEqual(value.first, litespeedDefaults);
    assert.deepEqual(value.preserved, [true, true, true, true, true]);
    assert.equal(value.network_preserved, true);
    assert.equal(value.inspection_failed, true);
    assert.equal(value.initialization_writes, 1, 'repeated provisioning and existing settings do not initialize');
    assert.deepEqual(value.cache_cases, ['accepted', 'accepted', ...Array(4).fill('LiteSpeed Cache settings readback failed: cache')]);
    assert.match(value.error, /readback failed: cache-browser/);
  } finally { php.exit(); }
});

test('remote LiteSpeed capture precedes activation and only fresh settings get initialized', async () => {
  const project = {requiredPlugins: ['litespeed-cache'], disabledPlugins: [], pluginVersions: {'litespeed-cache': '7.9.2'}};
  for (const existing of [false, true]) {
    const calls = [];
    const ssh = {wp: (args, options) => {
      calls.push({args, options});
      if (args[0] === 'plugin' && args[1] === 'list') return JSON.stringify(existing ? [{name: 'litespeed-cache', version: '7.9.2', status: 'inactive'}] : []);
      if (args[0] === 'plugin' && args[1] === 'get') return '7.9.2';
      if (args[0] === 'eval' && args[1].includes('echo wp_json_encode(wordpress_builder_litespeed_has_settings())')) return JSON.stringify(existing);
      return '';
    }};
    await syncRemotePlugins(project, ssh);
    const capture = calls.findIndex(call => call.args[0] === 'eval');
    const activate = calls.findIndex(call => call.args[1] === 'activate' || call.args.includes('--activate'));
    const initialize = calls.findIndex(call => call.args[1]?.endsWith('wordpress_builder_litespeed_initialize();'));
    assert.equal(calls[capture].options.operation, 'read');
    assert.ok(capture < activate);
    if (existing) assert.equal(initialize, -1);
    else assert.ok(initialize > activate);
  }
});

test('a native configuration failure prevents the remote ready result', async () => {
  const ssh = {wp: args => {
    if (args[1] === 'list') return '[]';
    if (args[1] === 'get') return '7.9.2';
    if (args[0] === 'eval') {
      if (args[1].endsWith('wordpress_builder_litespeed_initialize();')) throw new Error('native readback failed');
      return 'false';
    }
    return '';
  }};
  const messages = [];
  await assert.rejects(syncRemotePlugins({requiredPlugins: ['litespeed-cache'], disabledPlugins: [], pluginVersions: {'litespeed-cache': '7.9.2'}}, ssh, text => messages.push(text)), /native readback failed/);
  assert.equal(messages.some(text => text.includes('Plugins ready')), false);
});

test('a settings inspection failure stops remote activation and initialization', async () => {
  const calls = [];
  const ssh = {wp: args => {
    calls.push(args);
    if (args[1] === 'list') return '[]';
    if (args[0] === 'eval') throw new Error('LiteSpeed Cache settings inspection failed');
    throw new Error('Unexpected write');
  }};
  await assert.rejects(syncRemotePlugins({requiredPlugins: ['litespeed-cache'], disabledPlugins: [], pluginVersions: {'litespeed-cache': '7.9.2'}}, ssh), /settings inspection failed/);
  assert.equal(calls.some(args => args[1] === 'activate' || args[1] === 'install'), false);
});

test('the Starter review header opts out of LiteSpeed page cache without turning off page optimization', async () => {
  const source = readFileSync('examples/classic-b2b-starter/theme/functions.php', 'utf8');
  const guard = source.slice(source.indexOf('// Preview sites must revalidate HTML'));
  for (const publicSite of [0, 1]) {
    const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions: {processId: 1}}));
    try {
      const result = await php.run({code: `<?php
function get_option($key, $default) { return ${publicSite}; }
function add_filter($name, $callback) { $GLOBALS['headers'] = $callback([]); }
${guard}
echo json_encode(['headers' => $headers, 'noCache' => defined('DONOTCACHEPAGE') && DONOTCACHEPAGE, 'noOptimization' => defined('LITESPEED_NO_PAGEOPTM')]);
`});
      assert.equal(result.exitCode, 0, result.errors);
      const value = JSON.parse(result.text);
      assert.equal(value.noCache, publicSite === 0);
      assert.equal(value.noOptimization, false);
      if (!publicSite) assert.equal(value.headers['Cache-Control'], 'private, no-store, max-age=0');
    } finally { php.exit(); }
  }
});
