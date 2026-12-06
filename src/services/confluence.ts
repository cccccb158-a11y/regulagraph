import api, { route } from '@forge/api';
import { ReleaseGateReport } from '../types';

export interface ConfluenceSpaceSummary {
  id: string;
  key: string;
  name: string;
  type?: string;
}

export interface ConfluencePublishResult {
  published: boolean;
  pageId?: string;
  spaceId?: string;
  spaceKey?: string;
  title: string;
  webUrl?: string;
  message: string;
}

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildConfluenceDhfStorageHtml(report: ReleaseGateReport): string {
  const statusColor =
    report.status === 'PASS' ? 'Green' : report.status === 'CONDITIONAL' ? 'Yellow' : 'Red';

  const blockersRows = [...report.blockers, ...report.warnings]
    .map(
      (b) =>
        `<tr><td><strong>${escapeXml(b.severity)}</strong></td><td>${escapeXml(b.category)}</td><td>${escapeXml(b.title)}</td><td>${escapeXml(b.detail)}</td></tr>`
    )
    .join('');

  const rtmRows = report.traceability.nodes
    .map(
      (n) =>
        `<tr><td><code>${escapeXml(n.key)}</code></td><td>${escapeXml(n.artifactType)}</td><td>${escapeXml(n.summary)}</td><td>${escapeXml(n.status)}</td><td>${escapeXml(n.upstreamKeys.join(', ') || '—')} &rarr; ${escapeXml(n.downstreamKeys.join(', ') || '—')}</td><td>${escapeXml(n.gapReasons.join('; ') || 'Compliant')}</td></tr>`
    )
    .join('');

  const fmeaRows = report.fmeaRecords
    .map(
      (f) =>
        `<tr><td><code>${escapeXml(f.issueKey)}</code></td><td>${f.severity} &times; ${f.occurrence} &times; ${f.detection}</td><td><strong>${f.rpn}</strong></td><td>${escapeXml(f.riskLevel)}</td><td>${escapeXml(f.hazardCause)} &mdash; ${escapeXml(f.clinicalOrSafetyEffect)}</td></tr>`
    )
    .join('');

  const ledgerRows = report.recentLedger
    .slice(0, 15)
    .map(
      (e) =>
        `<tr><td>#${e.seq}</td><td><code>${escapeXml(e.id)}</code></td><td>${escapeXml(e.timestamp)}</td><td>${escapeXml(e.actorName)} (${escapeXml(e.role)})</td><td>${escapeXml(e.decision)}</td><td><code>${escapeXml(e.entryHash.slice(0, 20))}...</code></td></tr>`
    )
    .join('');

  return `
<ac:structured-macro ac:name="info">
  <ac:rich-text-body>
    <p><strong>RegulaGraph Automated Design History File (DHF) &amp; Release Gate Snapshot</strong></p>
    <p>
      <strong>Project:</strong> ${escapeXml(report.projectKey)} |
      <strong>Profile:</strong> ${escapeXml(report.profile.name)} |
      <strong>Gate Status:</strong>
      <ac:structured-macro ac:name="status">
        <ac:parameter ac:name="colour">${statusColor}</ac:parameter>
        <ac:parameter ac:name="title">${escapeXml(report.status)} (${report.score}/100)</ac:parameter>
      </ac:structured-macro>
    </p>
    <p>
      <strong>21 CFR Part 11 Chain Integrity:</strong> ${report.ledgerVerification.valid ? 'VERIFIED INTACT' : 'TAMPER DETECTED'} |
      <strong>SHA-256 Head Hash:</strong> <code>${escapeXml(report.ledgerVerification.headHash)}</code>
    </p>
    <p><strong>Evaluated At:</strong> ${escapeXml(report.evaluatedAt)} | <strong>Data Residency:</strong> 100% Runs on Atlassian (Zero External Egress)</p>
  </ac:rich-text-body>
</ac:structured-macro>

<h2>1. Release Gate Findings (${report.blockers.length} Blockers, ${report.warnings.length} Warnings)</h2>
<table>
  <thead><tr><th>Severity</th><th>Category</th><th>Finding</th><th>Details</th></tr></thead>
  <tbody>
    ${blockersRows || '<tr><td colspan="4">Zero blockers or warnings. Release gate cleared.</td></tr>'}
  </tbody>
</table>

<h2>2. Bi-Directional Requirements Traceability Matrix (${report.traceability.nodes.length} Artifacts · ${report.traceability.coveragePercent}% Traced)</h2>
<table>
  <thead><tr><th>Jira Key</th><th>V-Model Role</th><th>Summary</th><th>Status</th><th>Traceability (Up &rarr; Down)</th><th>Compliance Status</th></tr></thead>
  <tbody>
    ${rtmRows || '<tr><td colspan="6">No artifacts found.</td></tr>'}
  </tbody>
</table>

<h2>3. ISO 14971 FMEA Risk Register (${report.fmeaRecords.length} Scored Hazards)</h2>
<table>
  <thead><tr><th>Hazard Key</th><th>S &times; O &times; D</th><th>RPN</th><th>Risk Band</th><th>Failure Mode &amp; Safety Effect</th></tr></thead>
  <tbody>
    ${fmeaRows || '<tr><td colspan="5">No FMEA scores recorded yet.</td></tr>'}
  </tbody>
</table>

<h2>4. Atlassian Teamwork Graph Segregation of Duties (SoD)</h2>
<p>${escapeXml(report.sod.teamworkGraphNote)} | <strong>Conflicts Detected:</strong> ${report.sod.conflicts.length} | <strong>Teams Mapped:</strong> ${escapeXml(report.sod.distinctTeamsCovered.join(', ') || 'None')}</p>

<h2>5. FDA 21 CFR Part 11 Cryptographic Audit Ledger</h2>
<table>
  <thead><tr><th>Seq</th><th>Attestation ID</th><th>Timestamp (UTC)</th><th>Actor &amp; Role</th><th>Decision</th><th>SHA-256 Hash</th></tr></thead>
  <tbody>
    ${ledgerRows || '<tr><td colspan="6">No attestations recorded yet.</td></tr>'}
  </tbody>
</table>
`.trim();
}

export async function listConfluenceSpaces(): Promise<ConfluenceSpaceSummary[]> {
  try {
    const res = await api
      .asUser()
      .requestConfluence(route`/wiki/api/v2/spaces?limit=25&status=current`);
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data.results) ? data.results : [];
    return results.map((s: any) => ({
      id: String(s.id),
      key: String(s.key || s.id),
      name: String(s.name || s.key || 'Space'),
      type: s.type ? String(s.type) : undefined,
    }));
  } catch {
    return [];
  }
}

export async function publishDhfPageToConfluence(
  report: ReleaseGateReport,
  requestedSpaceId?: string
): Promise<ConfluencePublishResult> {
  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const title = `[RegulaGraph DHF] ${report.projectKey} Release Gate (${report.status} ${report.score}/100) — ${stamp}`;

  const spaces = await listConfluenceSpaces();
  const targetSpace = requestedSpaceId
    ? spaces.find((s) => s.id === requestedSpaceId || s.key === requestedSpaceId)
    : spaces.find((s) => s.key.toUpperCase() === report.projectKey.toUpperCase()) ||
      spaces.find((s) => s.type === 'global') ||
      spaces[0];

  if (!targetSpace) {
    return {
      published: false,
      title,
      message:
        'No accessible Confluence Space found on this site. Ensure Confluence is enabled and RegulaGraph has Confluence permissions, or use Export DHF (HTML).',
    };
  }

  const bodyHtml = buildConfluenceDhfStorageHtml(report);
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      spaceId: targetSpace.id,
      status: 'current',
      title,
      body: {
        representation: 'storage',
        value: bodyHtml,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return {
      published: false,
      title,
      spaceId: targetSpace.id,
      spaceKey: targetSpace.key,
      message: `Confluence API returned HTTP ${res.status}: ${errText.slice(0, 200)}`,
    };
  }

  const page = await res.json();
  const webui = page?._links?.webui;
  const base = page?._links?.base;
  const webUrl = webui && base ? `${base}${webui}` : webui ? `/wiki${webui}` : undefined;

  return {
    published: true,
    pageId: String(page.id),
    spaceId: targetSpace.id,
    spaceKey: targetSpace.key,
    title: String(page.title || title),
    webUrl,
    message: `Published audit-ready DHF page "${title}" to Confluence space ${targetSpace.name} (${targetSpace.key}).`,
  };
}
