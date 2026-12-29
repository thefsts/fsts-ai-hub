# Batch 009 — Addendum 021 — P0-04: Vercel Commit-Author Blocking

**Date:** 2026-12-29
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Scope:** Every BLOCKED deployment on the five QUALIVANTA / REGIVANTA Vercel projects.
**Status:** Root cause confirmed; resolution proven; no owner-only action outstanding for the
current candidate branches.

---

## 1. Error and mechanism

Blocked deployments report:

> "The deployment was blocked because Vercel couldn't find a Git account for the commit author."

Vercel resolves the **commit author email** to a GitHub account. When the author email is not a
verified email on a GitHub account with access to the repository, Vercel records
`githubCommitAuthorLogin = null` and blocks the deployment. Author **name** alone is not enough:
three historical blocks (§4) were authored with the name `thefsts` but an unlinked email, and
were still blocked.

The required owner identity `thefsts <amorebey@gmail.com>` resolves to GitHub account `thefsts`
and therefore deploys successfully.

## 2. Projects and blocked-deployment totals

| Vercel project            | Project ID                         | Blocked (all time) | Newest block         | Oldest block         |
| ------------------------- | ---------------------------------- | ------------------ | -------------------- | -------------------- |
| qualivanta-system         | `prj_ThQzdH5yZyPVI4xcWPIZAa3TmLUP` | 25                 | 2026-12-29T16:59:21Z | 2026-11-04T17:50:49Z |
| qualivanta-system-staging | `prj_mCKDY9UuskaHa91dClaKhRoOgwXY` | 22                 | 2026-12-29T16:59:21Z | 2026-12-18T16:16:24Z |
| qualivanta-site           | `prj_RSN65ZJwhto58T3w8umWVNbPjzJn` | 25                 | 2026-12-29T16:59:21Z | 2026-11-04T17:50:49Z |
| regivanta-system          | `prj_IwRO2mNfehpcFxqzGYTvdqbS0an8` | 10                 | 2026-12-29T16:56:39Z | 2026-12-18T21:46:07Z |
| regivanta-website         | `prj_CmzlvOZZoGnFnFJjfzAiltKKt2VK` | 10                 | 2026-12-29T16:56:39Z | 2026-12-18T21:46:07Z |

All blocked deployments have `githubCommitAuthorLogin = null`.

## 3. Newly created blocks (the ones that matter for the current candidates)

Each project's **most recent** block is the commit immediately preceding the corrective
owner-identity commit on the candidate branch:

### QUALIVANTA (qualivanta-system, qualivanta-system-staging, qualivanta-site)

- Source commit SHA: `ebb97d8940c7342a5a99b357c9124cd0c36f98c6`
- Commit author: `FSTS Chat1 Config <chat1@fsts.local>`
- Commit committer: `FSTS Chat1 Config <chat1@fsts.local>`
- GitHub account association: **none** (`githubCommitAuthorLogin = null`)
- Commit date: 2026-12-29 16:59:17 +0000
- Classification: **newly created** (created 2026-12-29)
- Blocked deployment IDs:
  - qualivanta-system `dpl_HAuSK6idhC8AjmCR3NT3rBtTCXsE`
  - qualivanta-system-staging `dpl_8k5eMrFPkYxSrQ5nGNyT5BJnqh7H`
  - qualivanta-site `dpl_5cjaGxTLhR67TjhS8uWqh5kaV1on`
- Message: `fix(convex): unblock staging deploy (tests support + module names)`

### REGIVANTA (regivanta-system, regivanta-website)

- Source commit SHA: `36d24858393b206b87e501ad32d4bf7643e32342`
- Commit author: `FSTS Chat1 Config <chat1@fsts.local>`
- Commit committer: `FSTS Chat1 Config <chat1@fsts.local>`
- GitHub account association: **none** (`githubCommitAuthorLogin = null`)
- Commit date: 2026-12-29 16:56:33 +0000
- Classification: **newly created** (created 2026-12-29)
- Blocked deployment IDs:
  - regivanta-system `dpl_HxMndzaTKnYFtUbkoDdvSk9rtK3e`
  - regivanta-website `dpl_B4HH375MYHSYuV1DdG3zN6YD7Tbk`
- Message: `fix(convex): rename hyphenated module files to underscore names`

## 4. Historical blocks (superseded)

The remaining blocks are **historical** — all created before the corrective commits and all
superseded by a later READY deployment. They fall into these author groups (all with
`githubCommitAuthorLogin = null`):

| Author name             | Email pattern                       | Where                              | Approx. date range      |
| ----------------------- | ----------------------------------- | ---------------------------------- | ----------------------- |
| `Chat 7`                | unlinked local                      | qualivanta-system / staging / site | 2026-12-18 → 2026-12-20 |
| `Chat 5`                | unlinked local                      | qualivanta-system / staging / site | 2026-12-19              |
| `Chat 2`                | unlinked local                      | qualivanta-system / staging / site | 2026-12-18              |
| `thefsts`               | unlinked (not `amorebey@gmail.com`) | qualivanta-system / site           | 2026-11-04              |
| `AI #4` / `AI4 WorkOps` | unlinked local                      | regivanta-system / website         | 2026-12-18 → 2026-12-20 |
| `root`                  | unlinked local                      | regivanta-system / website         | 2026-12-18 → 2026-12-19 |

Representative historical IDs (qualivanta-system): `dpl_CTtHnMNGAzKmYHYJNHvckHYwsL7g`
(`25440522…`, Chat 7), `dpl_7WRk8L16ovifaFA3J42o22kER8Dq` (`97d0a9cb…`, Chat 7),
`dpl_9jXJPwcwcze8fxk9g7KZZnRfdQhN` (`b46209a8…`, Chat 7),
`dpl_3vjkweqQrAJdSV3SBATqSVjHoAJc` (`1a398686…`, Chat 7),
`dpl_Bjk34EQZn443vM5bLTQPxvPsj4wE` (`b399c29e…`, Chat 5),
`dpl_CWfLkqgaY3FQCnhZ2G3S5urdxFgK` (`029aa5a4…`, Chat 2),
`dpl_7fAqwpyRLFVBWZ5eT4jYefhn1znq` (`cff32d14…`, `thefsts` name, unlinked email).
Representative historical IDs (regivanta-system): `dpl_8zGB5S1fDmEfCnSbj5TVSfPwPoXi`
(`26300b6a…`, AI #4), `dpl_7fZEEesnh25av8NfRQ8L5jWEXoQ1` (`d6332d34…`, root),
`dpl_BSmXAUx8SNBfh6DbPyGAqhrMySVE` (`81489d99…`, root),
`dpl_EM3dTT7SUJsPisho3mjRNdQyZ3wE` (`2eb10eaf…`, AI4 WorkOps).

## 5. Does a legitimate corrective commit with the owner identity resolve it? — **Yes, proven**

The candidate branches already carry a corrective commit authored/committed with the owner
identity, and Vercel deployed both successfully:

| Project                   | Corrective commit | Author email         | GitHub login | Result    | Deployment ID                      | Time                 |
| ------------------------- | ----------------- | -------------------- | ------------ | --------- | ---------------------------------- | -------------------- |
| qualivanta-system         | `f42e285e3cac`    | `amorebey@gmail.com` | `thefsts`    | **READY** | `dpl_6P69WAba6AeaGbfn7cU3RXKSbVov` | 2026-12-29T17:37:32Z |
| qualivanta-system-staging | `f42e285e3cac`    | `amorebey@gmail.com` | `thefsts`    | **READY** | `dpl_6nU8wNR2bRXcsM3GzEkyVZEeTRXP` | 2026-12-29T17:37:32Z |
| regivanta-system          | `feffd7dcff65`    | `amorebey@gmail.com` | `thefsts`    | **READY** | `dpl_5kY37JWguY9M6fkmgzjZf8SzxEnV` | 2026-12-29T16:59:27Z |

The corrective commits are the children of the blocked commits (`ebb97d89` → `f42e285`;
`36d2485` → `feffd7d`). The blocked records remain in Vercel's history but are superseded by a
READY deployment of the current branch head.

## 6. Genuine owner-only actions that remain necessary

- **None** for the current candidate branches — both already have READY deployments produced by
  owner-identity commits.
- Optional housekeeping only: Vercel auto-prunes historical BLOCKED records; no action needed.
- Standing rule going forward: every commit that must deploy to Vercel must be authored and
  committed with `thefsts <amorebey@gmail.com>` (or another email verified on the GitHub
  account). Local chat identities (`chat1@fsts.local`, `root@…`, `AI4 WorkOps`) will always be
  blocked. This is already enforced for Chat 1 via `git config user.name/user.email`.

## 7. Constraints respected

- No force pushes; repository history preserved.
- No production deployment was triggered; no merge performed.
- No Vercel project settings changed.
