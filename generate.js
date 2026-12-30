#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);
const NETWORKS = new Map([
  ['airtel', 'Airtel'],
  ['mtn', 'MTN'],
  ['zamtel', 'Zamtel'],
]);

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireString(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`config.${field} is required and must be a non-empty string`);
  }
  return value.trim();
}

function optionalString(value, field) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new Error(`config.${field} must be a string`);
  }
  return value.trim();
}

function validateUrl(value, field) {
  const url = requireString(value, field);
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`config.${field} must be a valid URL: ${url}`);
  }
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new Error(
      `config.${field} uses a disallowed URL protocol "${parsed.protocol}" (allowed: http, https, mailto, tel)`
    );
  }
  return url;
}

function validateLink(link, field) {
  if (!isPlainObject(link)) {
    throw new Error(`config.${field} must be an object with label and url`);
  }
  return {
    label: requireString(link.label, `${field}.label`),
    url: validateUrl(link.url, `${field}.url`),
    description: optionalString(link.description, `${field}.description`),
  };
}

function normalizeSocials(socials) {
  if (socials === undefined || socials === null) return [];
  // Accept either [{label, url}] or { "YouTube": "https://...", ... }.
  if (Array.isArray(socials)) {
    return socials.map((social, i) => validateLink(social, `socials[${i}]`));
  }
  if (isPlainObject(socials)) {
    return Object.entries(socials).map(([label, url]) =>
      validateLink({ label, url }, `socials.${label}`)
    );
  }
  throw new Error('config.socials must be an array of {label, url} or an object mapping label to url');
}

function normalizeMobileMoney(entries) {
  if (entries === undefined || entries === null) return [];
  if (!Array.isArray(entries)) {
    throw new Error('config.mobileMoney must be an array of {network, number}');
  }
  return entries.map((entry, i) => {
    const field = `mobileMoney[${i}]`;
    if (!isPlainObject(entry)) {
      throw new Error(`config.${field} must be an object with network and number`);
    }
    const networkRaw = requireString(entry.network, `${field}.network`);
    const network = NETWORKS.get(networkRaw.toLowerCase());
    if (!network) {
      throw new Error(
        `config.${field}.network must be one of Airtel, MTN, Zamtel (got "${networkRaw}")`
      );
    }
    const number = requireString(entry.number, `${field}.number`);
    const digits = number.replace(/[\s()-]/g, '').replace(/^\+/, '');
    if (!/^\d{9,13}$/.test(digits)) {
      throw new Error(
        `config.${field}.number must be 9-13 digits (spaces, dashes and a leading + are allowed)`
      );
    }
    return {
      network,
      number,
      digits,
      label: optionalString(entry.label, `${field}.label`),
    };
  });
}

function deriveInitials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');
}

/**
 * Validate a raw config object and return a normalized copy.
 * Throws an Error with a field-specific message on the first problem.
 */
function validateConfig(config) {
  if (!isPlainObject(config)) {
    throw new Error('config must be a JSON object');
  }
  const name = requireString(config.name, 'name');
  if (!Array.isArray(config.links) || config.links.length === 0) {
    throw new Error('config.links is required and must be a non-empty array of {label, url}');
  }
  const avatarInitials =
    optionalString(config.avatarInitials, 'avatarInitials') || deriveInitials(name);
  if (avatarInitials.length > 4) {
    throw new Error('config.avatarInitials must be at most 4 characters');
  }
  return {
    name,
    bio: optionalString(config.bio, 'bio'),
    location: optionalString(config.location, 'location'),
    avatarInitials,
    links: config.links.map((link, i) => validateLink(link, `links[${i}]`)),
    socials: normalizeSocials(config.socials),
    mobileMoney: normalizeMobileMoney(config.mobileMoney),
  };
}

function renderLink(link) {
  const description = link.description
    ? `\n          <span class="link-desc">${escapeHtml(link.description)}</span>`
    : '';
  return `        <a class="link" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">
          <span class="link-label">${escapeHtml(link.label)}</span>${description}
          <svg class="arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </a>`;
}

function renderSocial(social) {
  return `        <a class="social" href="${escapeHtml(social.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(social.label)}</a>`;
}

function renderMobileMoney(entry) {
  const title = entry.label || `Pay / tip via ${entry.network} Money`;
  return `        <div class="pay-card">
          <div class="pay-head">
            <span class="pay-network">${escapeHtml(entry.network)} Money</span>
            <span class="pay-title">${escapeHtml(title)}</span>
          </div>
          <p class="pay-number">${escapeHtml(entry.number)}</p>
          <p class="pay-steps">Dial your ${escapeHtml(entry.network)} mobile money USSD menu, choose Send Money, enter the number above, then confirm with your PIN. Or copy the number and paste it into your mobile money app.</p>
          <div class="pay-actions">
            <button type="button" class="copy-btn" data-copy="${escapeHtml(entry.digits)}">Copy number</button>
            <a class="call-btn" href="tel:+${escapeHtml(entry.digits)}">Call</a>
          </div>
          <p class="copy-status" role="status" aria-live="polite"></p>
        </div>`;
}

/** Render a validated config to a single standalone HTML document. */
function renderHtml(rawConfig) {
  const config = validateConfig(rawConfig);
  const name = escapeHtml(config.name);
  const bio = config.bio ? `\n      <p class="bio">${escapeHtml(config.bio)}</p>` : '';
  const location = config.location
    ? `\n      <p class="location">${escapeHtml(config.location)}</p>`
    : '';
  const socials = config.socials.length
    ? `\n      <nav class="socials" aria-label="Social links">\n${config.socials.map(renderSocial).join('\n')}\n      </nav>`
    : '';
  const paySection = config.mobileMoney.length
    ? `
      <section class="pay" aria-label="Mobile money">
        <h2>Mobile money</h2>
${config.mobileMoney.map(renderMobileMoney).join('\n')}
        <p class="disclaimer">Payments go directly from your phone to the number above. This page only shows the number and instructions — it does not process, hold, or confirm any funds.</p>
      </section>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name} — Links</title>
<meta name="description" content="${escapeHtml(config.bio || `${config.name} — links`)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Orbitron:wght@600;800&amp;family=Rajdhani:wght@500;600;700&amp;display=swap" rel="stylesheet">
<style>
  :root {
    --navy: #0B1C2D;
    --cyan: #00BFFF;
    --gold: #C6A85C;
    --text: #EAF6FF;
    --muted: #9DB8CC;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: "Rajdhani", "Segoe UI", system-ui, sans-serif;
    background:
      radial-gradient(60rem 30rem at 50% -10%, rgba(0, 191, 255, 0.22), transparent 60%),
      radial-gradient(40rem 24rem at 90% 110%, rgba(198, 168, 92, 0.16), transparent 60%),
      var(--navy);
    color: var(--text);
    min-height: 100vh;
    padding: 2.5rem 1rem 3rem;
  }
  main { max-width: 30rem; margin: 0 auto; text-align: center; }
  .avatar {
    width: 5.5rem; height: 5.5rem; margin: 0 auto 1rem;
    display: grid; place-items: center;
    font-family: "Orbitron", sans-serif; font-size: 1.8rem; font-weight: 800;
    color: var(--navy);
    background: linear-gradient(135deg, var(--cyan), var(--gold));
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.35);
    box-shadow: 0 0.75rem 2rem rgba(0, 191, 255, 0.35);
  }
  h1 { font-family: "Orbitron", sans-serif; font-size: 1.6rem; letter-spacing: 0.04em; }
  .bio { color: var(--muted); font-size: 1.1rem; font-weight: 600; margin-top: 0.4rem; }
  .location { color: var(--gold); font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; font-size: 0.85rem; margin-top: 0.5rem; }
  .socials { display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: center; margin-top: 1.1rem; }
  .social {
    color: var(--cyan); text-decoration: none; font-weight: 700;
    padding: 0.3rem 0.85rem; border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(0, 191, 255, 0.4);
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  }
  .links { display: grid; gap: 0.8rem; margin-top: 1.6rem; text-align: left; }
  .link {
    position: relative; display: block; text-decoration: none; color: var(--text);
    padding: 1rem 3rem 1rem 1.2rem; border-radius: 1rem;
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid rgba(255, 255, 255, 0.16);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    transition: border-color 0.15s ease, transform 0.15s ease;
  }
  .link:hover, .link:focus-visible { border-color: var(--cyan); transform: translateY(-2px); }
  .link-label { display: block; font-size: 1.2rem; font-weight: 700; }
  .link-desc { display: block; color: var(--muted); font-weight: 600; }
  .arrow { position: absolute; right: 1.1rem; top: 50%; transform: translateY(-50%); width: 1.3rem; height: 1.3rem; color: var(--gold); }
  .pay { margin-top: 2.2rem; text-align: left; }
  .pay h2 {
    font-family: "Orbitron", sans-serif; font-size: 1rem; letter-spacing: 0.14em;
    text-transform: uppercase; color: var(--gold); text-align: center; margin-bottom: 1rem;
  }
  .pay-card {
    padding: 1.2rem; border-radius: 1rem; margin-bottom: 0.9rem;
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid rgba(198, 168, 92, 0.45);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  }
  .pay-head { display: flex; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; }
  .pay-network { font-weight: 700; color: var(--cyan); text-transform: uppercase; letter-spacing: 0.08em; }
  .pay-title { color: var(--muted); font-weight: 600; }
  .pay-number { font-family: "Orbitron", sans-serif; font-size: 1.35rem; margin: 0.55rem 0; letter-spacing: 0.05em; }
  .pay-steps { color: var(--muted); font-weight: 600; line-height: 1.45; }
  .pay-actions { display: flex; gap: 0.6rem; margin-top: 0.9rem; }
  .copy-btn, .call-btn {
    font: inherit; font-weight: 700; font-size: 1.05rem; cursor: pointer;
    padding: 0.55rem 1.2rem; border-radius: 999px; text-decoration: none;
  }
  .copy-btn { background: var(--cyan); color: var(--navy); border: 1px solid var(--cyan); }
  .call-btn { background: transparent; color: var(--gold); border: 1px solid var(--gold); }
  .copy-status { color: var(--cyan); font-weight: 700; min-height: 1.4em; margin-top: 0.45rem; }
  .disclaimer { color: var(--muted); font-weight: 600; line-height: 1.45; text-align: center; margin-top: 0.4rem; }
  footer { margin-top: 2.4rem; color: var(--muted); font-weight: 600; font-size: 0.95rem; }
  footer a { color: var(--cyan); text-decoration: none; font-weight: 700; }
</style>
</head>
<body>
  <main>
    <div class="avatar" aria-hidden="true">${escapeHtml(config.avatarInitials)}</div>
    <h1>${name}</h1>${bio}${location}${socials}
    <section class="links" aria-label="Links">
${config.links.map(renderLink).join('\n')}
    </section>${paySection}
    <footer>Powered by <a href="https://anicadetech.xyz" target="_blank" rel="noopener noreferrer">ANICADE TECH</a> · Zambia</footer>
  </main>
<script>
  document.querySelectorAll('[data-copy]').forEach(function (button) {
    button.addEventListener('click', function () {
      var number = button.getAttribute('data-copy');
      var status = button.closest('.pay-card').querySelector('.copy-status');
      function done() { status.textContent = 'Number copied: ' + number; }
      function fallback() {
        var input = document.createElement('textarea');
        input.value = number;
        document.body.appendChild(input);
        input.select();
        try { document.execCommand('copy'); done(); }
        catch (e) { status.textContent = 'Copy failed — long-press the number to copy it.'; }
        input.remove();
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(number).then(done, fallback);
      } else {
        fallback();
      }
    });
  });
</script>
</body>
</html>
`;
}

function main(argv) {
  const configPath = argv[2] || 'config.json';
  const outPath = argv[3] || path.join('dist', 'index.html');
  let raw;
  try {
    raw = fs.readFileSync(configPath, 'utf8');
  } catch (err) {
    console.error(`Error: cannot read config file "${configPath}": ${err.message}`);
    process.exitCode = 1;
    return;
  }
  let config;
  try {
    config = JSON.parse(raw);
  } catch (err) {
    console.error(`Error: "${configPath}" is not valid JSON: ${err.message}`);
    process.exitCode = 1;
    return;
  }
  let html;
  try {
    html = renderHtml(config);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
    return;
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  console.log(`Wrote ${outPath} (${Buffer.byteLength(html)} bytes) for ${config.name}`);
}

if (require.main === module) {
  main(process.argv);
}

module.exports = { escapeHtml, validateConfig, renderHtml };
