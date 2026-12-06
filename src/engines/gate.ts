import {
  ComplianceProfile,
  ComplianceProfileId,
  FmeaRecord,
  GateBlocker,
  LedgerEntry,
  NormalizedIssue,
  ReleaseGateReport,
  SoDAnalysis,
  SuspectLinkRecord,
} from '../types';
import { verifyLedgerChain } from './ledger';
import { analyzeTraceability } from './traceability';

export const COMPLIANCE_PROFILES: Record<ComplianceProfileId, ComplianceProfile> = {
  MEDTECH_IEC62304: {
    id: 'MEDTECH_IEC62304',
    name: 'MedTech / Medical Device (FDA 21 CFR 820 & Part 11 / ISO 13485 / IEC 62304)',
    standards: ['IEC 62304', 'ISO 14971', 'ISO 13485', 'FDA 21 CFR Part 11'],
    description:
      'Strict Class II/III medical device software release gate requiring full bi-directional traceability, zero unmitigated high-RPN hazards, suspect-link closure, and Segregation of Duties.',
    maxAcceptableRpn: 15,
    unacceptableRpnThreshold: 45,
    requireVerificationForRequirements: true,
    requireMitigationForHighRiskHazards: true,
    blockOnSuspectLinks: true,
    blockOnSoDConflicts: true,
    minRequiredSignatures: 1,
  },
  AUTOMOTIVE_ISO26262: {
    id: 'AUTOMOTIVE_ISO26262',
    name: 'Automotive Functional Safety (ISO 26262 ASIL-B/C/D & ASPICE)',
    standards: ['ISO 26262', 'ASPICE SWE.4–6', 'ISO/SAE 21434'],
    description:
      'V-Model safety gate enforcing requirement-to-verification traceability, FMEA safety mechanisms, and independent verification sign-off.',
    maxAcceptableRpn: 18,
    unacceptableRpnThreshold: 40,
    requireVerificationForRequirements: true,
    requireMitigationForHighRiskHazards: true,
    blockOnSuspectLinks: true,
    blockOnSoDConflicts: true,
    minRequiredSignatures: 1,
  },
  FINTECH_SOX: {
    id: 'FINTECH_SOX',
    name: 'FinTech & Banking Change Governance (SOX 404 / DORA / PCI-DSS)',
    standards: ['SOX 404', 'EU DORA', 'PCI-DSS v4.0'],
    description:
      'Financial production-release control enforcing strict Segregation of Duties between code/requirement authors and QA/Release approvers plus tamper-evident audit trails.',
    maxAcceptableRpn: 20,
    unacceptableRpnThreshold: 50,
    requireVerificationForRequirements: true,
    requireMitigationForHighRiskHazards: false,
    blockOnSuspectLinks: true,
    blockOnSoDConflicts: true,
    minRequiredSignatures: 1,
  },
};

export function getComplianceProfile(id?: string): ComplianceProfile {
  if (id && id in COMPLIANCE_PROFILES) {
    return COMPLIANCE_PROFILES[id as ComplianceProfileId];
  }
  return COMPLIANCE_PROFILES.MEDTECH_IEC62304;
}

export function evaluateReleaseGate(params: {
  projectKey: string;
  profileId?: ComplianceProfileId;
  issues: NormalizedIssue[];
  fmeaRecords: FmeaRecord[];
  storedSuspects: SuspectLinkRecord[];
  sod: SoDAnalysis;
  ledger: LedgerEntry[];
}): ReleaseGateReport {
  const profile = getComplianceProfile(params.profileId);
  const fmeaMap = new Map<string, FmeaRecord>();
  for (const rec of params.fmeaRecords) {
    fmeaMap.set(rec.issueKey, rec);
  }

  const traceability = analyzeTraceability(
    params.issues,
    fmeaMap,
    params.storedSuspects,
    profile.unacceptableRpnThreshold
  );
  const ledgerVerification = verifyLedgerChain(params.ledger);

  const blockers: GateBlocker[] = [];
  const warnings: GateBlocker[] = [];

  // 1. Orphan Requirements
  if (traceability.orphanRequirements.length > 0) {
    blockers.push({
      id: 'blk-orphan-reqs',
      severity: 'BLOCKER',
      category: 'TRACEABILITY',
      title: `${traceability.orphanRequirements.length} Orphan Requirement(s) Without Traceability`,
      detail: `Requirements ${traceability.orphanRequirements.join(', ')} have no downstream Design, Mitigation, or Verification links.`,
      relatedKeys: traceability.orphanRequirements,
    });
  }

  // 2. Unverified Requirements
  const nonOrphanUnverified = traceability.unverifiedRequirements.filter(
    (k) => !traceability.orphanRequirements.includes(k)
  );
  if (nonOrphanUnverified.length > 0) {
    const item: GateBlocker = {
      id: 'blk-unverified-reqs',
      severity: profile.requireVerificationForRequirements ? 'BLOCKER' : 'WARNING',
      category: 'TRACEABILITY',
      title: `${nonOrphanUnverified.length} Requirement(s) Missing Passing Verification`,
      detail: `Requirements ${nonOrphanUnverified.join(', ')} are not backed by a completed Verification test.`,
      relatedKeys: nonOrphanUnverified,
    };
    if (item.severity === 'BLOCKER') blockers.push(item);
    else warnings.push(item);
  }

  // 3. Unacceptable / Unmitigated FMEA Hazards
  const unacceptableHazards = params.fmeaRecords.filter(
    (f) => f.rpn >= profile.unacceptableRpnThreshold
  );
  if (traceability.unmitigatedHazards.length > 0) {
    const item: GateBlocker = {
      id: 'blk-unmitigated-hazards',
      severity: profile.requireMitigationForHighRiskHazards ? 'BLOCKER' : 'WARNING',
      category: 'FMEA',
      title: `${traceability.unmitigatedHazards.length} Unmitigated Safety Hazard(s)`,
      detail: `Hazards ${traceability.unmitigatedHazards.join(', ')} lack linked Risk Control / Mitigation issues.`,
      relatedKeys: traceability.unmitigatedHazards,
    };
    if (item.severity === 'BLOCKER') blockers.push(item);
    else warnings.push(item);
  } else if (unacceptableHazards.length > 0) {
    warnings.push({
      id: 'warn-high-rpn',
      severity: 'WARNING',
      category: 'FMEA',
      title: `${unacceptableHazards.length} High-RPN Hazard(s) Require Residual Risk Review`,
      detail: `Hazards ${unacceptableHazards.map((h) => `${h.issueKey} (RPN=${h.rpn})`).join(', ')} are mitigated but remain ≥ ${profile.unacceptableRpnThreshold}.`,
      relatedKeys: unacceptableHazards.map((h) => h.issueKey),
    });
  }

  // 4. Suspect Links / Change Drift
  if (traceability.suspectLinks.length > 0) {
    const item: GateBlocker = {
      id: 'blk-suspect-links',
      severity: profile.blockOnSuspectLinks ? 'BLOCKER' : 'WARNING',
      category: 'SUSPECT_DRIFT',
      title: `${traceability.suspectLinks.length} Active Suspect / Drifted Trace Link(s)`,
      detail: traceability.suspectLinks
        .map((s) => `${s.sourceKey} → ${s.targetKey}`)
        .join('; '),
      relatedKeys: Array.from(
        new Set(traceability.suspectLinks.flatMap((s) => [s.sourceKey, s.targetKey]))
      ),
    };
    if (item.severity === 'BLOCKER') blockers.push(item);
    else warnings.push(item);
  }

  // 5. Segregation of Duties Conflicts
  const highSoD = params.sod.conflicts.filter((c) => c.severity === 'HIGH');
  const medSoD = params.sod.conflicts.filter((c) => c.severity === 'MEDIUM');
  if (highSoD.length > 0) {
    const item: GateBlocker = {
      id: 'blk-sod-high',
      severity: profile.blockOnSoDConflicts ? 'BLOCKER' : 'WARNING',
      category: 'SOD',
      title: `${highSoD.length} High-Severity Segregation of Duties (SoD) Conflict(s)`,
      detail: highSoD.map((c) => c.description).join(' | '),
      relatedKeys: Array.from(new Set(highSoD.flatMap((c) => c.involvedKeys))),
    };
    if (item.severity === 'BLOCKER') blockers.push(item);
    else warnings.push(item);
  }
  if (medSoD.length > 0) {
    warnings.push({
      id: 'warn-sod-med',
      severity: 'WARNING',
      category: 'SOD',
      title: `${medSoD.length} Advisory Segregation of Duties Notice(s)`,
      detail: medSoD.map((c) => c.description).join(' | '),
      relatedKeys: Array.from(new Set(medSoD.flatMap((c) => c.involvedKeys))),
    });
  }

  // 6. Ledger Integrity & Signatures
  if (!ledgerVerification.valid) {
    blockers.push({
      id: 'blk-ledger-tampered',
      severity: 'BLOCKER',
      category: 'SIGNATURE',
      title: '21 CFR Part 11 Audit Ledger Integrity Failure',
      detail: ledgerVerification.details,
      relatedKeys: [],
    });
  }

  const approvedSignatures = params.ledger.filter((e) => e.decision === 'APPROVED');
  if (approvedSignatures.length < profile.minRequiredSignatures) {
    warnings.push({
      id: 'warn-missing-signature',
      severity: 'WARNING',
      category: 'SIGNATURE',
      title: `Release E-Signature Required (${approvedSignatures.length}/${profile.minRequiredSignatures})`,
      detail: `At least ${profile.minRequiredSignatures} verified 21 CFR Part 11 APPROVED signature is required before final release.`,
      relatedKeys: [],
    });
  }

  // Deterministic Readiness Score (0–100)
  let score = 100;
  score -= Math.min(30, traceability.orphanRequirements.length * 15);
  score -= Math.min(20, nonOrphanUnverified.length * 8);
  score -= Math.min(25, traceability.unmitigatedHazards.length * 15);
  score -= Math.min(20, traceability.suspectLinks.length * 12);
  score -= Math.min(20, highSoD.length * 12);
  score -= Math.min(10, medSoD.length * 4);
  if (!ledgerVerification.valid) score = 0;
  if (approvedSignatures.length < profile.minRequiredSignatures) score -= 5;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const status: ReleaseGateReport['status'] =
    blockers.length > 0
      ? 'BLOCKED'
      : warnings.length > 0
        ? 'CONDITIONAL'
        : 'PASS';

  return {
    projectKey: params.projectKey,
    profile,
    evaluatedAt: new Date().toISOString(),
    status,
    score,
    blockers,
    warnings,
    traceability,
    fmeaRecords: params.fmeaRecords,
    sod: params.sod,
    ledgerVerification,
    recentLedger: [...params.ledger].sort((a, b) => b.seq - a.seq).slice(0, 25),
    signatureCount: approvedSignatures.length,
  };
}
