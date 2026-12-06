import { ReleaseGateReport } from '../types';

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportRtmCsv(report: ReleaseGateReport) {
  const headers = [
    'Issue Key',
    'Artifact Type',
    'Summary',
    'Status',
    'Owner',
    'Upstream Keys',
    'Downstream Keys',
    'FMEA RPN',
    'Suspect Drift',
    'Compliance Gaps',
  ];
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = report.traceability.nodes.map((n) => [
    n.key,
    n.artifactType,
    n.summary,
    n.status,
    n.assigneeName,
    n.upstreamKeys.join('; '),
    n.downstreamKeys.join('; '),
    n.fmea ? `${n.fmea.rpn} (${n.fmea.riskLevel})` : '—',
    n.hasSuspectLinks ? 'YES' : 'NO',
    n.gapReasons.join(' | ') || 'None',
  ]);
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  triggerDownload(`RegulaGraph-RTM-${report.projectKey}.csv`, csv, 'text/csv;charset=utf-8');
}

export function exportDhfHtmlReport(report: ReleaseGateReport) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>RegulaGraph Audit DHF Snapshot — ${report.projectKey}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; max-width: 1020px; margin: 32px auto; padding: 0 20px; line-height: 1.5; }
  h1, h2 { border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; }
  .stamp { display: inline-block; padding: 4px 12px; border-radius: 6px; font-weight: 700; background: ${report.status === 'PASS' ? '#dcfce7;color:#166534' : report.status === 'CONDITIONAL' ? '#fef3c7;color:#92400e' : '#fee2e2;color:#991b1b'}; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0 24px; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; }
  code { font-family: ui-monospace, Menlo, monospace; font-size: 12px; background: #f1f5f9; padding: 2px 5px; border-radius: 4px; }
</style>
</head>
<body>
  <h1>RegulaGraph Regulatory Release &amp; DHF Audit Package — ${report.projectKey}</h1>
  <p><strong>Standard Profile:</strong> ${report.profile.name}<br/>
     <strong>Evaluated At:</strong> ${report.evaluatedAt}<br/>
     <strong>Release Gate:</strong> <span class="stamp">${report.status} (Score ${report.score}/100)</span><br/>
     <strong>21 CFR Part 11 Ledger Integrity:</strong> ${report.ledgerVerification.valid ? 'VERIFIED INTACT' : 'TAMPER DETECTED'} — Head SHA-256: <code>${report.ledgerVerification.headHash}</code></p>

  <h2>1. Hard Blockers (${report.blockers.length}) &amp; Warnings (${report.warnings.length})</h2>
  <ul>
    ${[...report.blockers, ...report.warnings]
      .map((b) => `<li><strong>[${b.severity}] ${b.title}</strong>: ${b.detail}</li>`)
      .join('') || '<li>Zero blockers or warnings. Ready for regulated release.</li>'}
  </ul>

  <h2>2. Requirements Traceability Matrix (${report.traceability.nodes.length} Artifacts)</h2>
  <table>
    <thead><tr><th>Key</th><th>Type</th><th>Summary</th><th>Status</th><th>Links (Up → Down)</th><th>Gaps</th></tr></thead>
    <tbody>
      ${report.traceability.nodes
        .map(
          (n) =>
            `<tr><td><code>${n.key}</code></td><td>${n.artifactType}</td><td>${n.summary}</td><td>${n.status}</td><td>${n.upstreamKeys.join(', ') || '—'} → ${n.downstreamKeys.join(', ') || '—'}</td><td>${n.gapReasons.join('; ') || 'Compliant'}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>

  <h2>3. ISO 14971 FMEA Risk Register (${report.fmeaRecords.length} Scored Hazards)</h2>
  <table>
    <thead><tr><th>Issue</th><th>S / O / D</th><th>RPN</th><th>Band</th><th>Cause &amp; Safety Effect</th></tr></thead>
    <tbody>
      ${report.fmeaRecords
        .map(
          (f) =>
            `<tr><td><code>${f.issueKey}</code></td><td>${f.severity} × ${f.occurrence} × ${f.detection}</td><td><strong>${f.rpn}</strong></td><td>${f.riskLevel}</td><td>${f.hazardCause} — ${f.clinicalOrSafetyEffect}</td></tr>`
        )
        .join('') || '<tr><td colspan="5">No FMEA entries recorded.</td></tr>'}
    </tbody>
  </table>

  <h2>4. 21 CFR Part 11 Cryptographic Audit Ledger (${report.recentLedger.length} Entries)</h2>
  <table>
    <thead><tr><th>Seq</th><th>ID</th><th>Timestamp</th><th>Actor &amp; Role</th><th>Decision</th><th>SHA-256 Entry Hash</th></tr></thead>
    <tbody>
      ${report.recentLedger
        .map(
          (e) =>
            `<tr><td>#${e.seq}</td><td><code>${e.id}</code></td><td>${e.timestamp}</td><td>${e.actorName} (${e.role})</td><td>${e.decision}</td><td><code>${e.entryHash.slice(0, 20)}...</code></td></tr>`
        )
        .join('') || '<tr><td colspan="6">No ledger entries recorded.</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;
  triggerDownload(
    `RegulaGraph-Audit-DHF-${report.projectKey}.html`,
    html,
    'text/html;charset=utf-8'
  );
}
