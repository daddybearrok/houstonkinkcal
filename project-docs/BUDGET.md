# Budget and service validation — checked December 26, 2026

Approved target: under $10/month, excluding existing Mac Mini and internet. No service creation, purchase, trial activation or account modification performed. Estimates conditional on actual eligible plans and measured usage.

| Service | Publicly documented allowance/cost | Outcome |
|---|---|---|
| Vercel | Hobby $0; Pro $20/month. Hobby includes 100 GB fast data transfer, 1M function invocations, 4 CPU-hours and 360 GB-hours. [Pricing](https://vercel.com/pricing), [Hobby](https://vercel.com/docs/plans/hobby). | **Gate:** confirm Hobby eligibility for community service (including event listings for third parties) and whether existing paid plan is available without incremental spend. Pro alone exceeds target. |
| Neon | Free 1 GB storage per project and 5 GB/month public network transfer; limits can suspend compute. [Plan docs](https://neon.com/docs/introduction/plans). | Free candidate. Verify compute allocation, restore window and current total account usage. |
| Better Auth | Open-source candidate; [email/password](https://better-auth.com/docs/authentication/email-password) and [2FA](https://better-auth.com/docs/plugins/2fa) provide required primitives. | Functional alignment verified in docs, not integrated or threat-tested. Choose stable version; confirm license, database adapter and email delivery. |
| Resend | Free 3,000 emails/month, 100/day; [Pricing](https://resend.com/pricing). | Conditional: strict [Acceptable Use](https://resend.com/legal/acceptable-use) prohibits sexually explicit mail; neutral transactional and explicitly opted-in general updates only if use case permitted. Provider does not make AUP exceptions; review entire sending use case, choose alternative if necessary. |
| Vercel Blob | Hobby 1 GB storage, 10 GB transfer, 10k simple and 2k advanced ops; [Blob pricing](https://vercel.com/storage/blob). | Candidate for authorized non-explicit images; private claim evidence must be access-controlled separately. |
| Cloudflare Turnstile | Free plan with 20 widgets and unlimited challenges per official [plan documentation](https://developers.cloudflare.com/turnstile/plans/). | Candidate; verify privacy impact, terms and server-side validation. |
| Analytics | Vercel Hobby 50k events/mo and custom events unavailable; [analytics pricing](https://vercel.com/docs/analytics/limits-and-pricing). | Use first-party aggregate counters for per-organization/event metrics; review existing GoatCounter or anonymous web analytics separately. |
| GitHub | Public repository/Pages free subject to [limits and terms](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). | Existing bridge may be feasible; verify actual Pages config and policy compatibility. |
| Independent backups | Provider TBD; encrypted offsite object/file storage. | Allocate provisional $0–3/mo; validate retention, compute, egress, private asset manifest and restore cost. |

## Domain search (read-only Vercel registrar lookup)
All were returned available at time of check. Registration/renewal in USD/year before taxes.
| Domain | Initial | Renewal |
|---|---:|---:|
| houstonkinkcal.org | $9.99 | $10.99 |
| houstonkinkcalendar.org | $9.99 | $10.99 |
| houstonkinkcal.com | $11.90 | $11.90 |
| houstonkinkcalendar.com | $11.90 | $11.90 |
| hkc.events | $17.99 | $50.00 |

Recommended houstonkinkcal.org: $0.83/mo initial equivalent, $0.92/mo renewal. No purchase. Availability and prices may change; user approves specific registrar, cost, domain and renewal before registration.

## Provider fit
- [Vercel Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines) explicitly disallow scrapers on Vercel; keep the collection solely on controlled Mac worker. [Vercel AUP](https://vercel.com/legal/acceptable-use-policy) restricts certain obscene/graphic/sexually exploitative content. Public non-explicit event descriptions and authorized flyers are the intended service, not adult explicit content hosting. Provider suitability is still unconfirmed; policies must be checked across full use case, including third-party submissions. Do not assume nonprofit status proves Hobby eligibility.
- [Resend policy clarification](https://resend.com/docs/knowledge-base/does-resend-approve-use-cases) says no AUP exceptions or advance content approval. Configure mail with minimal neutral content, confirm compliance; replace provider if needed rather than evade terms.
- Review Neon, GitHub, Cloudflare, backup, media rights and collection/source terms before provisioning, with current full terms as appropriate. Attempt to access Meta's legal terms via search was blocked; collector authorization remains a gate. No official API access planned.
- Budget estimate if all free tiers eligible: $0.83–3.83/month first-year equivalent with $0–3 backup estimate (taxes excluded). Not a cost guarantee. If a $20 paid Vercel plan is required and not already covered, exceeds target; seek explicit budget/hosting decision before any spend.
- Avoid idle connection polling that prevents Neon scale-to-zero: test job polling interval and monitor compute usage, batch writes, conditional feeds, avoid per-record queries. Establish alerts at 50/80/95% quota (proposed). Measure 7-day workload and extrapolate storage/auth, transfer, image, calls, email, backup and archive growth before production commitment.
