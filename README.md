# RegulaGraph

**Build with regulatory context. Ship with audit-proof confidence.**

Built for **Atlassian Codegeist 2026** (*Apps for Specialized Industries* + *Best App with Atlassian MCP* + *Best Agents* + *Best Teamwork Graph Integration*).

RegulaGraph transforms Jira Cloud into a zero-egress, audit-ready **Regulatory Traceability, ISO 14971 FMEA Risk, Teamwork Graph Segregation-of-Duties (SoD), and FDA 21 CFR Part 11 Release Gate** platform for MedTech (IEC 62304 / ISO 13485), Automotive Functional Safety (ISO 26262), and FinTech (SOX 404 / EU DORA) engineering teams.

## Key Capabilities

1. **Interactive V-Model Traceability Graph & RTM**: Automatically classifies Jira issues (`CAPA`, `REQUIREMENT`, `HAZARD`, `DESIGN`, `MITIGATION`, `VERIFICATION`), visualizes directed links, flags orphan requirements and unmitigated hazards, and exports audit-ready CSV/HTML Design History File (DHF) packages.
2. **Real-Time Suspect-Link / Change-Drift Detection (`avi:jira:updated:issue`)**: Whenever an upstream Requirement, Design Spec, or Risk Control changes after its downstream Verification test passed, a Forge event trigger automatically flags the link as `SUSPECT` and records an immutable ledger event.
3. **ISO 14971 FMEA Risk Matrix & Zero-Egress AI Review (`@forge/llm`)**: Interactive 5×5 Severity × Occurrence heatmap, live `S × O × D = RPN` calculator, and native Atlassian-hosted Claude compliance auditing (`claude-sonnet-4-6`) with **zero external API keys and zero data egress** (`Runs on Atlassian` compliant), plus a deterministic ISO/IEC rule-engine fallback.
4. **Teamwork Graph Cross-Product Segregation of Duties (`requestTeamworkGraph`)**: Uses Atlassian Teamwork Graph curated GraphQL queries (`atlassianTeamsByUser`, `atlassianUserAssignedJiraWorkItems`, `atlassianUserPullRequests`) to detect SoD conflicts when the same actor authors a requirement/PR and verifies or signs off on it.
5. **21 CFR Part 11 SHA-256 Hash-Chained Audit Ledger (`@forge/kvs`)**: Cryptographically chains every electronic signature, FMEA update, suspect trigger, and waiver (`prevHash -> entryHash`) with 1-click full-chain tamper verification and built-in self-approval protection.
6. **Native Rovo Agent + Atlassian MCP Server (`rovo:mcp`) + Open-Source `SKILL.md`**: Exposes 6 compliance tools to **RegulaGraph Auditor** (`rovo:agent`) and external MCP clients (Claude Code, Cursor, Antigravity, Rovo Studio) via [`skills/regulagraph-compliance/SKILL.md`](./skills/regulagraph-compliance/SKILL.md).
7. **1-Click Regulatory Sandbox Demo**: Judges can click **Load Demo Sandbox** inside any empty Jira project to seed a complete 9-artifact *SmartMed Infusion Pump Firmware v2.4* dataset with live Jira links and intentional compliance blockers.

## Quick Local Development & Verification

```bash
# 1. Install dependencies
npm install
npm --prefix static/ui install

# 2. Run unit tests & TypeScript checks
npm test
npm run typecheck

# 3. Build Custom UI
npm run build:ui

# 4. Optional local standalone UI preview (no Jira needed)
npm --prefix static/ui run preview
```

## Deploying to Atlassian Cloud (Forge)

See [`docs/DEPLOY_GUIDE.md`](./docs/DEPLOY_GUIDE.md) for step-by-step instructions on registering, deploying, installing, and generating a shareable installation link for Codegeist 2026 judges.
