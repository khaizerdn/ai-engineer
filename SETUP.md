# My setup

**What operating system do you use day to day?**
macOS 26 (Tahoe).

**What machine do you build on?**
MacBook Air (M4, 2025): Apple M4 with 10 cores (4 performance, 6 efficiency), 16 GB RAM, 256 GB SSD.

**Which AI coding agents do you use?**
Claude Code, through the VS Code extension.

**Do you use anything to run or coordinate several agents at once, beyond your code editor?**
Yes, Claude Code's own subagents and hooks. On my production project, a change goes through deterministic checks first (lint, types, tests). Then Claude Code starts up to six reviewer subagents in parallel (security, UI/UX, data, architecture, QA, DevOps), choosing them based on which files changed. Each one reviews the diff against the conventions and lessons for its area. When a review finds a mistake, I add it as a new rule so it gets checked automatically from then on. The full flow is in [docs/AGENT-WORKFLOW.md](docs/AGENT-WORKFLOW.md). I didn't use it for this exercise because of the time limit.

## Any language and stack

For this exercise I used:

- **Language:** TypeScript.
- **Framework:** Next.js 16 with React 19, styled with Tailwind CSS and shadcn/ui.
- **CSV parsing and checks:** Papa Parse to read the file, Zod to check it.
- **Tests:** Vitest for the rules engine, Playwright for the browser tests.
- **Hosting:** Vercel. It also runs locally with Node.js 22 or later (`npm ci`, then `npm run dev`), in about 3 minutes.

More on how it is built is in the [README](README.md#how-it-is-built), and the reasons for each choice are in [DECISIONS.md](DECISIONS.md).

**Do you have a GitHub account, a personal website or an X account?**
- GitHub: [github.com/khaizerdn](https://github.com/khaizerdn)
- Website: _add if you have one_
- X: _add if you have one_
