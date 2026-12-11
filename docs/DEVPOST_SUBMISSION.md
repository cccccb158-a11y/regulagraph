# Codegeist 2026 — Devpost Submission Copy (Ready to Paste)

- **Project Name**: `RegulaGraph`
- **Tagline**: `Context-aware regulatory traceability, ISO 14971 FMEA risk, Teamwork Graph SoD & 21 CFR Part 11 release gate — 100% Runs on Atlassian.`
- **Public GitHub Repository**: `https://github.com/cccccb158-a11y/regulagraph`
- **Demo Video (YouTube, 4:36, 1080p)**: `https://youtu.be/WmhZrXvOUAc`
- **Open-Source MCP Agent Skill (`SKILL.md`)**: `https://github.com/cccccb158-a11y/regulagraph/blob/main/skills/regulagraph-compliance/SKILL.md`
- **Live Atlassian Forge Installation Link (Jira + Confluence)**:
  `https://developer.atlassian.com/console/install/305ebd86-09f0-413d-b114-5bddd0418f80?signature=AYABeCelfQqhTk07BIGxpvEuUJAAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB2Mfyx1IA25ORSevkDjMJLQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDHYmdpPJ8nvcB80csgIBEIA7oXkVh0HwnoOQUwzseeToTnvF8EQ074IOSBbtK4WtD1kqQu9TAlScUxybk8zEEvhaQHgFVwihiisqXqMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgG6zc9g6WhVD8puLjgHP5WqAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMh7rL2YvOs09lAfpdAgEQgDvBix8PSDQnjbFwCQX2414oxDXwpynkLaZRWiXdq3tjDf2NVfBnmD3QcqvsPPQfhU4j2o2sJ98imwYv8QAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAQTPTp7dVkmcUl9lJQqFR6EAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxeGZJgsn%2BjB%2FmvwKYCARCAO%2FwFdWwwyvwPo9xfGq8ElH4c4u7J4EogceV8vojH9bMAFwX9GsC0RPIPi%2FMLD5YKx4DlqqpQZ1GFVaxCAgAAAAAMAAAQAAAAAAAAAAAAAAAAANFgIasuHkvlqlt6PKHPo0v%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLXxkndF6x0R6tdrvhLvRDvv3KqONYEJ%2BNNqmO%2FWbBv%2BNeB774HjHNmfLvZsKajUK6VyHf03yr224a87%2FVPSyHP0CY%3D&product=confluence&product=jira`
- **Main Track**: `Apps for Specialized Industries`
- **Bonus Categories to Select**:
  - `Best App with Atlassian MCP`
  - `Best Apps with Teamwork Graph Integration`

---

## Inspiration

Engineering teams in regulated industries—medical devices (**FDA 21 CFR 820 & Part 11, ISO 13485, IEC 62304, ISO 14971**), automotive functional safety (**ISO 26262 / ASPICE**), and banking (**SOX 404 / EU DORA**)—already track requirements, hazards, design controls, CAPAs, and verification protocols in Jira.

Yet before every release or regulatory audit, QA engineers still freeze engineering for weeks to manually assemble **Requirements Traceability Matrices (RTM)** in spreadsheets, hunt for stale tests after requirement edits, verify **Segregation of Duties (SoD)** across code authors and QA approvers, and prove audit logs were never altered. Worse, regulated teams **cannot send proprietary safety specs to external third-party LLM SaaS tools** due to strict data-residency rules.

We built **RegulaGraph** to deliver Codegeist 2026's exact promise: **Build with regulatory context. Ship with audit-proof confidence.**

## What it does

RegulaGraph runs **100% natively on Atlassian Forge (`Runs on Atlassian`, zero external data egress, zero third-party API keys)** and provides 6 integrated compliance capabilities:

1. **Multi-Industry Release Gate Command Center (`jira:projectPage`)**: Computes a deterministic `0–100` Readiness Score and hard Gate Verdict (`PASS` / `CONDITIONAL` / `BLOCKED`) configurable across **MedTech (IEC 62304)**, **Automotive (ISO 26262)**, and **FinTech (SOX 404 / DORA)**.
2. **Interactive V-Model Traceability Graph & RTM + Real-Time Drift Trigger**: Classifies Jira issues (`CAPA → REQUIREMENT → HAZARD → DESIGN / MITIGATION → VERIFICATION`), renders an interactive directed SVG traceability graph, detects orphan requirements and unmitigated hazards, and runs a real-time `avi:jira:updated:issue` Forge Trigger that auto-flags downstream verification tests as **`SUSPECT`** whenever an upstream requirement changes.
3. **ISO 14971 FMEA Risk Matrix & Zero-Egress AI Reviewer (`@forge/llm`)**: Interactive 5×5 Severity × Occurrence heatmap and editable `S × O × D = RPN` calculator paired with Atlassian-hosted Claude (`claude-sonnet-4-6`) via `@forge/llm` (with a built-in deterministic ISO/IEC rule-engine fallback) for clause-cited gap analysis directly inside Jira.
4. **Teamwork Graph Segregation of Duties (`requestTeamworkGraph`)**: Queries Atlassian Teamwork Graph curated GraphQL fields (`atlassianTeamsByUser`, `atlassianUserAssignedJiraWorkItems`, `atlassianUserPullRequests`) to catch cross-product SoD violations (e.g., when an engineer assigned to a Requirement or linked Pull Request also owns its Verification Test or tries to sign off compliance approval).
5. **FDA 21 CFR Part 11 Cryptographic SHA-256 Audit Ledger (`@forge/kvs`) + Native Jira & Confluence Sync**: Hash-chains every electronic signature, FMEA update, auto-remediation, suspect drift trigger, and waiver (`prevHash → entryHash`) with 1-click full-chain integrity verification, SoD self-approval guards, automatic tamper-evident Jira issue comment stamping, **1-click Confluence DHF Page Publishing**, and downloadable HTML/CSV audit exports.
6. **1-Click AI Auto-Remediation Closed Loop**: Right from any Hard Release Blocker card, engineers can click **AI Draft & Link Mitigation** (for unmitigated hazards) or **AI Create & Link Test** (for orphan requirements) to create real linked Jira artifacts via `@forge/llm` + Jira REST API v3 and watch the Release Gate climb from `BLOCKED` to `PASS` live.
7. **Rovo Agent (`rovo:agent`) + Atlassian MCP Server (`rovo:mcp`) + Open-Source `SKILL.md`**: Exposes 7 typed regulatory tools (`get-release-readiness`, `audit-issue-traceability`, `analyze-fmea-risk`, `check-sod-teamwork-graph`, `record-compliance-attestation`, `verify-audit-ledger`, `publish-dhf-confluence`) to **RegulaGraph Auditor** in Rovo and to external coding agents (Claude Code, Cursor, Antigravity) using our bundled open-source [`skills/regulagraph-compliance/SKILL.md`](../skills/regulagraph-compliance/SKILL.md).

## How we built it

- **Platform**: Atlassian Forge (`nodejs24.x`, `arm64`), `@forge/api`, `@forge/kvs`, `@forge/llm`, `@forge/resolver`, `@forge/bridge`.
- **AI & Ecosystem Modules**: `llm`, `rovo:agent`, `rovo:skill`, `rovo:mcp`, 6 typed `action` modules, `jira:projectPage`, `jira:issuePanel`, and `trigger` (`avi:jira:updated:issue`).
- **Frontend**: Unified React 19 + TypeScript + Vite Custom UI bundle with interactive SVG directed graph rendering, 5×5 FMEA heatmap, live MCP playground, and 1-click **Load Demo Sandbox** seeder so judges can populate a realistic 9-issue *SmartMed Infusion Pump Firmware v2.4* project in 5 seconds.
- **Verification**: Full deterministic domain engine unit test suite (Vitest), zero-error Forge manifest validation across all processors, and browser end-to-end QA.

## Challenges we ran into

- Designing a strict **zero-egress** AI compliance architecture that still delivers rich, clause-cited audits even if a judge's sandbox site hasn't enabled `@forge/llm` credits yet—solved by pairing `@forge/llm` with our deterministic IEC 62304 / ISO 14971 rule engine.
- Making Teamwork Graph Segregation-of-Duties checks genuinely reliable across brand-new hackathon sandboxes where external PR edges may be sparse—solved by combining live curated `requestTeamworkGraph()` queries with transparent Jira ownership & cryptographic ledger fallbacks.
- Avoiding empty-state friction for judges—solved by building an automated Jira issue + issue-link + FMEA + suspect-drift sandbox seeder right in the header.

## Built With

`atlassian-forge` · `jira-cloud` · `rovo-agent` · `atlassian-mcp` · `teamwork-graph` · `forge-llm` · `forge-kvs` · `typescript` · `react` · `vite` · `vitest`

## Testing Instructions for Judges

1. Click our **Forge Installation Link** and install **RegulaGraph** onto any Jira Cloud site.
2. Open any Jira project (empty or existing) and select **RegulaGraph Compliance** in the left sidebar.
3. Click **Load Demo Sandbox** in the top bar to automatically seed 9 linked Medical Device issues (*SmartMed Infusion Pump v2.4*), FMEA risk scores, a suspect drift alert, and the genesis SHA-256 ledger entry.
4. Explore all 6 tabs (Release Gate → Traceability Graph → FMEA Matrix → Teamwork Graph SoD → 21 CFR Part 11 Ledger → MCP & Rovo Hub), click any seeded issue to view the **RegulaGraph Trace & Risk** Issue Panel, and try **RegulaGraph Auditor** in Rovo or the live MCP Playground!
