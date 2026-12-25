'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

test('页面不加载外部资源，也不允许向外发请求', () => {
  for (const name of ['template.html', 'local-template.html']) {
    const html = fs.readFileSync(path.join(ROOT, name), 'utf8');
    const resources = [...html.matchAll(/<(?:script|link|img|iframe)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
    assert.ok(resources.some((resource) => resource.startsWith('assets/')), name);
    for (const resource of resources) {
      assert.doesNotMatch(resource, /^(?:[a-z]+:)?\/\//i, name);
      assert.ok(fs.existsSync(path.join(ROOT, resource)), `${name}: ${resource}`);
    }
    const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? '';
    assert.match(policy, /default-src 'none'/, name);
    assert.doesNotMatch(policy, /connect-src|https?:|\*/, name);
    assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), name);
  }
});
