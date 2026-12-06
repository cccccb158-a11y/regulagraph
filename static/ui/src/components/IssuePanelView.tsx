import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Lock,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  fetchIssueCompliance,
  HostContext,
  resolveSuspect,
  runAiComplianceAudit,
  saveArtifactTypeOverride,
  saveFmeaScore,
  submitAttestation,
} from '../api/client';
import { AiComplianceReview, ArtifactType, IssueComplianceContext } from '../types';

export const IssuePanelView: React.FC<{ host: HostContext; onSwitchMode?: () => void }> = ({
  host,
  onSwitchMode,
}) => {
  const issueKey = host.issueKey || 'MED-5';
  const [ctx, setCtx] = useState<IssueComplianceContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [ai, setAi] = useState<AiComplianceReview | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [severity, setSeverity] = useState(5);
  const [occurrence, setOccurrence] = useState(4);
  const [detection, setDetection] = useState(4);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  };

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchIssueCompliance(host.isPreviewMode, issueKey);
      setCtx(data);
      if (data.fmea) {
        setSeverity(data.fmea.severity);
        setOccurrence(data.fmea.occurrence);
        setDetection(data.fmea.detection);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [issueKey]);

  if (loading || !ctx) {
    return (
      <div className="issue-shell">
        <p style={{ color: '#64748b' }}>Loading RegulaGraph issue compliance context…</p>
      </div>
    );
  }

  const rpn = severity * occurrence * detection;

  return (
    <div className="issue-shell">
      {host.isPreviewMode && onSwitchMode && (
        <div style={{ marginBottom: 10 }}>
          <button type="button" className="btn btn-sm" onClick={onSwitchMode}>
            <ArrowLeft size={13} /> Back to Project Command Center
          </button>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={18} color="#0052cc" />
          <strong className="mono">{ctx.issue.key}</strong>
          <span className="badge badge-pass">Runs on Atlassian</span>
        </div>
        <select
          className="select"
          value={ctx.issue.artifactType}
          onChange={async (e) => {
            await saveArtifactTypeOverride(
              host.isPreviewMode,
              ctx.projectKey,
              ctx.issue.key,
              e.target.value as ArtifactType
            );
            await load();
            notify(`Updated V-Model role to ${e.target.value}`);
          }}
        >
          {(['REQUIREMENT', 'HAZARD', 'MITIGATION', 'DESIGN', 'VERIFICATION', 'CAPA', 'OTHER'] as ArtifactType[]).map(
            (t) => (
              <option key={t} value={t}>
                Role: {t}
              </option>
            )
          )}
        </select>
      </div>

      {/* Traceability & Impact Summary */}
      <div className="card" style={{ padding: 12, marginBottom: 12 }}>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
          Traceability &amp; Change Impact Radius
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 12 }}>
          <span>
            Upstream: <code className="mono">{ctx.node?.upstreamKeys.join(', ') || 'None'}</code>
          </span>
          <span>
            Downstream: <code className="mono">{ctx.node?.downstreamKeys.join(', ') || 'None'}</code>
          </span>
          <span>
            Impact Radius: <code className="mono">{ctx.impactRadius.join(', ') || '0 items'}</code>
          </span>
        </div>
        {ctx.node && ctx.node.gapReasons.length > 0 ? (
          <div style={{ marginTop: 8, color: '#991b1b', fontSize: 12 }}>
            {ctx.node.gapReasons.map((g, idx) => (
              <div key={idx}>
                <AlertTriangle size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                {g}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ marginTop: 8, color: '#059669', fontSize: 12, fontWeight: 600 }}>
            <CheckCircle2 size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            All traceability links compliant for {ctx.profile.standards[0]}
          </div>
        )}
      </div>

      {/* Suspect Alerts */}
      {ctx.relatedSuspects.map((s) => (
        <div key={s.id} className="blocker-item WARNING" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ fontSize: 12 }}>
            <strong className="mono">SUSPECT: {s.sourceKey} → {s.targetKey}</strong>
            <div>{s.reason}</div>
          </div>
          <button
            type="button"
            className="btn btn-pass btn-sm"
            onClick={async () => {
              await resolveSuspect(host.isPreviewMode, {
                projectKey: ctx.projectKey,
                sourceKey: s.sourceKey,
                targetKey: s.targetKey,
                resolutionNote: 'Re-verified from Jira Issue Panel.',
              });
              await load();
              notify('Suspect drift closed & logged.');
            }}
          >
            Resolve
          </button>
        </div>
      ))}

      {/* Quick ISO 14971 FMEA Scoring */}
      <div className="card" style={{ padding: 12, marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong style={{ fontSize: 12 }}>ISO 14971 FMEA Risk Score</strong>
          <span className={`badge ${rpn >= 45 ? 'badge-danger' : rpn > 15 ? 'badge-warn' : 'badge-pass'}`}>
            RPN = {rpn}
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 8 }}>
          <label style={{ fontSize: 11.5 }}>
            S: <strong>{severity}</strong>
            <input type="range" min={1} max={5} value={severity} onChange={(e) => setSeverity(Number(e.target.value))} style={{ width: '100%' }} />
          </label>
          <label style={{ fontSize: 11.5 }}>
            O: <strong>{occurrence}</strong>
            <input type="range" min={1} max={5} value={occurrence} onChange={(e) => setOccurrence(Number(e.target.value))} style={{ width: '100%' }} />
          </label>
          <label style={{ fontSize: 11.5 }}>
            D: <strong>{detection}</strong>
            <input type="range" min={1} max={5} value={detection} onChange={(e) => setDetection(Number(e.target.value))} style={{ width: '100%' }} />
          </label>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={async () => {
              await saveFmeaScore(host.isPreviewMode, {
                projectKey: ctx.projectKey,
                issueKey: ctx.issue.key,
                severity,
                occurrence,
                detection,
                hazardCause: ctx.fmea?.hazardCause || 'Updated via Jira Issue Panel',
                clinicalOrSafetyEffect: ctx.fmea?.clinicalOrSafetyEffect || 'Safety impact tracked under ISO 14971',
              });
              await load();
              notify(`Saved RPN=${rpn} to KVS + SHA-256 ledger.`);
            }}
          >
            <Save size={13} /> Save FMEA
          </button>

          <button
            type="button"
            className="btn btn-indigo btn-sm"
            disabled={aiBusy}
            onClick={async () => {
              setAiBusy(true);
              try {
                setAi(await runAiComplianceAudit(host.isPreviewMode, ctx.issue.key));
              } finally {
                setAiBusy(false);
              }
            }}
          >
            <Sparkles size={13} /> {aiBusy ? 'Auditing…' : 'Zero-Egress AI Review'}
          </button>

          <button
            type="button"
            className="btn btn-pass btn-sm"
            onClick={async () => {
              const res = await submitAttestation(host.isPreviewMode, {
                projectKey: ctx.projectKey,
                issueKey: ctx.issue.key,
                role: 'QA_LEAD',
                decision: 'APPROVED',
                rationale: `21 CFR Part 11 Issue Panel approval for ${ctx.issue.key}`,
              });
              notify(res.message);
              await load();
            }}
          >
            <Lock size={13} /> 21 CFR Part 11 E-Sign
          </button>
        </div>
      </div>

      {ai && (
        <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 8, padding: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#312e81', marginBottom: 4 }}>
            AI Audit ({ai.modelUsed})
          </div>
          <p style={{ margin: '0 0 6px', fontSize: 12 }}>{ai.executiveSummary}</p>
          {ai.findings.map((f, idx) => (
            <div key={idx} style={{ fontSize: 11.5, background: '#fff', padding: 6, borderRadius: 5, marginBottom: 4 }}>
              <strong>[{f.severity}] {f.clause}</strong>: {f.finding}
            </div>
          ))}
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
};
