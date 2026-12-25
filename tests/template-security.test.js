'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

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

test('数据进入页面前，文字和键名都已转义，数字原样保留', () => {
  for (const [name, entry] of [
    ['template.html', 'const data = escapeStrings(JSON.parse('],
    ['local-template.html', 'const DATA = escapeStrings(__LOCAL_DATA__);'],
  ]) {
    const html = fs.readFileSync(path.join(ROOT, name), 'utf8');
    assert.ok(html.includes(entry), name);
    const source = ['escapeHtml', 'escapeStrings']
      .map((fn) => html.match(new RegExp(`^        function ${fn}\\(value\\) \\{[\\s\\S]*?^        \\}`, 'm'))[0]).join('\n');
    const input = { '<b>': [{ result: '<img src=x onerror="a()">', premium: -1.5, note: "S&P's", closed: false, empty: null }] };
    const output = vm.runInNewContext(`${source}; JSON.stringify(escapeStrings(${JSON.stringify(input)}))`);
    assert.deepEqual(JSON.parse(output), {
      '&lt;b&gt;': [{ result: '&lt;img src=x onerror=&quot;a()&quot;&gt;', premium: -1.5, note: 'S&amp;P&#39;s', closed: false, empty: null }],
    }, name);
  }
});

test('解锁后清空密码框；图表只经 drawChart 创建，出错不影响其余内容', () => {
  const online = fs.readFileSync(path.join(ROOT, 'template.html'), 'utf8');
  assert.ok(online.includes("document.getElementById('pwd').value = '';"));
  assert.ok(online.includes('renderDashboard(data);'));
  for (const [name, charts] of [['template.html', 1], ['local-template.html', 3]]) {
    const html = fs.readFileSync(path.join(ROOT, name), 'utf8');
    assert.equal(html.match(/new Chart\(/g).length, 1, name);
    assert.equal(html.match(/^\s+drawChart\('/gm).length, charts, name);
    const source = html.match(/^        function drawChart\(canvasId, config\) \{[\s\S]*?^        \}/m)[0];
    for (const Chart of [undefined, function () { throw new Error('boom'); }]) {
      let shown = 0;
      const canvas = { getContext: () => ({}), insertAdjacentHTML: () => { shown += 1; } };
      vm.runInNewContext(`${source}; drawChart('x', {})`, { Chart, console: { error() {} }, document: { getElementById: () => canvas } });
      assert.equal(shown, 1, name);
    }
  }
});
