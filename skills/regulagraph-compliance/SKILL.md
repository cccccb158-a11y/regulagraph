---
name: regulagraph-compliance
description: Run regulatory release-readiness gates, requirements traceability checks, ISO 14971 FMEA risk reviews, Teamwork Graph Segregation-of-Duties (SoD) verification, and 21 CFR Part 11 cryptographic attestations via the RegulaGraph Atlassian MCP server before merging or releasing regulated engineering changes.
---

# RegulaGraph Compliance & Release Gate Skill

Use this skill whenever an engineer, QA lead, or autonomous coding agent works on a regulated product (MedTech IEC 62304 / ISO 13485, Automotive ISO 26262, Aerospace DO-178C, or FinTech SOX/DORA) tracked in Jira and needs to verify compliance **before opening a PR, merging code, or cutting a release**.

## Prerequisites

Connect your MCP-compatible agent (Rovo Studio, Claude Code, Cursor, Antigravity, or custom MCP host) to the Atlassian MCP server where **RegulaGraph** (`rovo:mcp`) is installed.

## Available MCP Tools (Exposed via `rovo:mcp`)

1. **`get-release-readiness`** (`projectKey`, optional `profile`)
   - Evaluates the full project release gate (`PASS`, `CONDITIONAL`, or `BLOCKED`), readiness score (0–100), traceability coverage, orphan requirements, unmitigated high-RPN hazards, suspect links, and SoD blockers.
2. **`audit-issue-traceability`** (`issueKey`)
   - Inspects a single Jira issue's V-Model role (`REQUIREMENT`, `HAZARD`, `MITIGATION`, `DESIGN`, `VERIFICATION`, `CAPA`), upstream/downstream links, suspect/drifted tests, and compliance recommendations.
3. **`analyze-fmea-risk`** (`projectKey`, optional `issueKey`)
   - Runs ISO 14971 FMEA risk evaluation (Severity × Occurrence × Detection = RPN) and zero-egress AI hazard gap review via native Atlassian Forge LLMs.
4. **`check-sod-teamwork-graph`** (`projectKey`)
   - Queries Atlassian Teamwork Graph (`atlassianUserAssignedJiraWorkItems`, `atlassianUserPullRequests`, `atlassianTeamsByUser`) to detect Segregation of Duties (SoD) conflicts across Jira issues, code PRs, and team ownership.
5. **`record-compliance-attestation`** (`projectKey`, `issueKey`, `role`, `decision`, `rationale`)
   - Appends a SHA-256 hash-chained 21 CFR Part 11 electronic attestation to the immutable Forge KVS audit ledger (automatically enforces SoD guards).
6. **`verify-audit-ledger`** (`projectKey`)
   - Re-computes the entire SHA-256 hash chain for the project and verifies cryptographic integrity for FDA/ISO auditors.
7. **`publish-dhf-confluence`** (`projectKey`, optional `spaceId`)
   - Compiles the live Release Gate, RTM, ISO 14971 FMEA Register, Teamwork Graph SoD report, and SHA-256 chain proof into a formal Design History File (DHF) page in Confluence.

## Recommended Pre-Merge / Pre-Release Agent Workflow

1. **Before modifying a requirement or safety-critical module**:
   - Call `audit-issue-traceability` on the target Jira `issueKey` to see every downstream verification test and hazard that will become suspect if you change this requirement.
2. **Before approving a PR or release candidate**:
   - Call `get-release-readiness` for the `projectKey`.
   - Call `check-sod-teamwork-graph` to confirm the reviewer/approver did not author the underlying requirement or linked pull request.
   - Call `analyze-fmea-risk` to confirm zero unmitigated unacceptable hazards (`RPN >= 45`).
3. **Final Sign-Off & Audit Trail**:
   - If the gate is `PASS`, call `record-compliance-attestation` with the reviewer's role (`QA_LEAD`, `REGULATORY_AFFAIRS`, or `ENGINEERING_LEAD`) and rationale.
   - Call `verify-audit-ledger` to include the latest cryptographic chain head hash in the release notes / Design History File (DHF).
