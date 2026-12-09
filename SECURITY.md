# Security Policy

## Architecture & Privacy Posture

**HushWord** is a 100% client-side static web application built with Vanilla HTML5, CSS3, and ES6 JavaScript:

- **No Backend or Database:** There are no API servers, cloud databases, or server-side processing.
- **No User Accounts or Authentication:** No personal data, emails, passwords, or tokens are collected or transmitted.
- **No Telemetry or Third-Party Trackers:** Zero analytics scripts, ad networks, external font requests, or runtime npm dependencies.
- **Local-Only Persistence:** Game settings (team names, timer rules, audio/haptics preferences) and played-card IDs are stored exclusively on the user's device in browser `localStorage`.
- **Browser Hardening:** Hosted deployments enforce strict HTTP security headers via `vercel.json` (including `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`), safe DOM rendering (`textContent` over `innerHTML`), bounded `localStorage` input validation, and strict same-origin caching in the Service Worker (`sw.js`).

---

## Supported Versions

Security fixes are applied to the latest commit on the `main` branch and deployed to [https://hushhword.vercel.app](https://hushhword.vercel.app).

| Version / Branch | Supported |
| ---------------- | --------- |
| `main` (latest)  | ✅ Yes     |
| Older snapshots  | ❌ No      |

---

## Reporting a Vulnerability

If you discover a security issue (such as a DOM XSS vector, Content-Security-Policy bypass, Service Worker cache issue, or unsafe dependency in mobile packaging), **please do not open a public GitHub issue**.

Instead, report it privately via **GitHub Security Advisories**:

👉 **[Report a Vulnerability Privately](https://github.com/mkagankocaman/hushword/security/advisories/new)**

### What to Include
- A clear description of the vulnerability and potential impact.
- Step-by-step reproduction instructions or a minimal proof of concept.
- Affected files, browser/OS environment, or Capacitor platform details (if applicable).

### Response Expectations
- We aim to acknowledge private reports within **72 hours**.
- Once confirmed, we will work on a fix, coordinate disclosure with you, and credit you in the release notes if you wish.
