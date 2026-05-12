# Security Policy

## Reporting a vulnerability

If you discover a security issue in BeaverScan, please **do not open a public GitHub issue**. Instead, report it privately by emailing:

`security@beaverscan.app`

You can expect:

- An acknowledgment within 72 hours.
- A first assessment of severity and a planned timeline within 7 days.
- A fix or mitigation deployed within a window proportional to severity (critical issues within days, lower-severity issues within weeks).

Once the fix is deployed, the issue will be disclosed publicly with credit to the reporter (unless they prefer anonymity).

## Scope

The following are in scope:

- **Parser vulnerabilities**: crafted `.timber` files that can cause memory exhaustion, infinite loops, or escape the parser sandbox.
- **XSS via save metadata**: settlement names or other user-controlled strings reaching the DOM without sanitization.
- **Privacy leaks**: any code path where save data is sent to a server without explicit user consent.
- **Supply chain**: vulnerable dependencies with known active exploits.

Out of scope (but still appreciated as reports):

- Vulnerabilities in third-party services (Cloudflare, Plausible, Stripe).
- Issues that require physical access to the user's machine.
- Social engineering.

## Bug bounty

There is no monetary bug bounty program. Significant contributions are credited in the release notes and on the website.
