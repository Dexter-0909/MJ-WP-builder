import {readFileSync} from 'node:fs';
import {loadNodeRuntime} from '@php-wasm/node';
import {PHP} from '@php-wasm/universal';
import {unresolvedWordPressClasses} from './php-class-references.mjs';

// Inspect source without evaluating client PHP or mounting the host filesystem.
const input = JSON.parse(readFileSync(0, 'utf8'));
const php = new PHP(await loadNodeRuntime(input.version, {emscriptenOptions: {processId: 1}}));
let result;
try {
  if (input.classes) {
    php.writeFile('/sources.json', JSON.stringify(input.files));
    const response = await php.run({code: `<?php
$results = [];
foreach (json_decode(file_get_contents('/sources.json'), true) as $file) {
  try {
    $tokens = token_get_all(base64_decode($file['source']));
    $entry = ['file' => $file['file'], 'pass' => true];
    $entry['tokens'] = [];
    foreach ($tokens as $token) {
      if (is_array($token) && in_array($token[0], [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT, T_INLINE_HTML, T_OPEN_TAG, T_CLOSE_TAG], true)) continue;
      $entry['tokens'][] = is_array($token) ? [token_name($token[0]), $token[1]] : ['', $token];
    }
    $results[] = $entry;
  } catch (Throwable $error) {
    $results[] = ['file' => $file['file'], 'pass' => false, 'detail' => $error->getMessage()];
  }
}
echo json_encode(['version' => PHP_VERSION, 'checks' => $results]);`});
    if (response.exitCode !== 0) throw new Error(response.errors || 'PHP parser failed');
    result = JSON.parse(response.text);
    for (const check of result.checks) {
      if (check.pass) {check.findings = unresolvedWordPressClasses(check.tokens); delete check.tokens;}
    }
  } else {
    const response = await php.run({code: '<?php echo PHP_VERSION;'});
    if (response.exitCode !== 0) throw new Error(response.errors || 'PHP version read failed');
    result = {version: response.text, checks: []};
  }
} finally {
  php.exit();
}

if (!input.classes && input.files.length) {
  // cli() is one-shot and cannot share the run() instance used above.
  const lint = new PHP(await loadNodeRuntime(input.version, {emscriptenOptions: {processId: 1}}));
  try {
    lint.mkdir('/lint');
    const paths = input.files.map((file, index) => {
      const path = `/lint/${index}.php`;
      lint.writeFile(path, Buffer.from(file.source, 'base64'));
      return path;
    });
    const response = await lint.cli(['php', '-l', ...paths]);
    const [stdout, stderr, exitCode] = await Promise.all([response.stdoutText, response.stderrText, response.exitCode]);
    const lines = new Set(stdout.split(/\r?\n/));
    const diagnostics = `${stdout}\n${stderr}`.split(/\r?\n/);
    result.checks = input.files.map(({file}, index) => {
      const path = paths[index];
      const pass = lines.has(`No syntax errors detected in ${path}`);
      const failed = lines.has(`Errors parsing ${path}`);
      if (pass === failed) throw new Error(`PHP lint returned incomplete or ambiguous coverage for ${file}`);
      return {file, pass, ...(!pass ? {detail: diagnostics.filter(line => line.includes(path)).join('\n')} : {})};
    });
    if (!Number.isInteger(exitCode) || (exitCode === 0) !== result.checks.every(check => check.pass)) {
      throw new Error('PHP lint exit status disagrees with file results');
    }
  } finally {
    lint.exit();
  }
}
process.stdout.write(JSON.stringify(result));
