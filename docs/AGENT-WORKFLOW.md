> **Note:** This is the agent workflow I use on a production project (nxlvl), copied here unchanged for reference. I did **not** use it for this exercise: its review agents, gates and tests take time that a 4–6 hour build doesn't have. Links to ADRs, hooks and scripts point to files in that project, so they don't open here.

# Agent workflow — from change to production

How a feature or bug fix moves through the Claude Code tooling, the deterministic gates and
deploy, and how a mistake found along the way becomes a permanent rule. The why behind it
is in [ADR 0015](DECISIONS/0015-role-based-reviewer-agents.md) and
[ADR 0016](DECISIONS/0016-lesson-ledger-and-review-preflight.md).

**Legend**

| Shape | Meaning |
|---|---|
| Rounded / stadium | Start or end |
| Rectangle | A step someone (or Claude) does |
| Hexagon (Mermaid) · double box `╔═╗` (text) | **Deterministic** check (hook or gate) — same result every time, runs no matter what Claude remembers |
| Steps done by AI (the six reviewers, the bug verdict) | **Judgment** — can vary from run to run |
| Diamond (Mermaid) · `< ? >` (text) | Decision |
| `(A)` `(B)` … | Connector — jump to the matching label |

Each chart is given twice: a Mermaid diagram (renders as real shapes on GitHub and in the
VS Code Markdown preview) and a plain-text version for any other viewer.

---

## Chart 1 — Build → review → ship

```mermaid
flowchart TD
    S(["START: you ask for something"]) --> K{"Is it a bug fix?"}
    K -- "no: feature or change" --> P["Plan<br/>plan mode if it touches db, auth, middleware, CI"]
    K -- yes --> B1["Pin the report<br/><br/>- expected vs actual<br/>- where: page + steps to it<br/>- who: which role / account<br/>- state: data that must exist<br/>- device: phone or desktop, which browser<br/>- seen: local or production<br/><br/>Sources: your report, the code,<br/>Sentry/Railway logs; ask only what blocks it.<br/>Guesses marked as assumed"]
    B1 --> B2["Reproduce in code<br/>write a test that FAILS for the reported reason"]
    B2 --> B3["Reproduce in the real app<br/>drive the screens in Chrome, record before GIF"]
    B3 --> B4{"Reproduced at all?"}
    B4 -- "no, or works as designed" --> NR(["STOP: report what was tried,<br/>ask for details"])
    B4 -- yes --> B5{"Reproduced both ways?"}
    B5 -- "only one way: fix the test" --> B2
    B5 -- yes --> RC["Find the root cause"]
    RC --> L
    P --> L["Load role conventions +<br/>lessons (shown automatically<br/>before the first edit)<br/><br/>Reads, in .claude/skills/:<br/>&lt;area&gt;-conventions/SKILL.md<br/>&lt;area&gt;-conventions/lessons.md<br/>areas: security, data, ui-ux,<br/>architecture, qa, devops"]
    L --> E["Edit / Write a file"]
    E --> H1{{"Deterministic Checks — on save<br/><br/>Runs on the file just saved:<br/>- 74 house rules (lessons)<br/>- ESLint security rules<br/>- TypeScript lint rules"}}
    H1 --> D1{"Lint errors?"}
    D1 -- yes --> E
    D1 -- no --> D2{"Change complete?"}
    D2 -- no --> E
    D2 -- yes --> KB{"Was it a bug fix?"}
    KB -- no --> ADD
    KB -- yes --> V1["Verify in code<br/>the unedited repro test now PASSES"]
    V1 --> V2["Verify in the real app<br/>same steps, record after GIF"]
    V2 --> V3{"Fixed both ways?"}
    V3 -- no --> E
    V3 -- yes --> ADD["Pick the changes to save<br/>git add — stage the diff<br/><br/>So only reviewed code is saved"]
    ADD --> PF{{"Deterministic Checks — before review<br/><br/>Runs on every changed file:<br/>- house-rule autofixes<br/>- Biome (format + style)<br/>- ESLint (same as on save)<br/>- features:check (structure)<br/>- type check (tsc)<br/>- related tests<br/>- bug fix: repro proof"}}
    PF --> D3{"All gates green?"}
    D3 -- "no — no agents spawned" --> E
    D3 -- yes --> MAP["Decide which reviewers are<br/>needed, based on the changes<br/>(map changed paths → roles)"]

    MAP --> SEC["security"] & UI["ui-ux"] & DATA["data"] & ARCH["architecture"] & QA["qa"] & OPS["devops"]
    SEC & UI & DATA & ARCH & QA & OPS --> MERGE["Merge reports — errors first<br/>every lesson answered (review:ack)"]
    WS{{"Reviewers can only report<br/>they can't change the app's code,<br/>only add new rules and lessons<br/>(agent-write-scope.sh)"}} -.-> SEC & UI & DATA & ARCH & QA & OPS

    MERGE --> D4{"Findings?"}
    D4 -- yes --> C(["(C) → Chart 2: learning loop"])
    D4 -- none --> ST["Mark the changes as reviewed<br/>(pnpm review:ack --stamp:<br/>a fingerprint of the changes,<br/>only if checks were green)"]
    ST --> CM{{"Save the changes (git commit)<br/><br/>No review, no commit:<br/>blocked unless these exact<br/>changes were reviewed<br/>(review-stamp-check.sh —<br/>Claude hook + every git commit)"}}
    CM --> D5{"Nothing changed since the review?"}
    D5 -- no --> PF
    D5 -- yes --> LH1{{"Commit checks (for everyone)<br/><br/>- formatting (Biome)<br/>- no secrets (gitleaks)<br/>- message format (commitlint)<br/>- fix: needs Repro trailer,<br/>  named test is proven<br/>(lefthook pre-commit + commit-msg)"}}
    LH1 --> PU["git push"]
    PU --> LH2{{"Push checks (for everyone)<br/><br/>pnpm verify — the same script<br/>GitHub Actions runs:<br/>- secrets, SAST, deps, licences<br/>- project structure<br/>- types + lint (whole app)<br/>- migrations on a fresh DB<br/>- all tests<br/>- production build<br/>- E2E (Playwright)<br/>(lefthook pre-push)"}}
    LH2 --> D6{"All checks passed?"}
    D6 -- no --> E
    D6 -- yes --> GH{{"GITHUB ACTIONS on the PR<br/>pnpm verify (same as pre-push)<br/>+ Claude review (advisory)"}}
    GH --> D7{"Checks pass?"}
    D7 -- no --> E
    D7 -- yes --> MM["Merge to main"]
    MM --> RW{{"RAILWAY<br/>Docker build → drizzle-kit migrate → /api/ready check"}}
    RW --> LIVE(["LIVE — Sentry monitors"])
    LIVE -. "deploy added Inngest jobs" .-> SYNC["curl -X PUT /api/inngest"]
```

<details>
<summary>Plain-text version</summary>

```
                      ╭────────────────────────────────╮
                      │ START: you ask for something   │
                      ╰───────────────┬────────────────╯
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <        Is it a bug fix?        >── yes ──► (F)  bug path, Chart 1b
                       ╲______________________________╱
                                      │ no: feature or change
                                      ▼
                      ┌────────────────────────────────┐
                      │ Plan (plan mode if it touches  │
                      │ db, auth, middleware, CI)      │
                      └───────────────┬────────────────┘
                                      ▼
                      ┌────────────────────────────────┐
            (R) ─────►│ Load role conventions +        │
                      │ lessons (shown automatically   │
                      │ before the first edit)         │
                      │                                │
                      │ Reads, in .claude/skills/:     │
                      │ <area>-conventions/SKILL.md    │
                      │ <area>-conventions/lessons.md  │
                      │ areas: security, data, ui-ux,  │
                      │ architecture, qa, devops       │
                      └───────────────┬────────────────┘
                                      ▼
                      ┌────────────────────────────────┐
            (A) ─────►│ Edit / Write a file            │
                      └───────────────┬────────────────┘
                                      ▼
                      ╔════════════════════════════════╗
                      ║ Deterministic Checks —         ║
                      ║ on save                        ║
                      ║                                ║
                      ║ Runs on the file just saved:   ║
                      ║ - 74 house rules (lessons)     ║
                      ║ - ESLint security rules        ║
                      ║ - TypeScript lint rules        ║
                      ╚═══════════════╤════════════════╝
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <          Lint errors?          >── yes ──► (A)
                       ╲______________________________╱
                                      │ no
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <        Change complete?        >── no ──► (A)
                       ╲______________________________╱
                                      │ yes
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <       Was it a bug fix?        >── yes ──► (G)  verify, Chart 1b
                       ╲______________________________╱
                                      │ no
                                      ▼
                      ┌────────────────────────────────┐
            (H) ─────►│ Pick the changes to save       │
                      │ (git add: stage the diff)      │
                      │                                │
                      │ So only reviewed code is saved │
                      └───────────────┬────────────────┘
                                      ▼
                      ╔════════════════════════════════╗
            (B) ─────►║ Deterministic Checks —         ║
                      ║ before review                  ║
                      ║                                ║
                      ║ Runs on every changed file:    ║
                      ║ - house-rule autofixes         ║
                      ║ - Biome (format + style)       ║
                      ║ - ESLint (same as on save)     ║
                      ║ - features:check (structure)   ║
                      ║ - type check (tsc)             ║
                      ║ - related tests                ║
                      ║ - bug fix: repro proof         ║
                      ╚═══════════════╤════════════════╝
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <        All gates green?        >── no ──► (A)  no agents spawned
                       ╲______________________________╱
                                      │ yes
                                      ▼
                      ┌────────────────────────────────┐
                      │ Decide which reviewers are     │
                      │ needed, based on the changes   │
                      │ (map changed paths → roles)    │
                      └───────────────┬────────────────┘
                                      │  only the reviewers needed, all at the same time
               ┌─────────┬───────┬────┴─────┬─────────┬─────┐
               ▼         ▼       ▼          ▼         ▼     ▼
          ┌──────────┬───────┬──────┬──────────────┬────┬────────┐
          │ security │ ui-ux │ data │ architecture │ qa │ devops │
          └──────────┴───────┴──────┴──────────────┴────┴────────┘
               │         │       │          │         │     │   report only, can't change app code (agent-write-scope.sh)
               └─────────┴───────┴────┬─────┴─────────┴─────┘
                                      ▼
                      ┌────────────────────────────────┐
                      │ Merge reports (errors first)   │
                      │ every lesson answered          │
                      └───────────────┬────────────────┘
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <           Findings?            >── yes ──► (C)  see Chart 2
                       ╲______________________________╱
                                      │ none
                                      ▼
                      ┌────────────────────────────────┐
                      │ Mark the changes as reviewed   │
                      │ (pnpm review:ack --stamp:      │
                      │ a fingerprint of the changes,  │
                      │ only if checks were green)     │
                      └───────────────┬────────────────┘
                                      ▼
                      ╔════════════════════════════════╗
                      ║ Save the changes (git commit)  ║
                      ║                                ║
                      ║ No review, no commit:          ║
                      ║ blocked unless these exact     ║
                      ║ changes were reviewed          ║
                      ║ (review-stamp-check.sh,        ║
                      ║ Claude + every commit)         ║
                      ╚═══════════════╤════════════════╝
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <  Nothing changed since review? >── no ──► (B)
                       ╲______________________________╱
                                      │ yes
                                      ▼
                      ╔════════════════════════════════╗
                      ║ Commit checks (for everyone)   ║
                      ║                                ║
                      ║ - formatting (Biome)           ║
                      ║ - no secrets (gitleaks)        ║
                      ║ - message format (commitlint)  ║
                      ║ - fix: needs Repro trailer,    ║
                      ║   named test is proven         ║
                      ║ (lefthook pre-commit +         ║
                      ║ commit-msg)                    ║
                      ╚═══════════════╤════════════════╝
                                      ▼
                      ┌────────────────────────────────┐
                      │ git push                       │
                      └───────────────┬────────────────┘
                                      ▼
                      ╔════════════════════════════════╗
                      ║ Push checks (for everyone)     ║
                      ║                                ║
                      ║ pnpm verify — the same script  ║
                      ║ GitHub Actions runs:           ║
                      ║ - secrets, SAST, deps, licences║
                      ║ - project structure            ║
                      ║ - types + lint (whole app)     ║
                      ║ - migrations on a fresh DB     ║
                      ║ - all tests                    ║
                      ║ - production build             ║
                      ║ - E2E (Playwright)             ║
                      ║ (lefthook pre-push)            ║
                      ╚═══════════════╤════════════════╝
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <       All checks passed?       >── no ──► (A)
                       ╲______________________________╱
                                      │ yes
                                      ▼
                      ╔════════════════════════════════╗
                      ║ GITHUB ACTIONS (on the PR)     ║
                      ║ pnpm verify (same as pre-push) ║
                      ║ + Claude review (advisory)     ║
                      ╚═══════════════╤════════════════╝
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <          Checks pass?          >── no ──► (A)
                       ╲______________________________╱
                                      │ yes
                                      ▼
                      ┌────────────────────────────────┐
                      │ Merge to main                  │
                      └───────────────┬────────────────┘
                                      ▼
                      ╔════════════════════════════════╗
                      ║ RAILWAY  Docker build →        ║
                      ║ migrate → /api/ready check     ║
                      ╚═══════════════╤════════════════╝
                                      ▼
                      ╭────────────────────────────────╮
                      │ LIVE  (Sentry monitors)        │
                      ╰────────────────────────────────╯
```

</details>

---

## Chart 1b — The bug path (`/fix-bug`)

A bug is reproduced **twice before any product code changes** — once as a failing test,
once by driving the real app — and the fix is verified **the same two ways**. No
reproduction, no fix. The Mermaid version is part of Chart 1 above; the full procedure is
[`.claude/skills/fix-bug/SKILL.md`](../.claude/skills/fix-bug/SKILL.md).

| | Before the fix | After the fix |
|---|---|---|
| **Code** | a test that **fails** for the reported reason | the same test, unedited, **passes** |
| **Real app** | drive the screens and **see** the bug (before GIF) | same steps, **see** it work (after GIF) |

<details>
<summary>Plain-text version</summary>

```
  REPRODUCE (before any fix)                       VERIFY (after the fix)

                      ╭────────────────────────────────╮
                      │ (F) Bug report                 │
                      ╰───────────────┬────────────────╯
                                      ▼
                      ┌────────────────────────────────┐
                      │ Pin the report                 │
                      │                                │
                      │ - expected vs actual           │
                      │ - where: page + steps to it    │
                      │ - who: which role / account    │
                      │ - state: data that must exist  │
                      │ - device: phone or desktop,    │
                      │   which browser                │
                      │ - seen: local or production    │
                      │                                │
                      │ Sources: your report, the      │
                      │ code, Sentry/Railway logs;     │
                      │ ask only what blocks it.       │
                      │ Guesses marked as assumed      │
                      └───────────────┬────────────────┘
                                      ▼
                      ┌────────────────────────────────┐
            (J) ─────►│ Reproduce in code: write a     │
                      │ test that FAILS for the reason │
                      └───────────────┬────────────────┘
                                      ▼
                      ┌────────────────────────────────┐
                      │ Reproduce in the app: drive    │
                      │ the screens in Chrome, record  │
                      │ bug-<slug>-before.gif          │
                      └───────────────┬────────────────┘
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <       Reproduced at all?       >── no ──► STOP: report what was tried,
                       ╲______________________________╱           ask for details (or explain
                                      │ yes                       it works as designed)
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <     Reproduced both ways?      >── only one ──► fix the test (J)
                       ╲______________________________╱
                                      │ both
                                      ▼
                      ┌────────────────────────────────┐
                      │ Find the root cause            │
                      └───────────────┬────────────────┘
                                      ▼
                      ╭────────────────────────────────╮
                      │ (R) → Chart 1: fix it          │
                      ╰────────────────────────────────╯


                      ╭────────────────────────────────╮
                      │ (G) Fix written                │
                      ╰───────────────┬────────────────╯
                                      ▼
                      ┌────────────────────────────────┐
                      │ Verify in code: the unedited   │
                      │ repro test now PASSES          │
                      └───────────────┬────────────────┘
                                      ▼
                      ┌────────────────────────────────┐
                      │ Verify in the app: same steps, │
                      │ record bug-<slug>-after.gif    │
                      └───────────────┬────────────────┘
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <        Fixed both ways?        >── no ──► (A) back to editing
                       ╲______________________________╱
                                      │ yes
                                      ▼
                      ╭────────────────────────────────╮
                      │ (H) → Chart 1: pick changes    │
                      ╰────────────────────────────────╯
```

</details>

---

## Chart 2 — Learning loop (`/lesson`)

```mermaid
flowchart TD
    C(["(C) Review finding or user correction"]) --> D0{"A repeatable mistake?<br/>user corrections and reviewer<br/>findings count by default"}
    D0 -- "no: a one-off in this change" --> FIX(["Just fix it → back to Edit"])
    D0 -- yes --> R["/lesson — pick the owning role"]
    R --> D1{"Already gated?"}
    D1 -- "yes — the gate missed it" --> HOLE["Add the missed case<br/>to the rule's tests"]
    D1 -- no --> D2{"Prose line already exists?"}
    D2 -- "yes — REPEAT, prose failed, must promote" --> D3
    D2 -- no --> D3{"Can a machine catch it<br/>automatically?"}
    D3 -- "no: needs a person's judgment" --> PROSE["Written note for next time<br/>one line in lessons.md,<br/>full story in lessons-log.md"]
    D3 -- "visible in one file's code" --> LINT["New lint rule<br/>checks code on every save<br/>(house ESLint rule; a warning first<br/>if it flags more than 10 places)"]
    D3 -- "needs comparing several files" --> CHK["New project check<br/>compares files across the app<br/>(scripts/checks/&lt;id&gt;.ts,<br/>run by features:check)"]
    D3 -- "only shows when the code runs" --> TEST["New test<br/>runs the code to prove it<br/>(vitest)"]
    LINT & CHK & TEST --> GATED["Delete prose line<br/>add Gate: line in lessons-log.md"]
    HOLE --> LC
    GATED --> LC{{"GATE pnpm lessons check<br/>8 KB budget per lessons.md"}}
    PROSE --> LC
    LC --> BACK(["Return to editing"])

    GATED -. "next time: fires in the deterministic checks — on save, before review, CI" .-> NEXT1(["Enforced automatically"])
    PROSE -. "next time: loaded by pnpm lessons for &lt;files&gt;" .-> NEXT2(["Read by implementer + reviewer"])
```

<details>
<summary>Plain-text version</summary>

```
                      ╭────────────────────────────────╮
                      │ (C) Finding or user correction │
                      ╰───────────────┬────────────────╯
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <     A repeatable mistake?      >── no: a one-off ──► just fix it (A)
                       ╲______________________________╱
                                      │ yes    user corrections and reviewer
                                      │        findings count by default
                                      ▼
                      ┌────────────────────────────────┐
                      │ /lesson  pick owning role      │
                      └───────────────┬────────────────┘
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <         Already gated?         >── yes ──► gate missed it: add the case
                       ╲______________________________╱            to the rule's tests ──► (E)
                                      │ no
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
                      <       Prose line exists?       >── yes ──► REPEAT: prose failed,
                       ╲______________________________╱            must promote ──► (D)
                                      │ no
                                      ▼
                       ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲
            (D) ─────►<    Can a machine catch it?     >── no ──► written note: one line in
                       ╲______________________________╱           lessons.md ──► (E)
                                      │ yes
                  ┌───────────────────┴─┬───────────────────┐
                  ▼                     ▼                   ▼
        ┌───────────────────┬────────────────────────┬─────────────┐
        │ New lint rule     │ New project check      │ New test    │
        │ one file's code   │ compares several files │ runs code   │
        │ (ESLint)          │ (scripts/checks)       │ (vitest)    │
        └───────────────────┴────────────────────────┴─────────────┘
                  │                     │                   │
                  └───────────────────┬─┴───────────────────┘
                                      ▼     (rule = warn if it flags more than 10 existing sites)
                      ┌────────────────────────────────┐
                      │ Delete prose line; add         │
                      │ Gate: line in lessons-log.md   │
                      └───────────────┬────────────────┘
                                      ▼
                      ╔════════════════════════════════╗
            (E) ─────►║ GATE  pnpm lessons check       ║
                      ║ 8 KB budget per lessons.md     ║
                      ╚═══════════════╤════════════════╝
                                      ▼
                      ╭────────────────────────────────╮
                      │ (A) Return to editing          │
                      ╰────────────────────────────────╯

   Next session: a new gate fires in the deterministic checks (on save, before review) and CI on its own.
                 A prose line loads only through `pnpm lessons for <files>`.
```

</details>

---

## Where enforcement is soft

Closed on 2026-11-26 ([ADR 0017](DECISIONS/0017-closing-the-soft-gates.md)): the review
lock now applies to every commit (lefthook `commit-msg`); a bug fix must prove its test
fails without the fix; reviewers must answer every lesson; lessons reach Claude before its
first edit of a file. What is still soft:

- **`SKIP_REVIEW=1` and `Repro: not testable`.** Both are deliberate, visible opt-outs. The
  qa reviewer reads the "not testable" reason; no machine judges it.
- **Judgment stays judgment.** A reviewer must answer every lesson, but can answer one
  wrongly. The weekly sweep keeps turning candidate lessons into gates to shrink this set.
- **The PR review is advisory.** It comments but blocks nothing, needs the
  `ANTHROPIC_API_KEY` secret, and pauses when GitHub Actions is billing-blocked.
- **GitHub Actions is sometimes billing-blocked.** In those windows PRs merge on the local
  pre-push gate alone — which since ADR 0018 is the same `pnpm verify` the runner would
  have run, scans and E2E included. What is lost is the independent machine, not a check.
  `SKIP_E2E=1` and `--no-verify` are visible local opt-outs.
- **Railway is not confirmed to wait for CI.** Nothing in the repo makes the deploy depend
  on a green run; that would be a Railway dashboard setting.
- **The before/after recordings of `/fix-bug`** are evidence for people; no gate checks them.

## Source of truth

| Piece | File |
|---|---|
| Deterministic Checks — on save | [`.claude/hooks/lint-on-edit.sh`](../.claude/hooks/lint-on-edit.sh) |
| Review before commit | [`.claude/hooks/require-review-before-commit.sh`](../.claude/hooks/require-review-before-commit.sh) |
| Reviewers can only report | [`.claude/hooks/agent-write-scope.sh`](../.claude/hooks/agent-write-scope.sh) |
| Lessons before the first edit | [`.claude/hooks/lessons-before-edit.sh`](../.claude/hooks/lessons-before-edit.sh) |
| Which reviewers / every lesson answered / stamp | [`apps/web/scripts/_review.ts`](../apps/web/scripts/_review.ts), [`review-roles.ts`](../apps/web/scripts/review-roles.ts), [`review-ack.ts`](../apps/web/scripts/review-ack.ts) |
| Bug-fix repro proof | [`apps/web/scripts/repro-proof.ts`](../apps/web/scripts/repro-proof.ts), [`scripts/repro-commit-check.sh`](../scripts/repro-commit-check.sh), [`commitlint.config.js`](../commitlint.config.js) |
| No review, no commit (every commit) | [`scripts/review-stamp-check.sh`](../scripts/review-stamp-check.sh) |
| PR review (advisory) | [`.github/workflows/claude-review.yml`](../.github/workflows/claude-review.yml) |
| `/review` | [`.claude/skills/review/SKILL.md`](../.claude/skills/review/SKILL.md) |
| `/lesson` | [`.claude/skills/lesson/SKILL.md`](../.claude/skills/lesson/SKILL.md) |
| `/fix-bug` | [`.claude/skills/fix-bug/SKILL.md`](../.claude/skills/fix-bug/SKILL.md) |
| Deterministic Checks — before review (`pnpm review:preflight`) | [`apps/web/scripts/review-preflight.ts`](../apps/web/scripts/review-preflight.ts) |
| House rules | [`apps/web/eslint-rules/index.js`](../apps/web/eslint-rules/index.js) |
| House checks | [`apps/web/scripts/checks/`](../apps/web/scripts/checks/) |
| Git hooks | [`lefthook.yml`](../lefthook.yml) |
| The gate: pre-push = CI | [`scripts/verify/verify.sh`](../scripts/verify/verify.sh), [`.github/workflows/verify.yml`](../.github/workflows/verify.yml) |
| Deploy | [`railway.json`](../railway.json), [`RUNBOOK.md` → Deploy](RUNBOOK.md) |
