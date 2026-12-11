# RegulaGraph Privacy Policy

**Effective Date:** December 2026  
**Vendor:** RegulaGraph Studio  
**Repository & Support:** https://github.com/cccccb158-a11y/regulagraph

## 1. Zero-Egress Architecture (`Runs on Atlassian`)
RegulaGraph runs **100% natively on Atlassian Forge** infrastructure. RegulaGraph does **not** operate external backend servers, does **not** transmit Jira, Confluence, or Teamwork Graph customer data outside Atlassian Cloud, and does **not** send customer data to external third-party LLM endpoints.

## 2. Data Stored & Processed
- **Atlassian Forge Hosted Storage (`@forge/kvs`)**: Stores per-project compliance profile selections, ISO 14971 FMEA risk assessments, suspect-link alerts, artifact classifications, and SHA-256 hash-chained 21 CFR Part 11 audit ledger records strictly within the customer's Atlassian Cloud tenancy.
- **Atlassian Product APIs**: Reads/writes Jira issues and links, queries Teamwork Graph curated fields on behalf of the invoking user (`asUser()`), and optionally publishes Design History File (DHF) pages to Confluence when explicitly triggered by a user.
- **Atlassian Forge LLMs (`@forge/llm`)**: Optional AI compliance reviews execute exclusively through Atlassian-hosted Forge LLM endpoints within Atlassian's trust boundary.

## 3. Data Retention & Deletion
All app data resides inside Atlassian Forge KVS storage and is automatically governed by Atlassian Cloud's data residency, retention, and app-uninstallation deletion lifecycle.

## 4. Contact
For privacy or security inquiries, open an issue at https://github.com/cccccb158-a11y/regulagraph/issues or contact `cccccb158@gmail.com`.
