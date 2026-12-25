'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const POLICY = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'";

test('页面只从本站加载脚本，内容安全策略没有被放宽', () => {
  for (const name of ['template.html', 'local-template.html']) {
    const html = fs.readFileSync(path.join(ROOT, name), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const policy = html.indexOf(`<meta http-equiv="Content-Security-Policy" content="${POLICY}">`);
    assert.ok(policy > 0 && policy < html.search(/<(?:script|link|style)\b/i), name);
    assert.match(html, /<meta name="referrer" content="no-referrer">/, name);
    const resources = [...html.matchAll(/<(?:script|link|img|iframe)\b[^>]*?\b(?:src|href)\s*=\s*["']?([^"'\s>]+)/gi)].map((match) => match[1]);
    assert.deepEqual(resources, ['icon.svg', 'assets/chart-4.4.0.umd.js'], name);
    for (const resource of resources) assert.ok(fs.statSync(path.join(ROOT, resource)).isFile(), `${name}: ${resource}`);
  }
});
