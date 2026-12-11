# RegulaGraph

**Build with regulatory context. Ship with audit-proof confidence.**

Built for **Atlassian Codegeist 2026** (*Apps for Specialized Industries* + *Best App with Atlassian MCP* + *Best Apps with Teamwork Graph Integration*).  
**100% `Runs on Atlassian` Certified Eligible · Zero External Data Egress**

- **Demo Video (YouTube, 1080p)**: [Watch RegulaGraph Codegeist 2026 Demo](https://youtu.be/WmhZrXvOUAc)
- **Install on Jira + Confluence (1-Click Sharing Link)**: [Install RegulaGraph](https://developer.atlassian.com/console/install/305ebd86-09f0-413d-b114-5bddd0418f80?signature=AYABeCelfQqhTk07BIGxpvEuUJAAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB2Mfyx1IA25ORSevkDjMJLQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDHYmdpPJ8nvcB80csgIBEIA7oXkVh0HwnoOQUwzseeToTnvF8EQ074IOSBbtK4WtD1kqQu9TAlScUxybk8zEEvhaQHgFVwihiisqXqMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgG6zc9g6WhVD8puLjgHP5WqAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMh7rL2YvOs09lAfpdAgEQgDvBix8PSDQnjbFwCQX2414oxDXwpynkLaZRWiXdq3tjDf2NVfBnmD3QcqvsPPQfhU4j2o2sJ98imwYv8QAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAQTPTp7dVkmcUl9lJQqFR6EAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxeGZJgsn%2BjB%2FmvwKYCARCAO%2FwFdWwwyvwPo9xfGq8ElH4c4u7J4EogceV8vojH9bMAFwX9GsC0RPIPi%2FMLD5YKx4DlqqpQZ1GFVaxCAgAAAAAMAAAQAAAAAAAAAAAAAAAAANFgIasuHkvlqlt6PKHPo0v%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLXxkndF6x0R6tdrvhLvRDvv3KqONYEJ%2BNNqmO%2FWbBv%2BNeB774HjHNmfLvZsKajUK6VyHf03yr224a87%2FVPSyHP0CY%3D&product=confluence&product=jira)
- **Open-Source MCP Skill**: [`skills/regulagraph-compliance/SKILL.md`](./skills/regulagraph-compliance/SKILL.md)
- **Privacy Policy**: [`PRIVACY.md`](./PRIVACY.md)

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
