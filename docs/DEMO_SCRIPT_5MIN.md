# RegulaGraph — 4-Minute Codegeist 2026 Demo Video Script

> **Goal**: Under 5 minutes (target **3:50 – 4:20**). Crisp, confident, live product demo — show real working flows, zero fluff, hit every single judging criterion (20% Tech, 20% Design, 20% Impact, 20% Innovation, 20% Presentation).

---

### [0:00 – 0:30] The Hook & Industry Pain (Impact + Innovation)
- **Screen**: RegulaGraph Command Center on Jira Project `MED` (*SmartMed Infusion Pump Firmware v2.4*) showing `RELEASE GATE: BLOCKED (36/100)`.
- **Voiceover**:
  > "In regulated industries like medical devices, automotive safety, and banking, shipping software isn't just about merging code—it requires FDA 21 CFR Part 11, ISO 13485, and IEC 62304 proof. Teams already live in Jira, yet they still spend weeks before audits stitching Requirements Traceability Matrices in spreadsheets—and they can't send safety specs to external SaaS LLMs. Meet **RegulaGraph**: a 100% zero-egress, *Runs on Atlassian* compliance and release-gate engine powered by Forge LLMs, Rovo, Atlassian MCP, and Teamwork Graph."

### [0:30 – 1:15] 1-Click Sandbox + Interactive V-Model Traceability Graph & Drift Trigger (Design + Tech)
- **Screen**: Point to **Load Demo Sandbox** button & Industry Profile switcher (`MedTech / Automotive / FinTech`). Click **Traceability Graph & RTM** tab. Show the 5-column V-Model SVG graph (`CAPA → Requirements → Hazards → Design & Controls → Verification`).
- **Actions**:
  1. Point out the red-bordered orphan requirement (`MED-3`) and the dashed amber **SUSPECT DRIFT** edge (`MED-1 → MED-8`).
  2. Explain: *"When an engineer modifies an upstream requirement, our `avi:jira:updated:issue` Forge trigger automatically flags downstream verification tests as SUSPECT and logs it to the audit chain."*
  3. Click `MED-3` → click **Zero-Egress AI Review** → show the Atlassian-hosted `@forge/llm` Claude findings citing `IEC 62304 §5.2` and `FDA 21 CFR 820.30` (catching ambiguous wording `"quickly"` / `"appropriately"`).

### [1:15 – 2:00] ISO 14971 FMEA Risk Matrix & Inline Jira Issue Panel (Tech + Design)
- **Screen**: Click **FMEA Risk Matrix** tab.
- **Actions**:
  1. Show the live 5×5 Severity × Occurrence heatmap (`MED-4` RPN 30 ALARP, `MED-5` RPN 80 UNACCEPTABLE).
  2. Adjust S/O/D sliders, click **Save FMEA & Log to Ledger**, and note it persists to `@forge/kvs` and hashes the change into the 21 CFR Part 11 ledger.
  3. Briefly open Jira Issue `MED-5` to show the **RegulaGraph Trace & Risk** Issue Panel right inside the engineer's daily issue view.

### [2:00 – 2:40] Teamwork Graph Segregation of Duties (Bonus: Teamwork Graph)
- **Screen**: Click **Teamwork Graph & SoD** tab.
- **Voiceover & Actions**:
  > "Regulated standards strictly forbid authors from verifying or signing off their own safety changes. RegulaGraph queries Atlassian **Teamwork Graph** via `requestTeamworkGraph()` across `atlassianTeamsByUser`, `atlassianUserAssignedJiraWorkItems`, and `atlassianUserPullRequests`—catching cross-product Segregation of Duties conflicts right here: Alex Rivera owns `MED-1`, authored PR #418, AND is assigned to verify `MED-8`."

### [2:40 – 3:15] 21 CFR Part 11 SHA-256 Ledger & Audit Export (Tech + Impact)
- **Screen**: Click **21 CFR Part 11 Ledger** tab.
- **Actions**:
  1. Click **Re-Verify Full SHA-256 Chain** → show `VERIFIED INTACT` + cryptographic Head Hash.
  2. Submit an independent `QA_LEAD` electronic signature (`APPROVED`) → watch `#3` append with chained `prevHash → entryHash`.
  3. Click **Export DHF** in the header to show the instant audit-ready HTML Design History File + CSV RTM export.

### [3:15 – 4:00] Atlassian MCP (`rovo:mcp`), Open-Source `SKILL.md` & Rovo Agent (Bonus: MCP + Agents)
- **Screen**: Click **MCP & Rovo Agent Hub** tab (and optionally open Rovo Chat with **RegulaGraph Auditor**).
- **Voiceover & Actions**:
  > "Compliance shouldn't wait until release day. RegulaGraph exposes all 6 regulatory tools via **`rovo:mcp`** and ships an open-source **`SKILL.md`** so AI coding agents like Claude Code, Cursor, or Rovo Studio can run `get-release-readiness` and `check-sod-teamwork-graph` *before* merging a pull request."
  - Click **Invoke** on `get-release-readiness` in the live MCP Playground to show structured JSON returning the gate status, blockers, and SHA-256 head hash.
- **Closing line**:
  > "Zero external servers. Zero data egress. Full Teamwork Graph, Forge LLM, Rovo, and MCP integration. That's **RegulaGraph**—build with regulatory context, ship with audit-proof confidence."
