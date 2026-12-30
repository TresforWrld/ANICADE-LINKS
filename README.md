# ANICADE-LINKS

A zero-dependency link-in-bio page generator for Zambian creators and
businesses, by [ANICADE TECH](https://anicadetech.xyz) (Zambia).

Write one `config.json`, run one command, get a single standalone HTML page
(navy `#0B1C2D` / cyan `#00BFFF` / gold `#C6A85C`, Orbitron + Rajdhani,
glass cards, mobile-first) that you can host on any static host.

## Quick start

Requires Node.js 18 or newer. There is nothing to install.

```bash
# 1. Copy the example and make it yours
cp config.example.json config.json

# 2. Edit config.json (name, links, socials, mobile money numbers)

# 3. Generate the page
node generate.js config.json
# -> writes dist/index.html

# Or try the fictional example as-is:
node generate.js config.example.json
```

You can also choose the output path: `node generate.js config.json public/index.html`

## Config format

```json
{
  "name": "Chanda Mwila",
  "bio": "Zambian content creator — comedy skits and live sessions.",
  "location": "Zambia",
  "avatarInitials": "CM",
  "links": [
    { "label": "Watch my latest video", "url": "https://example.com/video", "description": "New every Friday" },
    { "label": "Book me", "url": "https://wa.me/260977000000?text=Hello" }
  ],
  "socials": [
    { "label": "YouTube", "url": "https://example.com/youtube" }
  ],
  "mobileMoney": [
    { "network": "Airtel", "number": "+260 977 000 000", "label": "Support / tips" },
    { "network": "MTN", "number": "+260 966 000 000", "label": "Event bookings" }
  ]
}
```

| Field | Required | Notes |
| --- | --- | --- |
| `name` | Yes | Shown as the heading and page title. |
| `links` | Yes | Non-empty array of `{label, url, description?}`. URLs must be `http:`, `https:`, `mailto:` or `tel:` — anything else (e.g. `javascript:`) is rejected. |
| `bio` | No | One-line description under the name. |
| `location` | No | Short line under the bio, e.g. `Zambia`. |
| `avatarInitials` | No | Up to 4 characters in the avatar circle. Defaults to the first letters of the first two words of `name`. No emoji needed. |
| `socials` | No | Array of `{label, url}`, or an object like `{ "YouTube": "https://..." }`. |
| `mobileMoney` | No | Array of `{network, number, label?}`. Network must be `Airtel`, `MTN` or `Zamtel`. |

All config values are HTML-escaped before they reach the page, so a name or
label containing `<`, `>`, `&` or quotes renders as text, never as markup.

> The example config is a **fictional** creator with placeholder numbers
> (`...000 000`). Replace every link and number with your own before publishing.

## Mobile money: how it works (and what it does not do)

Each mobile money entry renders a card with:

- the network and number, shown plainly;
- USSD-style instructions ("Dial your Airtel mobile money USSD menu, choose
  Send Money, enter the number above, then confirm with your PIN");
- a **Copy number** button (clipboard, with a fallback for older browsers);
- a **Call** button (`tel:` link).

That is all. This is a static page with links and a copy button — **it does
not process, hold, route, or confirm any funds**, and it has no backend, no
payment API, and no way to know whether a payment happened. Money moves
directly from the sender's phone to the number on the card through their own
mobile money provider. Always confirm receipt in your own mobile money
account before delivering goods or services.

## Deploy anywhere static

`dist/index.html` is one self-contained file (inline CSS and JS). The only
external request is the Orbitron/Rajdhani fonts from Google Fonts; without
internet it falls back to system fonts and still works.

- **Netlify / Vercel / Cloudflare Pages / GitHub Pages:** upload or point the
  host at the `dist/` folder.
- **Any web host / cPanel:** upload `dist/index.html` to your public folder.
- **Firebase Hosting:** put `dist/index.html` in your `public/` folder and deploy.

## What works in v1

- Config validation with clear, field-specific error messages.
- Standalone glass page generation (no build step, no dependencies).
- Link cards with optional descriptions, social pills, initials avatar.
- Mobile money cards with copy-number and call buttons.
- HTML escaping of every config value; dangerous URL protocols rejected.
- Tests: `node --test` (or `npm test`).

## Roadmap (not built yet)

- Photo avatars (image URL or embedded file) instead of initials only.
- Multiple themes / custom colours from config.
- Click analytics.
- QR code for the page and for each pay number.
- A hosted editor so creators can build a page without editing JSON.

None of the roadmap items exist in v1 — if it is not listed under
"What works", it is not in the code.

## Development

```bash
node --check generate.js   # syntax check
node --test                # run the test suite
```

## License

MIT — Copyright (c) 2026 Tresfor / ANICADE TECH. See [LICENSE](LICENSE).
