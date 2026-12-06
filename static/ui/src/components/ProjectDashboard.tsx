import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  BookOpenCheck,
  Bot,
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  GitBranch,
  Lock,
  Network,
  Play,
  RefreshCw,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import {
  autoRemediateGapInJira,
  fetchProfiles,
  fetchReleaseGate,
  HostContext,
  previewMcpTool,
  publishDhfToConfluence,
  resolveSuspect,
  runAiComplianceAudit,
  saveFmeaScore,
  seedDemoSandbox,
  submitAttestation,
  updateProfile,
  verifyProjectLedger,
} from '../api/client';
import {
  AiComplianceReview,
  AttestationDecision,
  AttestationRole,
  ComplianceProfile,
  ComplianceProfileId,
  ReleaseGateReport,
  TraceNodeSummary,
} from '../types';
import { exportDhfHtmlReport, exportRtmCsv } from '../utils/exportAudit';
import { FmeaHeatmap } from './FmeaHeatmap';
import { TraceGraphSvg } from './TraceGraphSvg';

type TabId = 'gate' | 'trace' | 'fmea' | 'sod' | 'ledger' | 'mcp';

const MCP_TOOLS = [
  {
    key: 'get-release-readiness',
    verb: 'GET',
    desc: 'Evaluates PASS / CONDITIONAL / BLOCKED gate, score, orphan requirements, FMEA hazards, suspect links, and SoD conflicts.',
    needsIssue: false,
  },
  {
    key: 'audit-issue-traceability',
    verb: 'GET',
    desc: 'Audits upstream/downstream V-Model traceability, impact radius, suspect drift, and FMEA risk for a single Jira issue.',
    needsIssue: true,
  },
  {
    key: 'analyze-fmea-risk',
    verb: 'GET',
    desc: 'Runs ISO 14971 FMEA risk analysis via zero-egress Forge LLM or returns project elevated risk register.',
    needsIssue: false,
  },
  {
    key: 'check-sod-teamwork-graph',
    verb: 'GET',
    desc: 'Queries Atlassian Teamwork Graph across Teams, Jira Work Items, and PRs to verify Segregation of Duties.',
    needsIssue: false,
  },
  {
    key: 'record-compliance-attestation',
    verb: 'CREATE',
    desc: 'Appends a SHA-256 hash-chained 21 CFR Part 11 electronic signature or waiver with automatic SoD protection.',
    needsIssue: false,
  },
  {
    key: 'verify-audit-ledger',
    verb: 'GET',
    desc: 'Cryptographically re-computes the entire SHA-256 audit hash chain and returns tamper-check proof.',
    needsIssue: false,
  },
  {
    key: 'publish-dhf-confluence',
    verb: 'CREATE',
    desc: 'Publishes a formal Design History File (DHF) snapshot with RTM, FMEA, SoD, and SHA-256 proof directly to Confluence.',
    needsIssue: false,
  },
];

const SKILL_MD_SNIPPET = `---
name: regulagraph-compliance
description: Run regulatory release gates, FMEA risk checks, Teamwork Graph SoD audits, and 21 CFR Part 11 attestations via RegulaGraph Atlassian MCP before merging or releasing.
---
# Workflow
1. Call \`audit-issue-traceability\` before editing safety-critical requirements.
2. Call \`get-release-readiness\` and \`check-sod-teamwork-graph\` before approving PRs.
3. Call \`record-compliance-attestation\` + \`verify-audit-ledger\` to seal release DHF proof.`;

export const ProjectDashboard: React.FC<{ host: HostContext; onSwitchMode?: () => void }> = ({
  host,
  onSwitchMode,
}) => {
  const [tab, setTab] = useState<TabId>('gate');
  const [profiles, setProfiles] = useState<ComplianceProfile[]>([]);
  const [report, setReport] = useState<ReleaseGateReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [publishingConf, setPublishingConf] = useState(false);
  const [remediatingKey, setRemediatingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Traceability node inspection & AI audit
  const [selectedNode, setSelectedNode] = useState<TraceNodeSummary | null>(null);
  const [nodeAi, setNodeAi] = useState<AiComplianceReview | null>(null);
  const [nodeAiBusy, setNodeAiBusy] = useState(false);

  // E-Signature form state
  const [signRole, setSignRole] = useState<AttestationRole>('QA_LEAD');
  const [signDecision, setSignDecision] = useState<AttestationDecision>('APPROVED');
  const [signIssueKey, setSignIssueKey] = useState('');
  const [signRationale, setSignRationale] = useState(
    'Verified bi-directional traceability, risk controls, and independent QA validation per 21 CFR Part 11.'
  );
  const [signBusy, setSignBusy] = useState(false);

  // MCP live tester state
  const [mcpTool, setMcpTool] = useState('get-release-readiness');
  const [mcpIssueKey, setMcpIssueKey] = useState('MED-1');
  const [mcpOutput, setMcpOutput] = useState<string>('');
  const [mcpBusy, setMcpBusy] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4200);
  };

  const loadAll = async (profileOverride?: ComplianceProfileId) => {
    setLoading(true);
    try {
      const [profs, rep] = await Promise.all([
        fetchProfiles(host.isPreviewMode),
        fetchReleaseGate(host.isPreviewMode, host.projectKey, profileOverride),
      ]);
      setProfiles(profs);
      setReport(rep);
      if (rep.traceability.nodes.length > 0 && !selectedNode) {
        setSelectedNode(rep.traceability.nodes[0]);
        setMcpIssueKey(rep.traceability.nodes[0].key);
      }
    } catch (err: any) {
      notify(`Load error: ${err?.message || String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [host.projectKey]);

  const handleProfileChange = async (profileId: ComplianceProfileId) => {
    await updateProfile(host.isPreviewMode, host.projectKey, profileId);
    await loadAll(profileId);
    notify(`Switched regulatory gate profile to ${profileId}`);
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      const res = await seedDemoSandbox(host.isPreviewMode, host.projectKey);
      const count = Object.keys(res?.createdMap || {}).length;
      await loadAll();
      notify(`Loaded SmartMed Infusion Pump v2.4 demo (${count} artifacts, ${res?.linksCreated || 0} links).`);
    } catch (err: any) {
      notify(`Sandbox seed failed: ${err?.message || String(err)}`);
    } finally {
      setSeeding(false);
    }
  };

  const handleResolveSuspect = async (sourceKey: string, targetKey: string) => {
    await resolveSuspect(host.isPreviewMode, {
      projectKey: host.projectKey,
      sourceKey,
      targetKey,
      resolutionNote: 'Bench protocol re-executed against updated specification; drift closed.',
    });
    await loadAll();
    notify(`Closed suspect link ${sourceKey} → ${targetKey} and logged SHA-256 ledger entry.`);
  };

  const handleAutoRemediate = async (
    issueKey: string,
    gapKind: 'UNMITIGATED_HAZARD' | 'ORPHAN_REQUIREMENT'
  ) => {
    setRemediatingKey(issueKey);
    try {
      const res = await autoRemediateGapInJira(host.isPreviewMode, {
        projectKey: host.projectKey,
        issueKey,
        gapKind,
      });
      await loadAll();
      notify(`Created & linked ${res.createdKey} → ${issueKey} in Jira and logged SHA-256 entry.`);
    } catch (err: any) {
      notify(`Auto-remediate error: ${err?.message || String(err)}`);
    } finally {
      setRemediatingKey(null);
    }
  };

  const handlePublishConfluence = async () => {
    setPublishingConf(true);
    try {
      const res = await publishDhfToConfluence(host.isPreviewMode, host.projectKey);
      await loadAll();
      notify(res.message || 'Published DHF to Confluence.');
    } catch (err: any) {
      notify(`Confluence publish error: ${err?.message || String(err)}`);
    } finally {
      setPublishingConf(false);
    }
  };

  const handleNodeAi = async (issueKey: string) => {
    setNodeAiBusy(true);
    try {
      const res = await runAiComplianceAudit(host.isPreviewMode, issueKey);
      setNodeAi(res);
    } finally {
      setNodeAiBusy(false);
    }
  };

  const handleSignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignBusy(true);
    try {
      const res = await submitAttestation(host.isPreviewMode, {
        projectKey: host.projectKey,
        issueKey: signIssueKey.trim() || undefined,
        role: signRole,
        decision: signDecision,
        rationale: signRationale,
      });
      notify(res.message || 'Attestation recorded.');
      await loadAll();
    } finally {
      setSignBusy(false);
    }
  };

  const handleVerifyChain = async () => {
    const res = await verifyProjectLedger(host.isPreviewMode, host.projectKey);
    notify(res.verification?.details || 'SHA-256 chain verified.');
    await loadAll();
  };

  const handleRunMcp = async () => {
    setMcpBusy(true);
    try {
      const result = await previewMcpTool(host.isPreviewMode, host.projectKey, mcpTool, {
        issueKey: mcpIssueKey,
        role: 'QA_LEAD',
        decision: 'APPROVED',
        rationale: 'MCP automated pre-release verification',
      });
      setMcpOutput(JSON.stringify(result, null, 2));
    } catch (err: any) {
      setMcpOutput(JSON.stringify({ error: err?.message || String(err) }, null, 2));
    } finally {
      setMcpBusy(false);
    }
  };

  if (loading && !report) {
    return (
      <div className="app-shell">
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <RefreshCw size={24} color="#0052cc" />
          <p style={{ marginTop: 12, fontWeight: 600 }}>
            Evaluating Jira Traceability Graph, Teamwork Graph SoD &amp; 21 CFR Part 11 Ledger…
          </p>
        </div>
      </div>
    );
  }

  if (!report) return null;

  const gaugeRadius = 42;
  const gaugeCirc = 2 * Math.PI * gaugeRadius;
  const gaugeOffset = gaugeCirc * (1 - report.score / 100);
  const gaugeColor =
    report.status === 'PASS' ? '#059669' : report.status === 'CONDITIONAL' ? '#d97706' : '#dc2626';

  return (
    <div className="app-shell">
      {host.isPreviewMode && (
        <div className="preview-banner">
          <span>
            <strong>Interactive Local Preview Mode</strong> — Simulating Jira Cloud project{' '}
            <code className="mono">{report.projectKey}</code> (SmartMed Infusion Pump Firmware v2.4). Deploy via{' '}
            <code className="mono">forge deploy</code> to bind live Jira issues, Teamwork Graph &amp; Forge LLM.
          </span>
          {onSwitchMode && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              onClick={onSwitchMode}
            >
              Preview Issue Panel View →
            </button>
          )}
        </div>
      )}

      {/* Command Center Header */}
      <header className="header-bar">
        <div className="brand-lockup">
          <div className="brand-icon">
            <ShieldCheck size={22} />
          </div>
          <div>
            <h1 className="brand-title">
              RegulaGraph
              <span className="badge badge-blue mono">{report.projectKey}</span>
              <span className="badge badge-pass">Runs on Atlassian · Zero Egress</span>
            </h1>
            <p className="brand-sub">
              Context-Aware Traceability, ISO 14971 FMEA, Teamwork Graph SoD &amp; 21 CFR Part 11 Release Gate
            </p>
          </div>
        </div>

        <div className="header-actions">
          <select
            className="select"
            value={report.profile.id}
            onChange={(e) => handleProfileChange(e.target.value as ComplianceProfileId)}
            aria-label="Regulatory Compliance Profile"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id === 'MEDTECH_IEC62304'
                  ? 'MedTech (FDA 21 CFR / IEC 62304)'
                  : p.id === 'AUTOMOTIVE_ISO26262'
                    ? 'Automotive (ISO 26262 / ASPICE)'
                    : 'FinTech (SOX 404 / EU DORA)'}
              </option>
            ))}
          </select>

          <button type="button" className="btn btn-indigo" onClick={handleSeedDemo} disabled={seeding}>
            <Rocket size={14} /> {seeding ? 'Seeding…' : 'Load Demo Sandbox'}
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handlePublishConfluence}
            disabled={publishingConf}
          >
            <BookOpenCheck size={14} /> {publishingConf ? 'Publishing…' : 'Publish to Confluence'}
          </button>

          <button type="button" className="btn" onClick={() => exportDhfHtmlReport(report)}>
            <Download size={14} /> Export DHF
          </button>

          <button type="button" className="btn" onClick={() => exportRtmCsv(report)}>
            <FileSpreadsheet size={14} /> RTM CSV
          </button>

          <button type="button" className="btn" onClick={() => loadAll()} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="tab-bar" role="tablist">
        <button className={`tab-btn ${tab === 'gate' ? 'active' : ''}`} onClick={() => setTab('gate')}>
          <ShieldCheck size={15} /> Release Gate
        </button>
        <button className={`tab-btn ${tab === 'trace' ? 'active' : ''}`} onClick={() => setTab('trace')}>
          <GitBranch size={15} /> Traceability Graph &amp; RTM ({report.traceability.nodes.length})
        </button>
        <button className={`tab-btn ${tab === 'fmea' ? 'active' : ''}`} onClick={() => setTab('fmea')}>
          <ShieldAlert size={15} /> FMEA Risk Matrix ({report.fmeaRecords.length})
        </button>
        <button className={`tab-btn ${tab === 'sod' ? 'active' : ''}`} onClick={() => setTab('sod')}>
          <Users size={15} /> Teamwork Graph &amp; SoD ({report.sod.conflicts.length})
        </button>
        <button className={`tab-btn ${tab === 'ledger' ? 'active' : ''}`} onClick={() => setTab('ledger')}>
          <Lock size={15} /> 21 CFR Part 11 Ledger ({report.ledgerVerification.totalEntries})
        </button>
        <button className={`tab-btn ${tab === 'mcp' ? 'active' : ''}`} onClick={() => setTab('mcp')}>
          <Cpu size={15} /> MCP &amp; Rovo Agent Hub
        </button>
      </nav>

      {/* TAB 1: RELEASE GATE */}
      {tab === 'gate' && (
        <div>
          <section className="gate-hero">
            <div style={{ position: 'relative', width: 104, height: 104, flexShrink: 0 }}>
              <svg width={104} height={104} viewBox="0 0 104 104">
                <circle cx={52} cy={52} r={gaugeRadius} fill="none" stroke="#e2e8f0" strokeWidth={10} />
                <circle
                  cx={52}
                  cy={52}
                  r={gaugeRadius}
                  fill="none"
                  stroke={gaugeColor}
                  strokeWidth={10}
                  strokeDasharray={gaugeCirc}
                  strokeDashoffset={gaugeOffset}
                  strokeLinecap="round"
                  transform="rotate(-90 52 52)"
                />
              </svg>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <span style={{ fontSize: 24, fontWeight: 800, color: gaugeColor }}>{report.score}</span>
                <span style={{ fontSize: 10, fontWeight: 700, color: '#64748b' }}>/ 100</span>
              </div>
            </div>

            <div style={{ flex: 1, minWidth: 260 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <span className={`gate-stamp ${report.status}`}>
                  {report.status === 'PASS' ? <CheckCircle2 size={16} /> : <AlertOctagon size={16} />}
                  RELEASE GATE: {report.status}
                </span>
                {report.profile.standards.map((std) => (
                  <span key={std} className="badge badge-neutral">
                    {std}
                  </span>
                ))}
              </div>
              <p style={{ margin: '4px 0 8px', color: '#334155', fontSize: 13 }}>
                {report.profile.description}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 12, color: '#64748b' }}>
                <span>
                  Teamwork Graph:{' '}
                  <strong style={{ color: report.sod.teamworkGraphConnected ? '#059669' : '#d97706' }}>
                    {report.sod.teamworkGraphConnected ? 'Live Connected' : 'Fallback Active'}
                  </strong>
                </span>
                <span>
                  SHA-256 Head:{' '}
                  <code className="mono">{report.ledgerVerification.headHash.slice(0, 14)}…</code>
                </span>
                <span>Evaluated: {new Date(report.evaluatedAt).toLocaleString()}</span>
              </div>
            </div>
          </section>

          {/* KPI Grid */}
          <div className="grid-kpi">
            <div className="kpi-card">
              <div className="kpi-label">Traceability Coverage</div>
              <div className="kpi-value" style={{ color: report.traceability.coveragePercent === 100 ? '#059669' : '#0052cc' }}>
                {report.traceability.coveragePercent}%
              </div>
              <div className="kpi-sub">
                {report.traceability.orphanRequirements.length} orphan requirement(s)
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Unmitigated Hazards</div>
              <div className="kpi-value" style={{ color: report.traceability.unmitigatedHazards.length > 0 ? '#dc2626' : '#059669' }}>
                {report.traceability.unmitigatedHazards.length}
              </div>
              <div className="kpi-sub">
                {report.fmeaRecords.length} FMEA risk(s) scored
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Suspect / Drift Alerts</div>
              <div className="kpi-value" style={{ color: report.traceability.suspectLinks.length > 0 ? '#d97706' : '#059669' }}>
                {report.traceability.suspectLinks.length}
              </div>
              <div className="kpi-sub">Real-time trigger monitored</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">SoD Conflicts</div>
              <div className="kpi-value" style={{ color: report.sod.conflicts.length > 0 ? '#dc2626' : '#059669' }}>
                {report.sod.conflicts.length}
              </div>
              <div className="kpi-sub">
                {report.sod.distinctTeamsCovered.length} team(s) mapped
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">21 CFR Part 11 Signs</div>
              <div className="kpi-value" style={{ color: report.signatureCount > 0 ? '#059669' : '#475569' }}>
                {report.signatureCount}
              </div>
              <div className="kpi-sub">
                Chain {report.ledgerVerification.valid ? '✓ Intact' : '✗ Broken'}
              </div>
            </div>
          </div>

          {/* Blockers & Warnings */}
          <div className="grid-2">
            <div className="card">
              <h3 className="card-title">
                <span>Hard Release Blockers ({report.blockers.length})</span>
                <span className={`badge ${report.blockers.length > 0 ? 'badge-danger' : 'badge-pass'}`}>
                  {report.blockers.length > 0 ? 'Must Resolve' : 'Zero Blockers'}
                </span>
              </h3>
              {report.blockers.length === 0 ? (
                <p style={{ color: '#059669', fontWeight: 600 }}>
                  ✓ All mandatory regulatory checks passed for {report.profile.standards[0]}.
                </p>
              ) : (
                report.blockers.map((b) => (
                  <div key={b.id} className="blocker-item BLOCKER">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong style={{ color: '#991b1b' }}>{b.title}</strong>
                      <span className="badge badge-danger">{b.category}</span>
                    </div>
                    <p style={{ margin: '5px 0 8px', fontSize: 12.5, color: '#7f1d1d' }}>{b.detail}</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {b.relatedKeys.map((k) => (
                        <span key={k} className="badge badge-neutral mono">
                          {k}
                        </span>
                      ))}
                      {b.category === 'SUSPECT_DRIFT' && report.traceability.suspectLinks[0] && (
                        <button
                          type="button"
                          className="btn btn-sm btn-pass"
                          onClick={() =>
                            handleResolveSuspect(
                              report.traceability.suspectLinks[0].sourceKey,
                              report.traceability.suspectLinks[0].targetKey
                            )
                          }
                        >
                          Verify &amp; Close Drift
                        </button>
                      )}
                      {b.category === 'TRACEABILITY' && b.relatedKeys[0] && (
                        <button
                          type="button"
                          className="btn btn-sm btn-indigo"
                          disabled={remediatingKey === b.relatedKeys[0]}
                          onClick={() => handleAutoRemediate(b.relatedKeys[0], 'ORPHAN_REQUIREMENT')}
                        >
                          <Zap size={12} />{' '}
                          {remediatingKey === b.relatedKeys[0]
                            ? 'Creating in Jira…'
                            : `AI Create & Link Test for ${b.relatedKeys[0]}`}
                        </button>
                      )}
                      {b.category === 'FMEA' && b.relatedKeys[0] && (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm btn-indigo"
                            disabled={remediatingKey === b.relatedKeys[0]}
                            onClick={() => handleAutoRemediate(b.relatedKeys[0], 'UNMITIGATED_HAZARD')}
                          >
                            <Zap size={12} />{' '}
                            {remediatingKey === b.relatedKeys[0]
                              ? 'Drafting Mitigation…'
                              : `AI Draft & Link Mitigation for ${b.relatedKeys[0]}`}
                          </button>
                          <button type="button" className="btn btn-sm" onClick={() => setTab('fmea')}>
                            Open FMEA Matrix →
                          </button>
                        </>
                      )}
                      {b.category === 'SOD' && (
                        <button type="button" className="btn btn-sm" onClick={() => setTab('sod')}>
                          Inspect Teamwork Graph →
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="card">
              <h3 className="card-title">
                <span>Advisory Warnings ({report.warnings.length}) &amp; Quick Actions</span>
              </h3>
              {report.warnings.map((w) => (
                <div key={w.id} className="blocker-item WARNING">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ color: '#92400e' }}>{w.title}</strong>
                    <span className="badge badge-warn">{w.category}</span>
                  </div>
                  <p style={{ margin: '5px 0 0', fontSize: 12.5, color: '#78350f' }}>{w.detail}</p>
                </div>
              ))}

              <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: '#334155' }}>
                  V-Model Artifact Inventory
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {Object.entries(report.traceability.countsByType).map(([type, count]) => (
                    <span key={type} className="badge badge-neutral">
                      {type}: <strong>{count}</strong>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TRACEABILITY GRAPH & RTM */}
      {tab === 'trace' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <h3 className="card-title">
              <span>Interactive V-Model Traceability Graph (Click Any Node to Audit)</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <span className="badge badge-warn">Dashed Amber = Suspect Drift</span>
                <span className="badge badge-danger">Red Border = Orphan / High RPN</span>
              </div>
            </h3>
            {report.traceability.nodes.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 36, color: '#64748b' }}>
                <p>No issues found in project <strong className="mono">{report.projectKey}</strong> yet.</p>
                <button type="button" className="btn btn-indigo" onClick={handleSeedDemo}>
                  <Rocket size={14} /> Click to Seed 9 Regulated Medical Device Artifacts
                </button>
              </div>
            ) : (
              <TraceGraphSvg
                nodes={report.traceability.nodes}
                edges={report.traceability.edges}
                selectedKey={selectedNode?.key ?? null}
                onSelect={(n) => {
                  setSelectedNode(n);
                  setNodeAi(null);
                }}
              />
            )}
          </div>

          {/* Selected Node Inspector + Active Suspect Alerts */}
          {selectedNode && (
            <div className="card">
              <h3 className="card-title">
                <span>
                  Artifact Inspector: <code className="mono">{selectedNode.key}</code>{' '}
                  <span className="badge badge-blue">{selectedNode.artifactType}</span>
                </span>
                <button
                  type="button"
                  className="btn btn-indigo btn-sm"
                  onClick={() => handleNodeAi(selectedNode.key)}
                  disabled={nodeAiBusy}
                >
                  <Sparkles size={13} /> {nodeAiBusy ? 'Auditing…' : 'Zero-Egress AI Review'}
                </button>
              </h3>
              <p style={{ margin: '0 0 10px', fontWeight: 600 }}>{selectedNode.summary}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 12.5, marginBottom: 10 }}>
                <span>Status: <strong>{selectedNode.status}</strong></span>
                <span>Assignee: <strong>{selectedNode.assigneeName}</strong></span>
                <span>Upstream: <code className="mono">{selectedNode.upstreamKeys.join(', ') || 'None'}</code></span>
                <span>Downstream: <code className="mono">{selectedNode.downstreamKeys.join(', ') || 'None'}</code></span>
              </div>
              {selectedNode.gapReasons.length > 0 && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: 10, marginBottom: 10 }}>
                  <strong style={{ color: '#991b1b', fontSize: 12 }}>Detected Compliance Gaps:</strong>
                  <ul style={{ margin: '4px 0 0 18px', padding: 0, color: '#7f1d1d', fontSize: 12.5 }}>
                    {selectedNode.gapReasons.map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                </div>
              )}
              {nodeAi && (
                <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 8, padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <strong style={{ color: '#312e81' }}>AI Compliance Finding ({nodeAi.issueKey})</strong>
                    <span className="badge badge-indigo">{nodeAi.modelUsed}</span>
                  </div>
                  <p style={{ margin: '0 0 8px', fontSize: 12.5 }}>{nodeAi.executiveSummary}</p>
                  {nodeAi.findings.map((f, idx) => (
                    <div key={idx} style={{ background: '#fff', borderRadius: 6, padding: '6px 10px', marginBottom: 6 }}>
                      <strong>[{f.severity}] {f.clause}</strong>: {f.finding}
                      <div style={{ color: '#059669', fontSize: 12 }}>→ {f.recommendation}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Suspect Links Panel */}
          {report.traceability.suspectLinks.length > 0 && (
            <div className="card">
              <h3 className="card-title">
                <span>Active Suspect / Change-Drift Alerts ({report.traceability.suspectLinks.length})</span>
                <span className="badge badge-warn">Auto-Flagged by Jira Update Trigger</span>
              </h3>
              {report.traceability.suspectLinks.map((s) => (
                <div key={s.id} className="blocker-item WARNING" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div>
                    <div className="mono" style={{ fontWeight: 800, color: '#92400e' }}>
                      {s.sourceKey} → {s.targetKey} <span className="badge badge-warn">{s.detectedVia}</span>
                    </div>
                    <div style={{ fontSize: 12.5, color: '#78350f', marginTop: 4 }}>{s.reason}</div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-pass btn-sm"
                    onClick={() => handleResolveSuspect(s.sourceKey, s.targetKey)}
                  >
                    Mark Re-Verified
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* RTM Table */}
          <div className="card">
            <h3 className="card-title">
              <span>Requirements Traceability Matrix (RTM)</span>
              <button type="button" className="btn btn-sm" onClick={() => exportRtmCsv(report)}>
                <FileSpreadsheet size={13} /> Download CSV
              </button>
            </h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Key</th>
                    <th>V-Model Role</th>
                    <th>Summary</th>
                    <th>Owner</th>
                    <th>Upstream</th>
                    <th>Downstream</th>
                    <th>Health</th>
                  </tr>
                </thead>
                <tbody>
                  {report.traceability.nodes.map((n) => (
                    <tr key={n.key} onClick={() => setSelectedNode(n)} style={{ cursor: 'pointer' }}>
                      <td className="mono" style={{ fontWeight: 700 }}>{n.key}</td>
                      <td><span className="badge badge-blue">{n.artifactType}</span></td>
                      <td>{n.summary}</td>
                      <td>{n.assigneeName}</td>
                      <td className="mono">{n.upstreamKeys.join(', ') || '—'}</td>
                      <td className="mono">{n.downstreamKeys.join(', ') || '—'}</td>
                      <td>
                        {n.gapReasons.length === 0 ? (
                          <span className="badge badge-pass">Compliant</span>
                        ) : (
                          <span className="badge badge-danger">{n.gapReasons.length} Gap(s)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FMEA RISK MATRIX */}
      {tab === 'fmea' && (
        <FmeaHeatmap
          projectKey={report.projectKey}
          nodes={report.traceability.nodes}
          fmeaRecords={report.fmeaRecords}
          unacceptableThreshold={report.profile.unacceptableRpnThreshold}
          maxAcceptableRpn={report.profile.maxAcceptableRpn}
          onSaveFmea={async (payload) => {
            await saveFmeaScore(host.isPreviewMode, { projectKey: report.projectKey, ...payload });
            await loadAll();
            notify(`Saved ISO 14971 FMEA score for ${payload.issueKey} & updated SHA-256 ledger.`);
          }}
          onRunAiAudit={(issueKey) => runAiComplianceAudit(host.isPreviewMode, issueKey)}
        />
      )}

      {/* TAB 4: TEAMWORK GRAPH & SOD */}
      {tab === 'sod' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <h3 className="card-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Network size={18} color="#4f46e5" />
                Atlassian Teamwork Graph — Cross-Product Segregation of Duties (SoD)
              </span>
              <span className={`badge ${report.sod.teamworkGraphConnected ? 'badge-pass' : 'badge-warn'}`}>
                {report.sod.teamworkGraphConnected ? 'Live GraphQL Connected' : 'Jira Context Fallback'}
              </span>
            </h3>
            <p style={{ margin: '0 0 12px', color: '#475569' }}>{report.sod.teamworkGraphNote}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>Teams Mapped:</span>
              {report.sod.distinctTeamsCovered.length === 0 ? (
                <span className="badge badge-neutral">No Atlassian Teams discovered yet</span>
              ) : (
                report.sod.distinctTeamsCovered.map((t) => (
                  <span key={t} className="badge badge-indigo">
                    {t}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">
              <span>Segregation of Duties Violations ({report.sod.conflicts.length})</span>
            </h3>
            {report.sod.conflicts.length === 0 ? (
              <p style={{ color: '#059669', fontWeight: 600 }}>
                ✓ Zero Segregation of Duties conflicts detected across requirements, verifications, PRs, and signatures.
              </p>
            ) : (
              report.sod.conflicts.map((c) => (
                <div key={c.id} className={`blocker-item ${c.severity === 'HIGH' ? 'BLOCKER' : 'WARNING'}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong>{c.actorName} — <code className="mono">{c.ruleCode}</code></strong>
                    <span className="badge badge-indigo">Source: {c.evidenceSource}</span>
                  </div>
                  <p style={{ margin: '5px 0 6px', fontSize: 12.5 }}>{c.description}</p>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {c.involvedKeys.map((k) => (
                      <span key={k} className="badge badge-neutral mono">{k}</span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="card">
            <h3 className="card-title">
              <span>Contributor Graph Context (Curated Queries: Teams, Work Items &amp; PRs)</span>
            </h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Contributor</th>
                    <th>Atlassian Teams</th>
                    <th>Assigned Work Items</th>
                    <th>Pull Requests (Teamwork Graph)</th>
                    <th>Data Source</th>
                  </tr>
                </thead>
                <tbody>
                  {report.sod.userContexts.map((u) => (
                    <tr key={u.accountId}>
                      <td style={{ fontWeight: 700 }}>{u.displayName}</td>
                      <td>{u.teams.map((t) => t.displayName).join(', ') || '—'}</td>
                      <td className="mono">{u.assignedWorkItemCount}</td>
                      <td>
                        {u.pullRequestCount === 0
                          ? '0'
                          : `${u.pullRequestCount} (${u.pullRequestTitles.slice(0, 2).join('; ')})`}
                      </td>
                      <td>
                        <span className={`badge ${u.source === 'TEAMWORK_GRAPH_LIVE' ? 'badge-pass' : 'badge-neutral'}`}>
                          {u.source}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: 21 CFR PART 11 CRYPTOGRAPHIC LEDGER */}
      {tab === 'ledger' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Lock size={18} color={report.ledgerVerification.valid ? '#059669' : '#dc2626'} />
                <strong>21 CFR Part 11 Cryptographic SHA-256 Audit Chain</strong>
                <span className={`badge ${report.ledgerVerification.valid ? 'badge-pass' : 'badge-danger'}`}>
                  {report.ledgerVerification.valid ? 'VERIFIED INTACT' : 'TAMPER DETECTED'}
                </span>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#475569' }}>
                {report.ledgerVerification.details} · Head Hash:{' '}
                <code className="mono">{report.ledgerVerification.headHash}</code>
              </p>
            </div>
            <button type="button" className="btn btn-pass" onClick={handleVerifyChain}>
              <ShieldCheck size={14} /> Re-Verify Full SHA-256 Chain
            </button>
          </div>

          <div className="grid-2">
            <div className="card">
              <h3 className="card-title">Record Electronic Signature / Attestation</h3>
              <form onSubmit={handleSignSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                      Signer Role
                    </label>
                    <select
                      className="select"
                      style={{ width: '100%' }}
                      value={signRole}
                      onChange={(e) => setSignRole(e.target.value as AttestationRole)}
                    >
                      <option value="QA_LEAD">QA Lead</option>
                      <option value="REGULATORY_AFFAIRS">Regulatory Affairs</option>
                      <option value="ENGINEERING_LEAD">Engineering Lead</option>
                      <option value="CLINICAL_SAFETY">Clinical Safety Officer</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                      Decision
                    </label>
                    <select
                      className="select"
                      style={{ width: '100%' }}
                      value={signDecision}
                      onChange={(e) => setSignDecision(e.target.value as AttestationDecision)}
                    >
                      <option value="APPROVED">APPROVED (Release Sign-Off)</option>
                      <option value="WAIVER_GRANTED">WAIVER_GRANTED (Documented Exception)</option>
                      <option value="REJECTED">REJECTED (Hold Release)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                    Target Issue Key (Optional — leave blank for Project-Level Release Sign-Off)
                  </label>
                  <input
                    className="input mono"
                    style={{ width: '100%' }}
                    value={signIssueKey}
                    onChange={(e) => setSignIssueKey(e.target.value)}
                    placeholder="e.g., MED-1 (SoD guard blocks self-approval)"
                  />
                </div>

                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                    Audit-Ready Rationale
                  </label>
                  <textarea
                    className="textarea"
                    rows={3}
                    style={{ width: '100%' }}
                    value={signRationale}
                    onChange={(e) => setSignRationale(e.target.value)}
                  />
                </div>

                <button type="submit" className="btn btn-primary" disabled={signBusy}>
                  <Lock size={14} /> {signBusy ? 'Computing SHA-256…' : 'Sign & Append to Immutable Ledger'}
                </button>
              </form>
            </div>

            <div className="card">
              <h3 className="card-title">Recent Hash-Chained Audit Records</h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Seq / ID</th>
                      <th>Actor &amp; Role</th>
                      <th>Decision</th>
                      <th>SHA-256 Chain</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.recentLedger.map((e) => (
                      <tr key={e.id}>
                        <td className="mono">
                          <strong>#{e.seq}</strong>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{e.id}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{e.actorName}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{e.role}</div>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              e.decision === 'APPROVED' || e.decision === 'SUSPECT_RESOLVED'
                                ? 'badge-pass'
                                : e.decision === 'REJECTED' || e.decision === 'SUSPECT_FLAGGED'
                                  ? 'badge-danger'
                                  : 'badge-warn'
                            }`}
                          >
                            {e.decision}
                          </span>
                          <div style={{ fontSize: 11.5, color: '#334155', marginTop: 4 }}>{e.rationale}</div>
                        </td>
                        <td className="mono" style={{ fontSize: 10.5, color: '#475569' }}>
                          <div>prev: {e.prevHash.slice(0, 10)}…</div>
                          <div style={{ color: '#059669', fontWeight: 700 }}>hash: {e.entryHash.slice(0, 10)}…</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: MCP & ROVO AGENT HUB */}
      {tab === 'mcp' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="grid-2">
            <div className="card">
              <h3 className="card-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Cpu size={17} color="#4f46e5" />
                  Live Atlassian MCP Server (<code className="mono">rovo:mcp</code>) — 7 Tools
                </span>
                <span className="badge badge-indigo">Rovo Agent + MCP + SKILL.md</span>
              </h3>
              <p style={{ margin: '0 0 12px', color: '#475569', fontSize: 12.5 }}>
                RegulaGraph exposes 6 typed regulatory tools both natively to <strong>RegulaGraph Auditor (Rovo Agent)</strong> and externally via the <strong>Atlassian MCP Server</strong> for Claude Code, Cursor, Antigravity, and CI release agents.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {MCP_TOOLS.map((t) => (
                  <div
                    key={t.key}
                    onClick={() => setMcpTool(t.key)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: `1px solid ${mcpTool === t.key ? '#4f46e5' : '#e2e8f0'}`,
                      background: mcpTool === t.key ? '#eef2ff' : '#fff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <code className="mono" style={{ fontWeight: 700, color: '#1e1b4b' }}>
                        {t.key}
                      </code>
                      <span className="badge badge-neutral">{t.verb}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>{t.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h3 className="card-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Bot size={17} color="#0052cc" />
                  Interactive MCP Tool Playground
                </span>
              </h3>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <select
                  className="select"
                  style={{ flex: 1 }}
                  value={mcpTool}
                  onChange={(e) => setMcpTool(e.target.value)}
                >
                  {MCP_TOOLS.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.key}
                    </option>
                  ))}
                </select>
                <input
                  className="input mono"
                  style={{ width: 110 }}
                  value={mcpIssueKey}
                  onChange={(e) => setMcpIssueKey(e.target.value)}
                  placeholder="MED-1"
                />
                <button type="button" className="btn btn-primary" onClick={handleRunMcp} disabled={mcpBusy}>
                  <Play size={13} /> {mcpBusy ? 'Running…' : 'Invoke'}
                </button>
              </div>
              <pre className="code-block mono">
                {mcpOutput || '// Click "Invoke" to execute the live RegulaGraph MCP tool and inspect structured JSON output.'}
              </pre>

              <div style={{ marginTop: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <strong style={{ fontSize: 12.5 }}>
                    Open-Source Agent Skill (<code className="mono">skills/regulagraph-compliance/SKILL.md</code>)
                  </strong>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(SKILL_MD_SNIPPET);
                      notify('Copied SKILL.md snippet to clipboard.');
                    }}
                  >
                    Copy SKILL.md
                  </button>
                </div>
                <pre className="code-block mono" style={{ maxHeight: 160 }}>
                  {SKILL_MD_SNIPPET}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
};
