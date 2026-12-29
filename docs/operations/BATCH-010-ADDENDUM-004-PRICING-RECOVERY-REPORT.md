# Batch 010 Addendum 004 — Owner-Identified Missing Commercial Offerings (Pricing Recovery Report)

**Workstream:** FSTS Master Configuration PM — Chat 2
**Date:** 2026-12-29
**Status:** Evidence recovered and handed to Chat 1. Stripe approval gate remains **CLOSED**.
**Machine-readable evidence:** `config/pricing-evidence-chat2-batch010-addendum004.json`
**Coverage matrix:** `config/pricing-source-coverage-matrix-batch010.json`

---

## 1. What changed since Addendum 001

Addendum 001 concluded that no authoritative ARMA System 360 repository pricing could be found. The owner correctly rejected that conclusion as incomplete and confirmed that ARMA Domus, ARMA Sentinel and ARMA Alert carry distinct commercial tiers and add-ons, and that the add-ons **Elderly Safety System, Teen Driver, Child Watch, Weapons Detection, Home Ghost, Ghost Perimeter and Traffic Stop Mode** exist.

This report corrects the earlier finding. The ARMA marketing site is a client-rendered React single-page application: a plain HTTP request returns a 2,264-byte shell for every route, which is why earlier scraping returned nothing. By rendering the site in a browser and by reading its production JavaScript bundle (`/assets/index-DJqynN-Q.js`, 628,384 bytes), the full commercial catalog was recovered. The PATCHES retail site (`patchesdefense.com`) is server-rendered and its complete retail catalog was recovered directly.

Nothing in this report is invented. Every price below is transcribed verbatim from the cited source. Where a price was not found, the offering is classified using the owner's vocabulary — and offerings that live only in an inaccessible repository are classified **Blocked by repository access**, never "not published".

---

## 2. ARMA System 360 — beta core plans (published)

Source: `https://www.arma360systems.com/pricing`. The site states: *"All current prices are beta pricing and may change as ARMA 360 moves toward broader production availability."* Annual billing is **not published** for any ARMA plan, so no annual figure is derived.

| Plan | Monthly | Unit | Classification | Included entitlements |
|---|---|---|---|---|
| Individual / Family | **$15.99/mo** | per account | Published but unverified (BETA) | ARMA Domus core features; ARMA Alert personal access; standard video retention; basic automated alerts; encrypted private storage |
| Professional / Family+ | **$29.99/mo** | per account | Published but unverified (BETA) | ARMA Sentinel (Single Site); commercial Alert integration; extended evidence retention; attorney portal access; standard incident reports; priority support |
| Enterprise | **$79.99/mo** | per account | Published but unverified (BETA) | ARMA Sentinel (Multi-Site); Command Center dashboard; full API & integrations; custom data retention; dedicated account manager; white-label capabilities (Partners) |

**Contact-priced / custom-quote offerings:**

| Offering | Price | Classification | Notes |
|---|---|---|---|
| MILAN AI (intelligence add-on) | Contact for pricing | Custom quote | Capability tiers: Included (All Plans) = Beta; Premium Tier = In Development, labelled "PREMIUM ADD-ON"; Enterprise Tier = Coming Soon |
| ARMA Sentinel Multi-Site (enterprise expansion) | Customized | Custom quote | Pilot program; priced by facility count, integration needs and deployment scope |

---

## 3. ARMA System 360 — priced PATCHES-licensed integrations (the only priced ARMA add-ons)

Source: `https://www.arma360systems.com/pricing` and `https://www.arma360systems.com/add-ons`. These are labelled **LICENSED PRIVACY ADD-ONS — ARMA System 360 + PATCHES** and are ARMA-billed retail add-ons.

| Add-on | Monthly | Requires base subscription | Classification | Included entitlements |
|---|---|---|---|---|
| **ARMA Alert + PATCHES** | **$29.99/mo** | ARMA Alert | Published but unverified (RETAIL ADD-ON) | Traffic Stop Mode plus selected Privacy Drive and exposure-intelligence capabilities; incident privacy controls; event/timeline services; entitlement services; Ghost AI partner services; approved limited Vault integration |
| **ARMA Domus + Home Ghost** | **$39.99/mo** | ARMA Domus | Published but unverified (RETAIL ADD-ON) | Home Ghost and Ghost Perimeter through licensed PATCHES technology; home privacy posture; managed-network device awareness; smart-home audits; supported router/network checks; IoT inventory; network-event intelligence |
| **ARMA Total Ghost Protection** | **$59.99/mo** | ARMA Alert + ARMA Domus | Published but unverified (RETAIL ADD-ON) | Combines the licensed vehicle and home PATCHES integrations into one coordinated add-on |

**Bundle arithmetic:** the two component add-ons total $69.98/mo ($29.99 + $39.99); the combined add-on is $59.99/mo — an implied $10/mo bundle discount. This is an observation, not an approved discount rule; owner confirmation is required before any Stripe SKU is created.

---

## 4. ARMA System 360 — full add-on catalog by parent product (documented, unpriced)

Source: `https://www.arma360systems.com/add-ons` and the individual product pages. Every item below is documented but carries **no published price** — classification **Not published after verified investigation** for the marketing site, and **Blocked by repository access** for any system-side pricing. The catalog is presented by parent product; the owner's instruction not to assume an add-on belongs exclusively to one application is respected by recording the parent product as published and flagging cross-product scenarios separately.

**ARMA Alert:** Teen Driver Protection; Live Emergency Streaming; Vehicle Crash Intelligence; Vehicle Evidence Vault; Fleet Safety Management; Trusted Contact Escalation; Location & Route Context.

**ARMA Domus:** Elderly Family Protection; Family Safety; Home Evidence Vault; Smoke & Heat Detection; Water & Leak Detection; Air Quality & Humidity; Entry & Vibration Sensors; Motion & Pet-Aware Motion; Panic Buttons & Smart Sirens.

**ARMA Sentinel:** Campus & School Safety; Commercial Facility Protection; Expanded Evidence Retention; Incident Coordination; Access Control Integration; Camera & Sensor Integration; Local Event Recording; Multi-Site Command; Security Team Mobility.

**ARMA Law Shield:** Extended Legal Evidence Retention; Priority Legal Workflow; Attorney Network Support; Expanded Evidence Vault; Chain-of-Custody Controls; Legal Hold Support; Verified Attorney Access.

**Shared platform capabilities (no price shown):** ARMA 360 Gateway; Automation & Logic Rules; Secure Cloud Services; OTA Device Updates; IoT Connectivity; VoIP Communications.

---

## 5. Owner-identified offerings — resolution status

| Owner term | Resolved commercial name | Parent | Monthly | Classification | Note |
|---|---|---|---|---|---|
| Elderly Safety System | **Elderly Family Protection** (also "Older Adult Support" on the Domus page) | ARMA Domus | not published | Not published after verified investigation | Name matches by description; system-repo pricing = Blocked by repository access |
| Teen Driver | **Teen Driver Protection** | ARMA Alert (cross-sold with Domus) | not published | Not published after verified investigation | Name matches; system-repo pricing = Blocked by repository access |
| Child Watch | **not located** | — | — | **Blocked by repository access** | Absent from the live site, its JS bundle, PATCHES site, FSTS site and Wayback. A "Child Arrives Home" Domus scenario exists but is not a named add-on. Must be recovered from the ARMA System 360 application repository. |
| Weapons Detection | **not located** | — | — | **Blocked by repository access** | Absent from all accessible sources. Likely a Sentinel capability but unconfirmed. Must be recovered from the ARMA System 360 application repository. |
| Home Ghost | **ARMA Domus + Home Ghost** | ARMA Domus | **$39.99/mo** | Published but unverified | Bundled with Ghost Perimeter; not separately priced |
| Ghost Perimeter | Bundled inside ARMA Domus + Home Ghost | ARMA Domus | included | Published but unverified | No standalone price |
| Traffic Stop Mode | Included in ARMA Alert + PATCHES (and ARMA Total Ghost Protection) | ARMA Alert | **$29.99/mo** | Published but unverified | No standalone price; PATCHES describes it as PATCHES-powered for eligible ARMA Alert customers |

---

## 6. PATCHES — complete retail catalog (published)

Source: `https://www.patchesdefense.com/plans`. This is the independent retail catalog and is distinct from the ARMA-billed licensed add-ons in section 3.

| Tier | Monthly | Annual | Devices | Entitlements |
|---|---|---|---|---|
| Essential | **$14.99/mo** | **$149/yr** | 1 | Privacy health, breach alerts, basic Ghost AI and exposure awareness |
| Protect | **$29.99/mo** | **$299/yr** | 2 | Privacy Drive, Ghost Exposure, Ghost Identity, Scam Shield and Vault |
| Ghost | **$49.99/mo** | **$499/yr** | 3 | Ghost Access, Duress Mode, advanced Vault and high-security controls |
| Ghost Guard (FLAGSHIP) | **$69.99/mo** | **$699/yr** | 5 | Flagship persistent protection using supported OS capabilities and server intelligence |
| Black | **$99.99/mo** | **$999/yr** | 7 | Maximum consumer privacy posture, advanced duress protection and premium support |
| Family Guard | **$129.99/mo** | **$1,299/yr** | 8 | Ghost Guard-level family protection with shared administration boundaries |

All paid tiers offer a **7-day trial**. The site states: *"Critical security fixes and encryption/security updates are not withheld by tier."*

**Add-ons and enterprise pricing positions:**

| Offering | Price | Unit | Classification |
|---|---|---|---|
| Emergency Wipe add-on | **+$14.99** | per eligible enrolled device / month | Published but unverified (listed as "Planned") |
| Executive | **$149** | per user / month | Published but unverified ("starting planning position") |
| Business | **$199** | per month base, plus protected users/devices | Published but unverified |
| Enterprise / OEM / partner-API licensing | custom | custom contract | Custom quote |

**Annual discount observation:** annual prices are roughly 16.7% below 12× monthly (about two months free) — Essential 17.2%, Protect 16.9%, Ghost 16.8%, Ghost Guard 16.8%, Black 16.7%, Family Guard 16.7%. This differs from the OPERON 10%/15% annual rules and must not be conflated with them.

**Paid beta:** prior-batch evidence records a separate **$49.99 paid beta with Black-tier access**. It is not shown on the current `/plans` page, which lists only the six retail tiers. Preserved as **Historical pricing**; owner confirmation of current status is required.

**Included vs separately purchased:** the retail tiers bundle capabilities (e.g. Protect bundles Privacy Drive, Ghost Exposure, Ghost Identity, Scam Shield and Vault). The only separately priced add-on found is Emergency Wipe. Everything else is included in a tier.

---

## 7. Duplicate-billing reconciliation (ARMA ↔ PATCHES)

The owner's instruction is to prevent duplicate charges for the same entitlement. The recovered evidence yields four mappings:

1. **Traffic Stop Mode** — ARMA-billed at $29.99/mo (ARMA Alert + PATCHES). No standalone PATCHES retail SKU exists for it. **Low duplicate risk** — bill through ARMA only.
2. **Home Ghost / Ghost Perimeter** — ARMA-billed at $39.99/mo (ARMA Domus + Home Ghost). "Home Ghost" also appears as a PATCHES Ghost AI capability. **Medium duplicate risk** — owner decision required on the licensing boundary.
3. **Combined vehicle + home** — ARMA Total Ghost Protection at $59.99/mo is ARMA-only. **Low risk** — ensure a customer on the bundle is not also billed the two component add-ons.
4. **Privacy Drive / Ghost Exposure / Ghost Identity / Scam Shield / Vault** — the ARMA Alert + PATCHES add-on includes *"selected"* Privacy Drive and *"approved limited"* Vault integration, which partially overlaps PATCHES retail Protect and above. **Medium duplicate risk** — the exact entitlement boundary must be defined by the owner/master PM before any Stripe SKU is created.

No Stripe product, price, coupon, payment link or webhook has been created. The Stripe test account `acct_1TGTcD9BDJqAz1O3` catalog remains empty (0 products, 0 prices, 0 coupons, 0 payment links, 0 webhook endpoints).

---

## 8. Pricing-source coverage matrix (summary)

Full detail in `config/pricing-source-coverage-matrix-batch010.json`.

**Websites inspected:** the ARMA marketing site (17 routes, via browser render, JS bundle and a local HTTP collector), the PATCHES retail site (5 routes), the FSTS corporate site (2 routes), the Wayback CDX archive (no snapshots), and the public hosts `portal.arma360systems.com` (404 DEPLOYMENT_NOT_FOUND), `app.arma360systems.com` (404 DEPLOYMENT_NOT_FOUND), `app.patchesdefense.com` (200), `portal.patchesdefense.com` (404), `app.fstsclientsystem.com/sign-in` (200).

**Repositories inspected:** `thefsts/fsts-ai-hub` (accessible) and `thefsts/operon-marketing` (public, accessible). Blocked with 404: `thefsts/arma-system-360-website`, `thefsts/arma-system-360`, `thefsts/arma-domus`, `thefsts/arma-sentinel`, `thefsts/patches-website`, `thefsts/ARMA-Cannabis-System`.

**Per-application coverage:**

| Application | Pricing pages | Annual billing | Add-ons | System repo | Complete? | Blocker |
|---|---|---|---|---|---|---|
| ARMA System 360 | Yes | Examined (none published) | Yes | No | **No** | System repo inaccessible; Child Watch and Weapons Detection unlocated; ~34 add-ons unpriced |
| PATCHES | Yes | Yes | Yes | No | **No** | Application repo inaccessible for deeper entitlement/add-on definitions |
| ARMA Cannabis System | No | No | No | No | **No** | No accessible source — Blocked by repository access |
| OPERON CRM | Yes | Yes | Yes | Yes | **No** | 10% vs 15% annual conflict unresolved (Addendum 001) |
| TAYA | n/a | n/a | n/a | No | n/a | Internal FSTS operating purpose; no commercial pricing expected |
| SERVEXA | n/a | n/a | n/a | No | n/a | Internal FSTS operating purpose; no commercial pricing expected |
| Law Shield | Partial | No | Yes (ARMA-billed) | No | **No** | Partner-owned; no standalone price published |

The commercial catalog is **not** marked complete: significant sources (the ARMA System 360 application repository and the ARMA Cannabis System repository) remain inaccessible.

---

## 9. Missing pricing source and access checklist

**GitHub:** the token for this chat is scoped to `thefsts/fsts-ai-hub` only (`installation/repositories` total_count = 1). Every other repository returns 404 / "Not Found" / "Resource not accessible by integration". To grant access, create the repository on GitHub and select it for a new chat.

**Repositories needed for the remaining gaps:**
- `thefsts/arma-system-360-website` — marketing source (to confirm no additional price data and to check historical pricing commits).
- `thefsts/arma-system-360` — application repo (price constants, entitlement definitions, Child Watch and Weapons Detection).
- `thefsts/arma-domus`, `thefsts/arma-sentinel` — product-specific pricing files.
- `thefsts/patches-website` — PATCHES marketing source and add-on definitions.
- `thefsts/ARMA-Cannabis-System` — all ARMA Cannabis System pricing.

**Provider dashboards blocked (no credentials in this session):** Vercel, Convex, GitHub web, Sentry, Clerk, UptimeRobot, Cloudflare. Only `GITHUB_TOKEN` is present in the environment.

**Owner-only actions required:**
1. Confirm whether the ~34 documented ARMA add-ons are individually priced, bundled, or included — and supply the prices, or grant repository access.
2. Confirm the Child Watch and Weapons Detection commercial names, prices, parent products and eligibility (or grant repository access).
3. Confirm the ARMA annual billing model (none is published).
4. Confirm the $10/mo ARMA Total Ghost Protection bundle discount.
5. Confirm the PATCHES $49.99 paid-beta status.
6. Define the entitlement boundary between ARMA-billed PATCHES add-ons and PATCHES retail tiers (section 7).
7. Confirm the OPERON 10% vs 15% annual discount (carried from Addendum 001).
8. Approve the complete pricing matrix before any Stripe catalog change.

---

## 10. Prohibitions observed

No Stripe product creation, price change, public checkout activation, new spending, production activation, destructive infrastructure change, duplicate infrastructure, or Resend change was performed. All work was read-only evidence recovery and documentation. Chat 1 remains the owner of the master pricing registry.
