import React, { useState } from 'react';
import { Sparkles, Save, AlertTriangle } from 'lucide-react';
import { AiComplianceReview, FmeaRecord, TraceNodeSummary } from '../types';

interface Props {
  projectKey: string;
  nodes: TraceNodeSummary[];
  fmeaRecords: FmeaRecord[];
  unacceptableThreshold: number;
  maxAcceptableRpn: number;
  onSaveFmea: (payload: {
    issueKey: string;
    severity: number;
    occurrence: number;
    detection: number;
    hazardCause: string;
    clinicalOrSafetyEffect: string;
  }) => Promise<void>;
  onRunAiAudit: (issueKey: string) => Promise<AiComplianceReview>;
}

export const FmeaHeatmap: React.FC<Props> = ({
  nodes,
  fmeaRecords,
  unacceptableThreshold,
  maxAcceptableRpn,
  onSaveFmea,
  onRunAiAudit,
}) => {
  const hazardCandidates = nodes.filter(
    (n) => n.artifactType === 'HAZARD' || n.fmea !== undefined
  );
  const selectableIssues = hazardCandidates.length > 0 ? hazardCandidates : nodes;

  const initialKey = selectableIssues[0]?.key || '';
  const [selectedKey, setSelectedKey] = useState(initialKey);
  const existing = fmeaRecords.find((f) => f.issueKey === selectedKey);

  const [severity, setSeverity] = useState(existing?.severity ?? 4);
  const [occurrence, setOccurrence] = useState(existing?.occurrence ?? 3);
  const [detection, setDetection] = useState(existing?.detection ?? 3);
  const [cause, setCause] = useState(existing?.hazardCause ?? '');
  const [effect, setEffect] = useState(existing?.clinicalOrSafetyEffect ?? '');
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AiComplianceReview | null>(null);

  const selectIssue = (key: string) => {
    setSelectedKey(key);
    const rec = fmeaRecords.find((f) => f.issueKey === key);
    setSeverity(rec?.severity ?? 4);
    setOccurrence(rec?.occurrence ?? 3);
    setDetection(rec?.detection ?? 3);
    setCause(rec?.hazardCause ?? '');
    setEffect(rec?.clinicalOrSafetyEffect ?? '');
    setAiResult(null);
  };

  const liveRpn = severity * occurrence * detection;
  const liveLevel =
    liveRpn >= unacceptableThreshold
      ? 'UNACCEPTABLE'
      : liveRpn > maxAcceptableRpn
        ? 'ALARP'
        : 'ACCEPTABLE';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKey) return;
    setSaving(true);
    try {
      await onSaveFmea({
        issueKey: selectedKey,
        severity,
        occurrence,
        detection,
        hazardCause: cause || 'Failure mode documented during ISO 14971 safety review.',
        clinicalOrSafetyEffect: effect || 'Potential degradation of essential safety performance.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAi = async () => {
    if (!selectedKey) return;
    setAiLoading(true);
    try {
      const review = await onRunAiAudit(selectedKey);
      setAiResult(review);
    } finally {
      setAiLoading(false);
    }
  };

  const getCellBg = (s: number, o: number) => {
    const prod = s * o;
    if (prod >= 15) return '#fee2e2';
    if (prod >= 8) return '#fef3c7';
    return '#dcfce7';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="grid-2">
        {/* 5x5 Severity x Occurrence Heatmap */}
        <div className="card">
          <h3 className="card-title">
            <span>ISO 14971 Severity × Occurrence Risk Heatmap</span>
            <span className="badge badge-neutral">RPN Gate ≥ {unacceptableThreshold}</span>
          </h3>
          <div className="heatmap-grid">
            <div style={{ fontSize: 10, color: '#64748b', fontWeight: 700, alignSelf: 'center' }}>
              S \ O
            </div>
            {[1, 2, 3, 4, 5].map((o) => (
              <div
                key={`oh-${o}`}
                style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#475569', paddingBottom: 4 }}
              >
                O={o}
              </div>
            ))}

            {[5, 4, 3, 2, 1].map((s) => (
              <React.Fragment key={`row-${s}`}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  S={s}
                </div>
                {[1, 2, 3, 4, 5].map((o) => {
                  const hits = fmeaRecords.filter((f) => f.severity === s && f.occurrence === o);
                  return (
                    <div
                      key={`cell-${s}-${o}`}
                      className="heatmap-cell"
                      style={{ background: getCellBg(s, o) }}
                    >
                      {hits.length === 0 ? (
                        <span style={{ opacity: 0.35, fontSize: 10 }}>{s * o}</span>
                      ) : (
                        hits.map((h) => (
                          <button
                            key={h.issueKey}
                            type="button"
                            onClick={() => selectIssue(h.issueKey)}
                            className="mono"
                            style={{
                              border: 'none',
                              background: h.issueKey === selectedKey ? '#0f172a' : '#ffffff',
                              color: h.issueKey === selectedKey ? '#ffffff' : '#0f172a',
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '2px 5px',
                              borderRadius: 4,
                              cursor: 'pointer',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                            }}
                          >
                            {h.issueKey} ({h.rpn})
                          </button>
                        ))
                      )}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 12, fontSize: 11.5, color: '#475569' }}>
            <span>🟢 Acceptable (RPN ≤ {maxAcceptableRpn})</span>
            <span>🟡 ALARP ({maxAcceptableRpn + 1}–{unacceptableThreshold - 1})</span>
            <span>🔴 Unacceptable (≥ {unacceptableThreshold})</span>
          </div>
        </div>

        {/* FMEA Editor + Zero-Egress AI Reviewer */}
        <div className="card">
          <h3 className="card-title">
            <span>FMEA Risk Calculator &amp; Forge LLM Review</span>
            <span
              className={`badge ${
                liveLevel === 'UNACCEPTABLE'
                  ? 'badge-danger'
                  : liveLevel === 'ALARP'
                    ? 'badge-warn'
                    : 'badge-pass'
              }`}
            >
              RPN {liveRpn} · {liveLevel}
            </span>
          </h3>

          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                Select Hazard / Regulated Issue
              </label>
              <select
                className="select"
                style={{ width: '100%' }}
                value={selectedKey}
                onChange={(e) => selectIssue(e.target.value)}
              >
                {selectableIssues.map((n) => (
                  <option key={n.key} value={n.key}>
                    {n.key} [{n.artifactType}] — {n.summary.slice(0, 62)}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>Severity (1–5): {severity}</label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={severity}
                  onChange={(e) => setSeverity(Number(e.target.value))}
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>Occurrence (1–5): {occurrence}</label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={occurrence}
                  onChange={(e) => setOccurrence(Number(e.target.value))}
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600 }}>Detection (1–5): {detection}</label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={detection}
                  onChange={(e) => setDetection(Number(e.target.value))}
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                Failure Mode / Hazard Cause
              </label>
              <input
                className="input"
                style={{ width: '100%' }}
                value={cause}
                onChange={(e) => setCause(e.target.value)}
                placeholder="e.g., Pressure transducer calibration drift or firmware hang"
              />
            </div>

            <div>
              <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                Clinical / Safety Effect
              </label>
              <input
                className="input"
                style={{ width: '100%' }}
                value={effect}
                onChange={(e) => setEffect(e.target.value)}
                placeholder="e.g., Delayed occlusion alarm or unintended bolus overdose"
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              <button type="submit" className="btn btn-primary" disabled={saving || !selectedKey}>
                <Save size={14} /> {saving ? 'Saving & Hashing…' : 'Save FMEA & Log to Ledger'}
              </button>
              <button
                type="button"
                className="btn btn-indigo"
                onClick={handleAi}
                disabled={aiLoading || !selectedKey}
              >
                <Sparkles size={14} /> {aiLoading ? 'Running Zero-Egress AI…' : 'AI Hazard Review (@forge/llm)'}
              </button>
            </div>
          </form>

          {aiResult && (
            <div
              style={{
                marginTop: 14,
                padding: 12,
                borderRadius: 10,
                background: '#eef2ff',
                border: '1px solid #c7d2fe',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ color: '#312e81', fontSize: 12.5 }}>
                  AI Compliance Analysis — {aiResult.issueKey}
                </strong>
                <span className="badge badge-indigo">{aiResult.modelUsed}</span>
              </div>
              <p style={{ margin: '0 0 8px', fontSize: 12.5, color: '#1e1b4b' }}>
                {aiResult.executiveSummary}
              </p>
              {aiResult.findings.map((f, idx) => (
                <div
                  key={idx}
                  style={{
                    background: '#fff',
                    borderRadius: 6,
                    padding: '7px 10px',
                    marginBottom: 6,
                    borderLeft: `3px solid ${f.severity === 'CRITICAL' ? '#dc2626' : '#d97706'}`,
                  }}
                >
                  <div style={{ fontSize: 11.5, fontWeight: 700 }}>
                    [{f.severity}] {f.clause}
                  </div>
                  <div style={{ fontSize: 12, color: '#334155' }}>{f.finding}</div>
                  <div style={{ fontSize: 11.5, color: '#059669', marginTop: 2 }}>
                    → {f.recommendation}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Full Risk Register Table */}
      <div className="card">
        <h3 className="card-title">
          <span>Active FMEA Risk Register ({fmeaRecords.length})</span>
        </h3>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Issue</th>
                <th>S</th>
                <th>O</th>
                <th>D</th>
                <th>RPN</th>
                <th>Band</th>
                <th>Hazard Cause &amp; Safety Effect</th>
                <th>Updated By</th>
              </tr>
            </thead>
            <tbody>
              {fmeaRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ color: '#64748b', textAlign: 'center', padding: 20 }}>
                    <AlertTriangle size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                    No FMEA entries scored yet. Select a hazard above or click Load Demo Sandbox.
                  </td>
                </tr>
              ) : (
                [...fmeaRecords]
                  .sort((a, b) => b.rpn - a.rpn)
                  .map((r) => (
                    <tr key={r.issueKey} onClick={() => selectIssue(r.issueKey)} style={{ cursor: 'pointer' }}>
                      <td className="mono" style={{ fontWeight: 700 }}>{r.issueKey}</td>
                      <td>{r.severity}</td>
                      <td>{r.occurrence}</td>
                      <td>{r.detection}</td>
                      <td className="mono" style={{ fontWeight: 800 }}>{r.rpn}</td>
                      <td>
                        <span
                          className={`badge ${
                            r.riskLevel === 'UNACCEPTABLE'
                              ? 'badge-danger'
                              : r.riskLevel === 'ALARP'
                                ? 'badge-warn'
                                : 'badge-pass'
                          }`}
                        >
                          {r.riskLevel}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{r.hazardCause}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>{r.clinicalOrSafetyEffect}</div>
                      </td>
                      <td style={{ fontSize: 12, color: '#475569' }}>{r.updatedBy}</td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
