'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { escapeHtml, validateConfig, renderHtml } = require('../generate.js');

const baseConfig = () => ({
  name: 'Chanda Mwila',
  bio: 'Zambian creator',
  location: 'Zambia',
  avatarInitials: 'CM',
  links: [
    { label: 'Latest video', url: 'https://example.com/video', description: 'New every Friday' },
    { label: 'Email me', url: 'mailto:hello@example.com' },
  ],
  socials: [{ label: 'YouTube', url: 'https://example.com/yt' }],
  mobileMoney: [{ network: 'Airtel', number: '+260 977 000 000', label: 'Tips' }],
});

test('output contains name, bio, links, socials and pay details', () => {
  const html = renderHtml(baseConfig());
  assert.match(html, /<title>Chanda Mwila — Links<\/title>/);
  assert.match(html, /Zambian creator/);
  assert.match(html, /href="https:\/\/example\.com\/video"/);
  assert.match(html, /Latest video/);
  assert.match(html, /New every Friday/);
  assert.match(html, /href="https:\/\/example\.com\/yt"/);
  assert.match(html, /Airtel Money/);
  assert.match(html, /\+260 977 000 000/);
  assert.match(html, /data-copy="260977000000"/);
  assert.match(html, /href="tel:\+260977000000"/);
  assert.match(html, /does not process, hold, or confirm any funds/);
  // Brand theme tokens
  assert.match(html, /#0B1C2D/);
  assert.match(html, /#00BFFF/);
  assert.match(html, /#C6A85C/);
  assert.match(html, /Orbitron/);
  assert.match(html, /Rajdhani/);
});

test('escapes HTML in config values (XSS safety)', () => {
  const config = baseConfig();
  config.name = '<script>alert(1)</script>';
  config.bio = '"><img src=x onerror=alert(2)>';
  config.links[0].label = '<b>Click</b> & "win"';
  config.links[0].description = "it's <here>";
  config.mobileMoney[0].label = '<script>alert(3)</script>';
  const html = renderHtml(config);
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<b>Click</b>'));
  assert.ok(!html.includes('<script>alert(3)</script>'));
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&lt;b&gt;Click&lt;\/b&gt; &amp; &quot;win&quot;/);
  assert.match(html, /it&#39;s &lt;here&gt;/);
});

test('escapeHtml escapes all five characters', () => {
  assert.equal(escapeHtml(`&<>"'`), '&amp;&lt;&gt;&quot;&#39;');
  assert.equal(escapeHtml('plain text'), 'plain text');
});

test('rejects javascript: and data: URLs', () => {
  const a = baseConfig();
  a.links[0].url = 'javascript:alert(1)';
  assert.throws(() => renderHtml(a), /disallowed URL protocol/);
  const b = baseConfig();
  b.socials[0].url = 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==';
  assert.throws(() => renderHtml(b), /disallowed URL protocol/);
});

test('validates config: missing name errors', () => {
  const config = baseConfig();
  delete config.name;
  assert.throws(() => validateConfig(config), /config\.name is required/);
  assert.throws(() => validateConfig({ ...baseConfig(), name: '   ' }), /config\.name/);
  assert.throws(() => validateConfig(null), /config must be a JSON object/);
  assert.throws(() => validateConfig([]), /config must be a JSON object/);
});

test('validates config: missing or empty links errors', () => {
  const a = baseConfig();
  delete a.links;
  assert.throws(() => validateConfig(a), /config\.links is required/);
  assert.throws(() => validateConfig({ ...baseConfig(), links: [] }), /config\.links/);
  assert.throws(
    () => validateConfig({ ...baseConfig(), links: [{ label: 'No URL' }] }),
    /links\[0\]\.url/
  );
  assert.throws(
    () => validateConfig({ ...baseConfig(), links: [{ url: 'https://example.com' }] }),
    /links\[0\]\.label/
  );
  assert.throws(
    () => validateConfig({ ...baseConfig(), links: [{ label: 'X', url: 'not a url' }] }),
    /must be a valid URL/
  );
});

test('validates mobile money entries', () => {
  assert.throws(
    () => validateConfig({ ...baseConfig(), mobileMoney: [{ network: 'Vodacom', number: '0977000000' }] }),
    /must be one of Airtel, MTN, Zamtel/
  );
  assert.throws(
    () => validateConfig({ ...baseConfig(), mobileMoney: [{ network: 'MTN', number: 'abc' }] }),
    /9-13 digits/
  );
  // Network names are case-insensitive and normalized.
  const ok = validateConfig({
    ...baseConfig(),
    mobileMoney: [{ network: 'zamtel', number: '095 000 0000' }],
  });
  assert.equal(ok.mobileMoney[0].network, 'Zamtel');
  assert.equal(ok.mobileMoney[0].digits, '0950000000');
});

test('socials accept object form; initials derive from name', () => {
  const config = baseConfig();
  delete config.avatarInitials;
  config.socials = { Facebook: 'https://example.com/fb' };
  const normalized = validateConfig(config);
  assert.equal(normalized.avatarInitials, 'CM');
  assert.deepEqual(normalized.socials, [
    { label: 'Facebook', url: 'https://example.com/fb', description: '' },
  ]);
  const html = renderHtml(config);
  assert.match(html, />CM<\/div>/);
});

test('optional sections are omitted when not configured', () => {
  const html = renderHtml({ name: 'Solo', links: [{ label: 'Site', url: 'https://example.com' }] });
  assert.ok(!html.includes('class="pay"'));
  assert.ok(!html.includes('class="socials"'));
  assert.match(html, /Solo/);
});

test('example config renders', () => {
  const example = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'config.example.json'), 'utf8')
  );
  const html = renderHtml(example);
  assert.match(html, /Chanda Mwila/);
  assert.match(html, /Airtel Money/);
  assert.match(html, /MTN Money/);
});

test('CLI: node generate.js config.json writes dist/index.html', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anicade-links-'));
  try {
    const configPath = path.join(tmp, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify(baseConfig()));
    const out = execFileSync(
      process.execPath,
      [path.join(__dirname, '..', 'generate.js'), configPath],
      { cwd: tmp, encoding: 'utf8' }
    );
    assert.match(out, /Wrote dist[/\\]index\.html/);
    const html = fs.readFileSync(path.join(tmp, 'dist', 'index.html'), 'utf8');
    assert.match(html, /Chanda Mwila/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('CLI: invalid config exits non-zero with a clear error', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anicade-links-'));
  try {
    const configPath = path.join(tmp, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({ links: [] }));
    assert.throws(
      () =>
        execFileSync(process.execPath, [path.join(__dirname, '..', 'generate.js'), configPath], {
          cwd: tmp,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        }),
      (err) => {
        assert.equal(err.status, 1);
        assert.match(String(err.stderr), /config\.name is required/);
        return true;
      }
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
