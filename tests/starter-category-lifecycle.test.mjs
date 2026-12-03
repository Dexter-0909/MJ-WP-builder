import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadNodeRuntime} from '@php-wasm/node';
import {PHP} from '@php-wasm/universal';

test('orphaned category pages return 404 without changing saved content and recover after rebinding', async () => {
  const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions: {processId: 1}}));
  try {
    php.writeFile('/category-pages.php', readFileSync(new URL('../examples/classic-b2b-starter/plugin/includes/category-pages.php', import.meta.url)));
    const result = await php.run({code: `<?php
define('ABSPATH', '/');
class WP_Term { public function __construct(public int $term_id) {} }
class WP_Query { public bool $is_404 = false; public function set_404() { $this->is_404 = true; } }
$terms = [3 => new WP_Term(3), 4 => new WP_Term(4)];
$meta = ['category_collection' => 3, 'category_intro' => 'Keep this introduction', 'category_content_sections' => [['body' => 'Keep all rows']], '_wp_page_template' => 'customer-template.php'];
$post = ['ID' => 21, 'post_status' => 'publish', 'post_content' => 'Keep native content'];
$target = 'starter_category'; $actions = []; $filters = [];
function add_action($tag, $callback, $priority = 10, ...$rest) { $GLOBALS['actions'][$tag][] = [$callback, $priority]; }
function add_filter($tag, $callback, ...$rest) { $GLOBALS['filters'][$tag] = $callback; }
function get_post_meta($id, $key, $single) { return $GLOBALS['meta'][$key] ?? ''; }
function get_term($id, $taxonomy) { return $GLOBALS['terms'][$id] ?? false; }
function get_queried_object_id() { return 21; }
function is_singular($type) { return $GLOBALS['target'] === $type; }
function status_header($status) { $GLOBALS['status'] = $status; }
function nocache_headers() { $GLOBALS['noCache'] = true; }
require '/category-pages.php';
function request_page() {
    $GLOBALS['wp_query'] = new WP_Query(); $GLOBALS['status'] = 200; $GLOBALS['noCache'] = false; $GLOBALS['filters'] = [];
    Starter\\Model\\protect_orphaned_category_page();
    return [$GLOBALS['status'], $GLOBALS['wp_query']->is_404, $GLOBALS['noCache'], $GLOBALS['filters']['redirect_canonical'] ?? null];
}
$valid = request_page();
$before = serialize([$post, $meta]); unset($terms[3]);
$deleted = request_page(); $deletePreserved = serialize([$post, $meta]) === $before;
$meta['category_collection'] = ''; $before = serialize([$post, $meta]);
$unbound = request_page(); $unboundPreserved = serialize([$post, $meta]) === $before;
$meta['category_collection'] = 4; $before = serialize([$post, $meta]);
$rebound = request_page(); $reboundPreserved = serialize([$post, $meta]) === $before;
$meta['category_collection'] = 999; $target = 'page'; $ordinary = request_page();
echo json_encode(compact('valid', 'deleted', 'deletePreserved', 'unbound', 'unboundPreserved', 'rebound', 'reboundPreserved', 'ordinary', 'actions'));
`});
    assert.equal(result.exitCode, 0, result.errors);
    const data = JSON.parse(result.text);
    assert.deepEqual(data.valid, [200, false, false, null]);
    assert.deepEqual(data.deleted, [404, true, true, '__return_false']);
    assert.deepEqual(data.unbound, data.deleted);
    assert.deepEqual(data.rebound, data.valid);
    assert.deepEqual(data.ordinary, data.valid);
    assert.ok(data.deletePreserved && data.unboundPreserved && data.reboundPreserved);
    assert.deepEqual(data.actions.wp, [['Starter\\Model\\protect_orphaned_category_page', 1]]);
  } finally { php.exit(); }
});

test('missing category renders a normal not-found page rather than public editor instructions', async () => {
  const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions: {processId: 2}}));
  try {
    php.writeFile('/theme-category.php', readFileSync(new URL('../examples/classic-b2b-starter/theme/inc/category-pages.php', import.meta.url)));
    const result = await php.run({code: `<?php
define('ABSPATH', '/');
function add_action(...$args) {} function add_filter(...$args) {}
function get_queried_object() { return null; }
function get_template_part($name) { echo 'Template: ' . $name; }
require '/theme-category.php';
Starter\\Theme\\render_category_page();`});
    assert.equal(result.exitCode, 0, result.errors);
    assert.equal(result.text, 'Template: 404');
  } finally { php.exit(); }
});

test('Rank Math sitemap excludes only orphaned Starter category pages and restores rebound pages', async () => {
  const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions: {processId: 3}}));
  try {
    php.writeFile('/category-pages.php', readFileSync(new URL('../examples/classic-b2b-starter/plugin/includes/category-pages.php', import.meta.url)));
    const result = await php.run({code: `<?php
define('ABSPATH', '/');
class WP_Term { public function __construct(public int $term_id) {} }
class WP_Post { public function __construct(public int $ID, public string $post_type) {} }
$terms = [3 => new WP_Term(3), 4 => new WP_Term(4)];
$meta = ['category_collection' => 3, 'category_intro' => 'Keep all content'];
$filters = [];
function add_action(...$args) {}
function add_filter($tag, $callback, $priority = 10, $accepted = 1) { $GLOBALS['filters'][$tag] = [$callback, $priority, $accepted]; }
function get_post_meta($id, $key, $single) { return $GLOBALS['meta'][$key] ?? ''; }
function get_term($id, $taxonomy) { return $GLOBALS['terms'][$id] ?? false; }
require '/category-pages.php';
[$filter, $priority, $accepted] = $filters['rank_math/sitemap/entry'];
$entry = ['loc' => 'https://example.test/product-category/retained/'];
$category = (object) ['ID' => 21, 'post_type' => 'starter_category']; // Rank Math XML uses database row objects.
$valid = $filter($entry, 'post', $category);
unset($terms[3]); $before = serialize($meta);
$deleted = $filter($entry, 'post', $category); $preserved = serialize($meta) === $before;
$deletedWpPost = $filter($entry, 'post', new WP_Post(21, 'starter_category'));
$meta['category_collection'] = ''; $unbound = $filter($entry, 'post', $category);
$meta['category_collection'] = 4; $rebound = $filter($entry, 'post', $category);
$priorExcluded = $filter(false, 'post', $category);
$meta['category_collection'] = 999;
$unrelated = [];
foreach (['post', 'page', 'starter_product'] as $type) $unrelated[] = $filter($entry, 'post', new WP_Post(22, $type));
$unrelated[] = $filter($entry, 'term', new WP_Term(3));
$unrelated[] = $filter($entry, 'user', (object) ['ID' => 1]);
echo json_encode(compact('entry', 'valid', 'deleted', 'deletedWpPost', 'preserved', 'unbound', 'rebound', 'priorExcluded', 'unrelated', 'priority', 'accepted'));
`});
    assert.equal(result.exitCode, 0, result.errors);
    const data = JSON.parse(result.text);
    assert.deepEqual(data.valid, data.entry);
    assert.equal(data.deleted, false);
    assert.equal(data.deletedWpPost, false);
    assert.equal(data.unbound, false);
    assert.deepEqual(data.rebound, data.entry);
    assert.equal(data.priorExcluded, false);
    assert.ok(data.preserved);
    assert.ok(data.unrelated.every(entry => JSON.stringify(entry) === JSON.stringify(data.entry)));
    assert.equal(data.priority, 10);
    assert.equal(data.accepted, 3);
  } finally { php.exit(); }
});
