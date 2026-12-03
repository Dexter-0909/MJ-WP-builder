import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {loadNodeRuntime} from '@php-wasm/node';
import {PHP} from '@php-wasm/universal';

test('gallery delegates attachment markup to WordPress and retains escaped URL-only images', async () => {
  const php = new PHP(await loadNodeRuntime('8.3', {emscriptenOptions: {processId: 1}}));
  try {
    php.writeFile('/components.php', readFileSync(new URL('../examples/classic-b2b-starter/theme/inc/components.php', import.meta.url)));
    const result = await php.run({code: `<?php
define('ABSPATH', '/');
function esc_attr($s) { return htmlspecialchars($s, ENT_QUOTES); }
function esc_url($s) { return htmlspecialchars($s, ENT_QUOTES); }
function esc_html($s) { return htmlspecialchars($s, ENT_QUOTES); }
function wp_get_attachment_image($id, $size, $icon, $attributes) {
    $GLOBALS['calls'][] = [$id, $size, $attributes];
    return $id === 9 ? '<img src="native-' . $size . '.jpg" width="800" height="600" srcset="native-small.jpg 400w, native-large.jpg 800w" sizes="50vw" alt="Native">' : '';
}
function media_placeholder(...$args) { return 'Empty gallery'; }
require '/components.php';
$native = Starter\\Theme\\product_gallery_image(['id' => 9, 'url' => 'original.jpg'], 'large', ['alt' => 'Product']);
$external = Starter\\Theme\\product_gallery_image(['url' => 'https://example.test/image.jpg'], 'large', ['alt' => 'A & B', 'sizes' => '99vw', 'srcset' => 'old.jpg 400w', 'width' => 999, 'height' => 999, 'loading' => 'eager']);
$stale = Starter\\Theme\\product_gallery_image(['id' => 404, 'url' => 'fallback.jpg'], 'full');
ob_start(); Starter\\Theme\\component_product_gallery(['title' => 'Product', 'images' => [['id' => 9, 'url' => 'original.jpg'], ['url' => 'https://example.test/image.jpg']]]); $gallery = ob_get_clean();
ob_start(); Starter\\Theme\\component_product_gallery(['title' => 'Product', 'images' => []]); $empty = ob_get_clean();
echo json_encode(compact('native', 'external', 'stale', 'gallery', 'empty') + ['calls' => $GLOBALS['calls']]);`});
    assert.equal(result.exitCode, 0, result.errors);
    const data = JSON.parse(result.text);
    assert.match(data.native, /srcset="native-small/);
    assert.match(data.native, /width="800"/);
    assert.match(data.external, /alt="A &amp; B"/);
    assert.doesNotMatch(data.external, /srcset|sizes=|width=|height=/);
    assert.match(data.stale, /src="fallback.jpg"/);
    assert.equal((data.gallery.match(/class="gallery-main-source"/g) || []).length, 2);
    assert.equal((data.gallery.match(/class="gallery-full-source"/g) || []).length, 2);
    assert.ok(data.calls.some(call => call[0] === 9 && call[1] === 'thumbnail'));
    assert.match(data.empty, /Empty gallery/);
    assert.doesNotMatch(data.empty, /gallery-main|<img/);
  } finally { php.exit(); }
});

test('switching a native image to a URL-only image removes stale responsive and dimension attributes', () => {
  const source = readFileSync(new URL('../examples/classic-b2b-starter/theme/assets/js/nav.js', import.meta.url), 'utf8');
  const functionSource = source.slice(source.indexOf('    function copyImage('), source.indexOf('    function updateViewer('));
  const element = attributes => ({
    attributes: {...attributes},
    getAttribute(name) { return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
  });
  const image = element({src:'first.jpg', srcset:'first-400.jpg 400w', sizes:'50vw', width:'800', height:'600', fetchpriority:'high'});
  const second = element({src:'second.jpg', srcset:'second-600.jpg 600w', sizes:'70vw', width:'1200', height:'900', alt:'Second'});
  const external = element({src:'https://example.test/external.jpg', alt:'External'});
  const context = {image, second, external};
  runInNewContext(functionSource + '\ncopyImage(image, second);', context);
  assert.deepEqual(image.attributes, second.attributes);
  runInNewContext('copyImage(image, external);', context);
  assert.deepEqual(image.attributes, external.attributes);
  runInNewContext('copyImage(image, second);', context);
  assert.deepEqual(image.attributes, second.attributes);
});
