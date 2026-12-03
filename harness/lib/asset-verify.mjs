/** Same-origin rendered resources: an HTTP 200 HTML fallback is not a readable asset. */
export async function verifyRenderedAssets(base, html, {fetchImpl = fetch, cache = new Map(), timeoutMs = 15000, transportRetries = 2} = {}) {
  const origin = new URL(base).origin;
  const resources = new Map();
  for (const match of html.matchAll(/<(link|script|img)\b[^>]*>/gi)) {
    const tag = match[0];
    const type = match[1].toLowerCase();
    if (type === 'link' && !/\brel\s*=\s*["'][^"']*\bstylesheet\b/i.test(tag)) continue;
    const urlMatch = tag.match(type === 'link' ? /\bhref\s*=\s*["']([^"']+)["']/i : /\bsrc\s*=\s*["']([^"']+)["']/i);
    if (!urlMatch) continue;
    const url = new URL(urlMatch[1].replaceAll('&amp;', '&'), base);
    if (!['http:', 'https:'].includes(url.protocol)) continue;
    resources.set(url.href, type);
  }
  const results = [];
  for (const [url, type] of resources) {
    if (new URL(url).origin !== origin) {results.push({url, type, status: 'not-tested', reason: 'external-origin'}); continue;}
    const key = `${type}:${url}`;
    if (!cache.has(key)) {
      let result;
      for (let attempt = 0; attempt <= transportRetries; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(url, {signal: controller.signal, redirect: 'follow'});
        const mime = response.headers?.get('content-type') ?? '';
        const bytes = response.arrayBuffer ? (await response.arrayBuffer()).byteLength : (await response.text()).length;
        const expected = type === 'link' ? /^text\/css\b/i : type === 'script' ? /^(?:text|application)\/(?:javascript|x-javascript|ecmascript)\b/i : /^image\//i;
        result = {url, type, status: response.status, bytes, mime,
          pass: response.status === 200 && bytes > 0 && expected.test(mime)
            && (!response.url || new URL(response.url).origin === origin)};
      } catch (error) {result = {url, type, status: 0, pass: false, detail: error.message};}
      finally {clearTimeout(timer);}
      if (result.status !== 0) break;
      }
      cache.set(key, result);
    }
    results.push(cache.get(key));
  }
  return {pass: results.every(result => result.pass !== false), results};
}
