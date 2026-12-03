import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TextEncoder} from 'node:util';
import {URLSearchParams} from 'node:url';
import {request as httpRequest} from 'node:http';
import {bootLocalPhp, createLocalPreviewServer, localMaxInputVars} from '../../harness/lib/local-runtime.mjs';

test('local form capacity defaults to 5000 and rejects invalid limits before boot', () => {
  assert.equal(localMaxInputVars(), 5000);
  assert.equal(localMaxInputVars('12000'), 12000);
  for (const value of ['0', '-1', '999', '100001', '1.5', '5000junk', 'Infinity', '']) {
    assert.throws(() => localMaxInputVars(value), /max-input-vars/);
  }
});

test('loopback HTTP protects real private files and traversal while preserving PHP access and public routes', async () => {
  const marker = 'synthetic-private-file-marker';
  const handler = await bootLocalPhp({phpVersion:'8.3', siteUrl:'http://127.0.0.1:9584', maxInputVars:5000,
    onPHPInstanceCreated:async php => {
      for (const dir of ['/wordpress', '/wordpress/wp-content/database', '/wordpress/wp-content/database-tools',
        '/wordpress/wp-content/uploads', '/wordpress/wp-content/themes/sample', '/wordpress/wp-content/plugins/sample',
        '/wordpress/wp-admin', '/wordpress/wp-json', '/wordpress/.well-known/acme-challenge', '/artifacts', '/wordpress-builder-private']) php.mkdir(dir);
      for (const path of ['/wordpress/wp-content/database/.ht.sqlite', '/wordpress/wp-content/database/plain.sqlite',
        '/wordpress/.env', '/wordpress/wp-config.php.bak', '/wordpress/debug.log', '/artifacts/connection.json',
        '/wordpress-builder-private/upload.pdf', '/wordpress/.well-known/.env']) php.writeFile(path, marker);
      for (const path of ['/wordpress/wp-content/database-tools/readme.txt', '/wordpress/wp-content/uploads/catalog.pdf',
        '/wordpress/wp-content/uploads/产品 image.png', '/wordpress/wp-content/themes/sample/v1.2.min.js',
        '/wordpress/wp-content/uploads/100%-ready.png', '/wordpress/wp-content/uploads/%2eenv.png',
        '/wordpress/wp-content/uploads/photo?.hidden.png', '/wordpress/wp-content/uploads/part#.hidden.png',
        '/wordpress/public', '/wordpress/wp-content/plugins/sample/style.css',
        '/wordpress/.well-known/acme-challenge/token']) php.writeFile(path, 'public fixture');
      for (const path of ['/wordpress/index.php', '/wordpress/wp-login.php', '/wordpress/wp-admin/index.php',
        '/wordpress/wp-admin/admin-ajax.php', '/wordpress/wp-json/index.php']) php.writeFile(path,
        '<?php echo json_encode(["method"=>$_SERVER["REQUEST_METHOD"],"post"=>$_POST,"privateReadable"=>file_exists("/wordpress/wp-content/database/.ht.sqlite")]);');
    }});
  let forwarded = 0;
  const server = createLocalPreviewServer({request:args => { forwarded++; return handler.request(args); }});
  try {
    // The real unguarded Playground handler returns the existing file, including
    // an outside-root traversal after its two decoding stages. No real DB is read.
    for (const path of ['/wp-content/database/.ht.sqlite', '/%252e%252e%252fartifacts/connection.json']) {
      const result = await handler.request({url:path, method:'GET'});
      assert.equal(result.httpStatusCode, 200, `baseline ${path}`);
      assert.equal(result.text, marker, `baseline ${path}`);
    }
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const send = (path, method = 'GET', body) => new Promise((resolve, reject) => {
      const request = httpRequest({host:'127.0.0.1', port:address.port, path, method,
        headers:body ? {'content-type':'application/x-www-form-urlencoded'} : {}}, response => {
        const chunks = [];
        response.on('data', chunk => chunks.push(chunk));
        response.on('end', () => resolve({status:response.statusCode, headers:response.headers, body:Buffer.concat(chunks).toString()}));
        response.on('error', reject);
      });
      request.on('error', reject);
      request.end(body);
    });
    const privatePaths = ['/wp-content/database/.ht.sqlite', '/wp-content/database/plain.sqlite', '/.env', '/.git/config',
      '/wp-config.php', '/wp-config.php.bak', '/debug.log', '/error_log', '/artifacts/connection.json',
      '/wordpress-builder-private/upload.pdf', '/shop/wp-content/database/plain.sqlite', '/wp-content//database/plain.sqlite',
      '/wp-content%2fdatabase%2f.ht.sqlite', '/wp-content%252fdatabase%252f.ht.sqlite', '/%2eenv', '/%252eenv',
      '/%252e%252e%252fartifacts/connection.json', '/x/%252e%252e/wp-login.php', '/x/../wp-login.php',
      '/wp-content%5cdatabase%5c.ht.sqlite', '/wp-content%255cdatabase%255c.ht.sqlite', '/%00wp-login.php',
      '/.well-known/.env', '//wp-content/database/.ht.sqlite', 'http://localhost/wp-content/database/.ht.sqlite', '/%zz'];
    for (const path of privatePaths) {
      for (const method of ['GET', 'HEAD', 'POST', 'OPTIONS']) {
        const result = await send(path, method, method === 'POST' ? 'v=1' : undefined);
        assert.equal(result.status, 404, `${method} ${path}`);
        assert.equal(result.headers['cache-control'], 'no-store');
        assert.equal(result.body, method === 'HEAD' ? '' : 'Not found');
      }
    }
    assert.equal(forwarded, 0, 'private requests must be blocked before PHP dispatch');
    const publicPaths = ['/', '/wp-login.php', '/wp-admin/', '/wp-admin/admin-ajax.php', '/wp-json/',
      '/?rest_route=/wp/v2/products&example=/wp-content/database/.ht.sqlite',
      '/wp-content/database-tools/readme.txt', '/wp-content/uploads/catalog.pdf',
      '/wp-content/uploads/%E4%BA%A7%E5%93%81%20image.png', '/wp-content/themes/sample/v1.2.min.js',
      '/wp-content/uploads/100%2525-ready.png', '/wp-content/uploads/%25252eenv.png',
      '/wp-content/uploads/photo%253f.hidden.png', '/wp-content/uploads/part%2523.hidden.png', '/public%3ffile=/.env',
      '/wp-content/plugins/sample/style.css', '/.well-known/acme-challenge/token'];
    for (const path of publicPaths) {
      const result = await send(path);
      assert.equal(result.status, 200, `public ${path}`);
      assert.doesNotMatch(result.body, /synthetic-private-file-marker/);
    }
    const posted = await send('/?rest_route=/example&file=.env', 'POST', 'field=kept');
    assert.equal(posted.status, 200);
    assert.deepEqual(JSON.parse(posted.body), {method:'POST', post:{field:'kept'}, privateReadable:true});
    const php = await handler.getPrimaryPhp();
    const internal = await php.run({code:'<?php echo file_get_contents("/artifacts/connection.json");'});
    assert.equal(internal.text, marker, 'internal PHP/CLI access remains available');
  } finally {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    await handler[Symbol.asyncDispose]();
  }
});

test('loopback serializes concurrent requests to the real single PHP instance without mixing input', async () => {
  const handler = await bootLocalPhp({phpVersion:'8.3', siteUrl:'http://127.0.0.1:9585', maxInputVars:5000,
    onPHPInstanceCreated:async php => {
      php.mkdir('/wordpress');
      php.writeFile('/wordpress/index.php', '<?php usleep(80000); echo json_encode(["id"=>$_GET["id"],"method"=>$_SERVER["REQUEST_METHOD"],"post"=>$_POST,"cookie"=>$_COOKIE["request_id"]??null,"sapi"=>PHP_SAPI,"setup"=>file_get_contents("/wordpress/setup-value")]);');
    }});
  const php = await handler.getPrimaryPhp();
  await php.run({code:'<?php file_put_contents("/wordpress/setup-value", "prepared-before-http");'});
  const server = createLocalPreviewServer(handler);
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const send = async (id, body) => {
      const response = await fetch(`http://127.0.0.1:${address.port}/?id=${id}`, {
        method:body ? 'POST' : 'GET', headers:{cookie:`request_id=${id}`, ...(body ? {'content-type':'application/x-www-form-urlencoded'} : {})},
        body, signal:globalThis.AbortSignal.timeout(10000),
      });
      return {status:response.status, text:await response.text()};
    };
    const replies = await Promise.all([send('first'), send('second', 'field=second'), send('third')]);
    assert.deepEqual(replies.map(reply => reply.status), [200, 200, 200]);
    assert.deepEqual(replies.map(reply => JSON.parse(reply.text)), [
      {id:'first', method:'GET', post:[], cookie:'first', sapi:'wasm', setup:'prepared-before-http'},
      {id:'second', method:'POST', post:{field:'second'}, cookie:'second', sapi:'wasm', setup:'prepared-before-http'},
      {id:'third', method:'GET', post:[], cookie:'third', sapi:'wasm', setup:'prepared-before-http'},
    ]);
    const later = await send('later');
    assert.equal(later.status, 200);
    assert.equal(JSON.parse(later.text).id, 'later');
  } finally {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    await handler[Symbol.asyncDispose]();
  }
});

test('a failed preview request releases the queue for subsequent requests', async () => {
  const expected = new Error('synthetic preview failure');
  const logged = [];
  const originalError = console.error;
  console.error = error => { if (error === expected) logged.push(error); else originalError(error); };
  const server = createLocalPreviewServer({request:async ({url}) => {
    if (url === '/fail') throw expected;
    return {httpStatusCode:200, headers:{'content-type':'text/plain'}, bytes:Buffer.from('next request succeeded')};
  }});
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const origin = `http://127.0.0.1:${address.port}`;
    const failed = await fetch(origin + '/fail', {signal:globalThis.AbortSignal.timeout(5000)});
    assert.equal(failed.status, 500);
    assert.equal(await failed.text(), 'Local preview request failed');
    const next = await fetch(origin + '/', {signal:globalThis.AbortSignal.timeout(5000)});
    assert.equal(next.status, 200);
    assert.equal(await next.text(), 'next request succeeded');
    assert.deepEqual(logged, [expected]);
  } finally {
    console.error = originalError;
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  }
});

test('startup capacity controls the real PHP POST parser and remains effective on later requests', async () => {
  const body = new TextEncoder().encode(new URLSearchParams(Array.from({length:1201}, (_, index) => ['v' + index, String(index)])).toString());
  for (const maxInputVars of [1000, 5000]) {
    const handler = await bootLocalPhp({phpVersion:'8.3', siteUrl:'http://127.0.0.1:9583', maxInputVars,
      onPHPInstanceCreated:async php => {
        php.mkdir('/wordpress');
        php.writeFile('/wordpress/index.php', '<?php echo json_encode(["max"=>(int)ini_get("max_input_vars"),"count"=>count($_POST),"last"=>$_POST["v1200"]??null]);');
      }});
    try {
      for (let request = 0; request < 2; request++) {
        const result = await handler.request({url:'/', method:'POST', headers:{'content-type':'application/x-www-form-urlencoded'}, body});
        const data = JSON.parse(result.text.slice(result.text.indexOf('{"max"')));
        assert.equal(data.max, maxInputVars);
        if (maxInputVars === 1000) {
          assert.ok(data.count < 1201);
          assert.equal(data.last, null);
        } else {
          assert.equal(data.count, 1201);
          assert.equal(data.last, '1200');
          assert.doesNotMatch(result.text + result.errors, /Input variables exceeded/);
        }
      }
    } finally { await handler[Symbol.asyncDispose](); }
  }
});
