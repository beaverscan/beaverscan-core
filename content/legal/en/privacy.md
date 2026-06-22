# Privacy Policy

Last updated: 2026-06-03

[[TODO: Insert legal name or trading name of the data controller here before publishing.]]
[[TODO: Insert contact email address for GDPR requests here before publishing.]]
[[TODO: Insert registered address or country of establishment here before publishing.]]

This document describes how BeaverScan (operated by **[[TODO: name/entity]]**, hereinafter "we", "us") collects, uses, and protects data when you use beaverscan.app and its sub-pages.

---

## 1. The core principle: client-side parsing

When you drop a `.timber` save file onto BeaverScan, **that file is parsed entirely in your browser**. The raw save file is never transmitted to our servers. All analysis — production balance, drought predictions, power networks, postmortem — runs locally using JavaScript loaded into your browser.

Your save file leaves your device only if you explicitly choose to share your analysis (see Section 3).

---

## 2. What we collect when you visit

### 2.1 Analytics — Plausible (self-hosted, no cookies)

We use a self-hosted instance of [Plausible Analytics](https://plausible.io) running on our own server in Helsinki, Finland. Plausible is configured to collect only aggregated, cookieless pageview data. Specifically:

- Page URL visited
- Referring URL
- Country derived from IP address (country-level only, IP is never stored)
- Browser and operating system (coarse, from User-Agent)
- Screen width bucket

Plausible does **not** set any cookies. It does not track you across sessions or across sites. No personal data is stored on the Plausible server. No data is shared with Plausible's own cloud.

**Legal basis:** Legitimate interest (Art. 6(1)(f) GDPR). Cookieless, privacy-preserving analytics for product improvement.

### 2.2 Error tracking — Sentry

We use [Sentry](https://sentry.io) (hosted in Frankfurt, Germany) for error monitoring. When an unhandled error occurs in the browser or on the server, Sentry captures a stack trace and contextual metadata (browser version, error message, the page URL where it occurred).

Sentry is configured with a `beforeSend` hook that strips any save file content from error reports. Stack traces may contain function names and line numbers from our source code, but never the contents of your `.timber` file.

**Legal basis:** Legitimate interest (Art. 6(1)(f) GDPR). Error monitoring is necessary to maintain a functional service.

### 2.3 Infrastructure logs — Cloudflare

Our frontend is served via Cloudflare Pages (global edge). Cloudflare collects standard HTTP access logs (IP address, User-Agent, URL, HTTP status code, timestamp) as part of normal CDN operation. These logs are processed by Cloudflare under their own privacy policy and data processing agreement with us.

**Legal basis:** Legitimate interest (Art. 6(1)(f) GDPR).

### 2.4 Anti-bot verification — Cloudflare Turnstile

When you submit a share, the request passes through [Cloudflare Turnstile](https://www.cloudflare.com/products/turnstile/), Cloudflare's CAPTCHA-free bot detection service. Turnstile analyses browser signals (JavaScript environment characteristics, interaction patterns) server-side to distinguish humans from automated bots. It does not set persistent cookies and does not require you to solve a visual puzzle.

Turnstile does not receive, process, or store the contents of your Timberborn save file or the derived share payload. The signals processed by Turnstile are limited to browser telemetry used solely for bot detection purposes.

**Legal basis:** Legitimate interest (Art. 6(1)(f) GDPR). Bot detection is necessary to protect the sharing service from automated abuse.

---

## 3. What we collect when you share a colony

Sharing is entirely opt-in. Nothing is uploaded unless you explicitly click "Share" in the dashboard.

When you choose to share, the following process occurs:

### 3.1 Client-side derivation and stripping (runs in your browser)

Before any data leaves your browser, a derivation function produces a reduced payload from your in-memory analysis results. The **raw save file is never uploaded**. The derivation applies the following rules:

| Field | Default behaviour | Can be changed? |
|---|---|---|
| Settlement name | **Omitted** | Yes — opt-in checkbox in Share dialog |
| Timestamps (capturedAt) | **Omitted** | Yes — opt-in checkbox |
| Map name | **Always omitted** (custom map names can identify players) | No — planned for a later release |
| Building positions | Included as coarse grid coordinates + 5-bucket category only. No entity IDs, no template names. | No |
| Population counts | Included | No |
| Colony day | Included | No |
| Faction | Included | No |
| Production analysis results | Included | Partially — via "include postmortem" toggle |
| Drought analysis results | Included | No |
| Power network analysis | Included | No |
| Raw WorldFile data | **Never included** | No |

The 5 building buckets are: `house`, `production`, `water`, `power`, `other`. No building names or internal state are included.

This derivation code is open source (MIT) and publicly auditable at https://github.com/dinacode/beaverscan-core.

### 3.2 What is stored on our servers

When you submit a share, the backend stores:

**In Cloudflare R2 (blob storage):**
- The derived, PII-stripped payload (gzip-compressed JSON, typically 50–250 KB). This is the data described in 3.1. It is stored at a key derived from your share ID.

**In our PostgreSQL database:**
- `id` — an 8-character random alphanumeric identifier (your public share URL)
- `game_version` — the Timberborn engine version from the save
- `colony_day` — the colony day number (integer)
- `is_dead` — whether the colony is dead (0 or 1)
- `population_total` — total population (integer)
- `map_w`, `map_h` — map dimensions in tiles (integers)
- `client_country` — 2-letter ISO 3166 country code derived from the `CF-IPCountry` header provided by Cloudflare. This is not individually identifying and is used for aggregate analytics.
- `user_agent_hash` — the first 16 hex characters of a SHA-256 hash of your User-Agent string. Not salted. Used for duplicate/spam detection. Not reversible to the original User-Agent.
- `ip_hash` — a SHA-256 hash of your IP address plus a secret salt (never the raw IP). Used for per-IP rate limiting and abuse detection. Not reversible to your original IP address.
- `created_at` — creation timestamp
- `expires_at` — expiration timestamp (30 days from creation for the free tier)
- `delete_token_hash` — an Argon2/bcrypt hash of the one-time deletion token shown to you at share time (see Section 4.2). The raw token is shown once and never stored.
- `view_count` — number of times the share has been accessed

**What is NOT stored:** settlement name (unless you opted in), raw IP address, raw User-Agent string, your email, or any other account information. There are no user accounts in the current version.

**Legal basis:** Necessary for the performance of the service you requested (Art. 6(1)(b) GDPR) for core storage, and legitimate interest (Art. 6(1)(f) GDPR) for abuse prevention fields (ip_hash, user_agent_hash).

### 3.3 Retention

Free tier shares expire **30 days** after creation. On expiration, both the database row and the R2 blob are deleted. There is no current paid tier; when a Supporter tier is introduced it will offer longer or indefinite retention, and this policy will be updated accordingly.

---

## 4. Your rights (GDPR)

If you are located in the European Economic Area, United Kingdom, or Switzerland, you have the following rights regarding your personal data:

- **Right of access** — you may request a copy of personal data we hold about you.
- **Right to rectification** — you may request correction of inaccurate data.
- **Right to erasure** — you may request deletion of your data (see 4.2 for the share deletion mechanism).
- **Right to restriction** — you may request that we restrict processing.
- **Right to portability** — you may request a machine-readable copy of data you provided.
- **Right to object** — you may object to processing based on legitimate interest.

To exercise these rights, contact us at: **[[TODO: contact email]]**

### 4.1 No account to delete (MVP)

There are no user accounts in the current version. No email address or account data is stored. The only personal data associated with a share are the pseudonymous fields described in Section 3.2.

### 4.2 Deleting a share

When you create a share, the system generates a **one-time deletion token** (a 32-character random string). This token is displayed once in the Share dialog immediately after your share is created and is not stored in plain text anywhere. Save it if you want to be able to delete your share later.

To delete a share, send a `DELETE` request to:

```
DELETE https://beaverscan.app/api/share/<share_id>
```

with the deletion token in the request body, or contact us at **[[TODO: contact email]]** with your share URL and deletion token.

On deletion, the database row is soft-deleted (excluded from all public queries) and the R2 blob is removed. The row is fully purged at the next retention cleanup cycle.

If you have lost your deletion token and want your share removed, contact us at the email above. We will verify the request and delete the share manually.

---

## 5. Third-party processors

| Processor | Purpose | Data transferred | Location |
|---|---|---|---|
| Cloudflare Pages | Frontend hosting | HTTP access logs (IP, User-Agent, URL) | Global edge |
| Cloudflare R2 | Storage of derived share blobs | Gzip-compressed JSON payload (no PII by default) | EU + US |
| Cloudflare Turnstile | Anti-bot verification on share submissions | Browser environment signals (no save content, no persistent cookies) | Global (Cloudflare network) |
| Sentry | Error tracking | Stack traces, no save payload content | Frankfurt, Germany (EU) |
| Plausible Analytics (self-hosted) | Cookieless pageview analytics | Aggregated pageviews, no cookies, no cross-site tracking | Helsinki, Finland (EU) |
| Stripe | Billing (when Supporter tier is activated — not yet active) | Email, country, payment method, invoice data | Ireland + US |
| Resend | Transactional emails (not yet active) | Recipient email address | EU |
| Google AdSense | Display advertising (when activated — not yet active) | Personalisation cookies — requires cookie consent. See Section 6 and ADR-002. | Global |
| Ko-fi | One-off tips (when activated) | Donor email (optional) | UK |

"Not yet active" means the integration exists in our plans but is not currently running. This policy will be updated before each integration is activated.

---

## 6. Cookies and tracking

**Current status (as of 2026-06-03): BeaverScan does not use any cookies.**

Plausible Analytics (our analytics provider) is specifically chosen because it operates without cookies and does not fingerprint browsers.

No advertising network is currently active. If and when Google AdSense is activated, it will set advertising cookies that require consent under EU/UK/Swiss law. Before activating AdSense, we will implement a cookie consent mechanism that:

- Is presented only to visitors in EU/EEA, UK, and Switzerland (detected server-side via Cloudflare's `CF-IPCountry` header).
- Blocks AdSense scripts until consent is granted.
- Allows withdrawal of consent at any time.

This policy will be updated when this change is made.

---

## 7. Data transfers outside the EEA

Some processors listed in Section 5 are located outside the European Economic Area (primarily the United States). Where this is the case, transfers are carried out under standard contractual clauses (SCCs) as approved by the European Commission, or under an equivalent adequacy mechanism. Cloudflare, Sentry, and Stripe maintain Data Processing Agreements that include SCCs.

---

## 8. Security

- Save file content is parsed client-side and never transmitted to our servers.
- Derived share payloads are stored in Cloudflare R2 with access controls.
- IP addresses are never stored raw; only a salted SHA-256 hash is retained.
- Delete tokens are stored as Argon2/bcrypt hashes; the plain token is shown once and discarded.
- R2 download URLs are time-limited signed URLs (15-minute expiry).
- All connections use HTTPS with HSTS enabled.

---

## 9. Contact and supervisory authority

For questions about this privacy policy or to exercise your GDPR rights, contact:

**[[TODO: name/entity]]**
**[[TODO: contact email]]**
**[[TODO: address]]**

If you are not satisfied with our response, you have the right to lodge a complaint with your local supervisory authority. In Spain, the relevant authority is the **Agencia Espanola de Proteccion de Datos (AEPD)** at [aepd.es](https://www.aepd.es).

---

## 10. Changes to this policy

If material changes are made to this policy, we will update the "Last updated" date at the top and, where appropriate, provide a more prominent notice. Continued use of BeaverScan after changes constitutes acceptance of the updated policy.
