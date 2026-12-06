# RegulaGraph — Architecture & Codegeist 2026 Blueprint

> **Build with regulatory context. Ship with audit-proof confidence.**

## 1. Competition Positioning (Codegeist 2026)

- **Main Track**: **Apps for Specialized Industries** (MedTech / Biotech / Automotive / Aerospace / FinTech regulated engineering under FDA 21 CFR Part 11 & 820, ISO 13485, IEC 62304, ISO 14971, ISO 26262, SOX/DORA).
- **Bonus Prize Eligibility**:
  1. **Best App with Atlassian MCP**: Exposes 6 compliance & release-gate tools via `rovo:mcp` + ships open-source [`skills/regulagraph-compliance/SKILL.md`](../skills/regulagraph-compliance/SKILL.md).
  2. **Best Agents**: Native `rovo:agent` (*RegulaGraph Compliance Auditor*) wired to all 6 compliance actions.
  3. **Best Teamwork Graph Integration**: Uses `api.asUser().requestTeamworkGraph()` curated queries (`atlassianUserAssignedJiraWorkItems`, `atlassianUserPullRequests`, `atlassianTeamsByUser`) to enforce cross-product **Segregation of Duties (SoD)** and map team ownership coverage.
- **Zero-Egress `Runs on Atlassian` Architecture**: Uses Atlassian-hosted `@forge/llm` (`claude-sonnet-4-6`), `@forge/kvs`, Jira REST API v3, and Teamwork Graph API — **no external servers, no third-party API keys, zero data egress**.

---

## 2. System Architecture

```mermaid
flowchart TB
    subgraph AtlassianCloud["Atlassian Cloud (100% Runs on Atlassian — Zero Egress)"]
        JiraUI["Jira Project Page (Command Center)\n& Jira Issue Panel (Custom UI React)"]
        RovoAgent["Rovo Agent\n(RegulaGraph Compliance Auditor)"]
        RovoMCP["Atlassian MCP Server\n(rovo:mcp — 6 Managed Tools)"]
        Trigger["Jira Event Trigger\n(avi:jira:updated:issue)"]

        subgraph Backend["Forge Serverless Backend (nodejs24.x / arm64)"]
            Resolver["Custom UI Resolver"]
            Actions["Rovo & MCP Action Handlers"]
            TraceEngine["Deterministic Traceability &\nSuspect-Link Drift Engine"]
            FMEAEngine["ISO 14971 FMEA Risk &\nRelease Gate Engine"]
            SoDEngine["Teamwork Graph SoD Engine\n(requestTeamworkGraph)"]
            Ledger["21 CFR Part 11 SHA-256\nHash-Chained Audit Ledger"]
            AIEngine["Zero-Egress AI Reviewer\n(@forge/llm + Deterministic Fallback)"]
        end

        KVS[("@forge/kvs\nFMEA, Config, Suspects, Ledger")]
        JiraAPI["Jira REST API v3"]
        TWG["Teamwork Graph GraphQL API"]
        ForgeLLM["Atlassian Forge LLMs"]
    end

    ExtAgent["External AI Agents\n(Claude Code / Cursor / Antigravity\nwith SKILL.md)"]

    ExtAgent -->|"MCP + SKILL.md"| RovoMCP
    JiraUI --> Resolver
    RovoAgent --> Actions
    RovoMCP --> Actions
    Trigger --> TraceEngine

    Resolver --> TraceEngine & FMEAEngine & SoDEngine & Ledger & AIEngine
    Actions --> TraceEngine & FMEAEngine & SoDEngine & Ledger & AIEngine

    TraceEngine --> JiraAPI & KVS
    FMEAEngine --> KVS
    SoDEngine --> TWG & JiraAPI
    Ledger --> KVS
    AIEngine --> ForgeLLM
```

---

## 3. Core Algorithms & Technical Depth

1. **Directed Regulatory Traceability Graph**:
   - Classifies Jira issues into regulated V-Model artifact types (`REQUIREMENT`, `HAZARD`, `MITIGATION`, `DESIGN`, `VERIFICATION`, `CAPA`) via structured labels, issue prefixes, or stored overrides.
   - Builds an adjacency graph from live Jira `issuelinks` and computes:
     - **Orphan Requirements**: Requirements missing downstream `VERIFICATION` or `DESIGN` links.
     - **Unmitigated Hazards**: Hazards with RPN ≥ threshold lacking a `MITIGATION` link or with unverified mitigations.
     - **Suspect / Drifted Links**: Detected both proactively (`requirement.updated > verification.updated`) and reactively via the `avi:jira:updated:issue` Forge Trigger.
     - **Cycle Detection**: Flags circular dependency chains in traceability links.
2. **ISO 14971 FMEA & Release Gate Engine**:
   - Computes `RPN = Severity (1–5) × Occurrence (1–5) × Detection (1–5)` (range 1–125).
   - Evaluates configurable industry profiles (`MEDTECH_IEC62304`, `AUTOMOTIVE_ISO26262`, `FINTECH_SOX`) producing a deterministic `0–100` Readiness Score and hard gate decision (`PASS`, `CONDITIONAL`, `BLOCKED`).
3. **Teamwork Graph Segregation of Duties (SoD) Engine**:
   - Queries Atlassian Teamwork Graph via `api.asUser().requestTeamworkGraph()` for assigned work items, pull requests, and team memberships.
   - Flags SoD conflicts when the same actor authors/owns a safety-critical requirement or code PR AND executes its verification test or release approval.
   - Gracefully enriches with Jira author/assignee/reporter context when Teamwork Graph preview edges are sparse in a fresh sandbox.
4. **21 CFR Part 11 Tamper-Evident Hash Chain**:
   - Every electronic signature, release gate decision, suspect-link drift event, and FMEA modification is appended to `@forge/kvs` with `entryHash = SHA-256(prevHash | seq | timestamp | actor | action | canonicalPayload)`.
   - Provides cryptographic chain verification proving immutability for FDA/ISO auditors.
5. **1-Click Regulatory Sandbox Seeder**:
   - Judges can click **Load Demo Dataset** on an empty Jira project to create a complete 9-issue *SmartMed Infusion Pump v2.4* dataset with live Jira issue links and intentional compliance gaps ready to inspect, fix, e-sign, and export.
