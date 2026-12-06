import { AiComplianceReview, ComplianceProfile, FmeaRecord, NormalizedIssue } from '../types';

export function clampScore(value: number): number {
  const n = Math.round(Number(value));
  if (Number.isNaN(n)) return 1;
  return Math.max(1, Math.min(5, n));
}

export function computeRiskLevel(
  rpn: number,
  maxAcceptable = 15,
  unacceptableThreshold = 45
): 'ACCEPTABLE' | 'ALARP' | 'UNACCEPTABLE' {
  if (rpn >= unacceptableThreshold) return 'UNACCEPTABLE';
  if (rpn > maxAcceptable) return 'ALARP';
  return 'ACCEPTABLE';
}

export function buildFmeaRecord(params: {
  issueKey: string;
  severity: number;
  occurrence: number;
  detection: number;
  hazardCause: string;
  clinicalOrSafetyEffect: string;
  updatedBy: string;
  maxAcceptableRpn?: number;
  unacceptableRpnThreshold?: number;
}): FmeaRecord {
  const severity = clampScore(params.severity);
  const occurrence = clampScore(params.occurrence);
  const detection = clampScore(params.detection);
  const rpn = severity * occurrence * detection;
  return {
    issueKey: params.issueKey,
    severity,
    occurrence,
    detection,
    rpn,
    riskLevel: computeRiskLevel(
      rpn,
      params.maxAcceptableRpn ?? 15,
      params.unacceptableRpnThreshold ?? 45
    ),
    hazardCause: params.hazardCause.trim(),
    clinicalOrSafetyEffect: params.clinicalOrSafetyEffect.trim(),
    updatedAt: new Date().toISOString(),
    updatedBy: params.updatedBy,
  };
}

/**
 * Deterministic ISO 14971 / IEC 62304 / ISO 26262 heuristic analyzer.
 * Always available even without LLM entitlement, and also augments LLM context.
 */
export function runDeterministicComplianceReview(
  projectKey: string,
  profile: ComplianceProfile,
  issue: NormalizedIssue,
  fmea?: FmeaRecord
): AiComplianceReview {
  const findings: AiComplianceReview['findings'] = [];
  const suggestedControls: string[] = [];
  const text = `${issue.summary} ${issue.description}`.trim();
  const lower = text.toLowerCase();

  // 1. Ambiguous / weak requirement language check (IEC 62304 / ISO 29148)
  const weakTerms = ['fast', 'quickly', 'user-friendly', 'appropriate', 'asap', 'etc', 'roughly', 'approximately', 'properly'];
  const matchedWeak = weakTerms.filter((t) => new RegExp(`\\b${t}\\b`, 'i').test(lower));
  if (issue.artifactType === 'REQUIREMENT' && matchedWeak.length > 0) {
    findings.push({
      severity: 'MAJOR',
      clause: `${profile.standards[0]} — Requirement Verifiability`,
      finding: `Ambiguous non-testable terms detected (${matchedWeak.join(', ')}). Auditors require measurable acceptance bounds.`,
      recommendation: 'Replace subjective language with numeric tolerances (e.g., latency ≤ 50 ms, dosage accuracy ±2%).',
    });
  }

  // 2. Missing quantitative acceptance criteria
  const hasNumericBound = /\d+\s*(ms|s|sec|ml|mg|%|v|ma|hz|c|°c|bar|kpa|min|hr|hours|bytes|mb|ppm)/i.test(text);
  if (issue.artifactType === 'REQUIREMENT' && !hasNumericBound) {
    findings.push({
      severity: 'MINOR',
      clause: `${profile.standards[0]} — Quantitative Acceptance Criteria`,
      finding: 'No measurable physical or timing threshold with engineering units found in summary/description.',
      recommendation: 'Add explicit boundary values, tolerances, and pass/fail verification criteria.',
    });
  }

  // 3. Description completeness
  if (issue.description.trim().length < 40) {
    findings.push({
      severity: 'MAJOR',
      clause: 'FDA 21 CFR 820.30 / ISO 13485 §7.3 — Design Input Completeness',
      finding: 'Artifact description is under 40 characters and insufficient for independent audit review.',
      recommendation: 'Document operational context, safety boundary conditions, and objective verification criteria.',
    });
  }

  // 4. Hazard FMEA scrutiny
  if (issue.artifactType === 'HAZARD') {
    if (!fmea) {
      findings.push({
        severity: 'CRITICAL',
        clause: 'ISO 14971 §5–§6 — Risk Estimation Missing',
        finding: 'Hazard item has no recorded Severity, Occurrence, and Detection (FMEA RPN) assessment.',
        recommendation: 'Score Severity (1–5), Occurrence (1–5), and Detection (1–5) in the RegulaGraph FMEA panel.',
      });
    } else if (fmea.riskLevel === 'UNACCEPTABLE') {
      findings.push({
        severity: 'CRITICAL',
        clause: 'ISO 14971 §7 — Mandatory Risk Control',
        finding: `Calculated RPN=${fmea.rpn} (S=${fmea.severity}, O=${fmea.occurrence}, D=${fmea.detection}) exceeds unacceptable threshold (${profile.unacceptableRpnThreshold}).`,
        recommendation: 'Link an inherent-safety or protective-measure Mitigation issue and verify residual risk reduction.',
      });
      suggestedControls.push(
        'Inherent safety by design: enforce hardware/firmware hard clamp bounds before actuation.',
        'Protective measure: add independent watchdog timer + redundant sensor cross-check.',
        'Information for safety: log auditable fault alarms with fail-safe halt state.'
      );
    } else if (fmea.riskLevel === 'ALARP') {
      findings.push({
        severity: 'MAJOR',
        clause: 'ISO 14971 §7.4 — ALARP Residual Risk Justification',
        finding: `RPN=${fmea.rpn} falls in ALARP zone (${profile.maxAcceptableRpn + 1}–${profile.unacceptableRpnThreshold - 1}).`,
        recommendation: 'Document risk-benefit rationale or add automated detection test to drive Detection score ≤ 2.',
      });
      suggestedControls.push('Add automated boundary fault-injection test to improve Detection rating.');
    }
  }

  // 5. Link traceability gap check
  if (issue.links.length === 0) {
    findings.push({
      severity: 'CRITICAL',
      clause: `${profile.standards[0]} — Bi-Directional Traceability`,
      finding: 'Zero Jira issue links attached. This artifact is completely isolated from the traceability matrix.',
      recommendation: 'Link upstream Requirements/Hazards and downstream Design/Mitigation/Verification artifacts.',
    });
  }

  if (suggestedControls.length === 0) {
    suggestedControls.push(
      'Ensure independent QA reviewer (different from author) verifies test protocol execution.',
      'Record a 21 CFR Part 11 cryptographic attestation once all linked checks pass.'
    );
  }

  const criticalCount = findings.filter((f) => f.severity === 'CRITICAL').length;
  const majorCount = findings.filter((f) => f.severity === 'MAJOR').length;
  const executiveSummary =
    findings.length === 0
      ? `${issue.key} (${issue.artifactType}) meets baseline ${profile.name} deterministic quality checks with measurable criteria and traceability links.`
      : `${issue.key} (${issue.artifactType}) flagged ${criticalCount} critical and ${majorCount} major compliance gap(s) under ${profile.name}. Address highlighted clauses prior to release sign-off.`;

  return {
    mode: 'DETERMINISTIC_REGULATORY_ENGINE',
    modelUsed: 'RegulaGraph Deterministic ISO/IEC Rule Engine v1',
    issueKey: issue.key,
    projectKey,
    generatedAt: new Date().toISOString(),
    executiveSummary,
    findings,
    suggestedControls,
  };
}
