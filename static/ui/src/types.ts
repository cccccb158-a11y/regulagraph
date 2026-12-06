export type ArtifactType =
  | 'REQUIREMENT'
  | 'HAZARD'
  | 'MITIGATION'
  | 'DESIGN'
  | 'VERIFICATION'
  | 'CAPA'
  | 'OTHER';

export type ComplianceProfileId =
  | 'MEDTECH_IEC62304'
  | 'AUTOMOTIVE_ISO26262'
  | 'FINTECH_SOX';

export interface ComplianceProfile {
  id: ComplianceProfileId;
  name: string;
  standards: string[];
  description: string;
  maxAcceptableRpn: number;
  unacceptableRpnThreshold: number;
  minRequiredSignatures: number;
}

export interface FmeaRecord {
  issueKey: string;
  severity: number;
  occurrence: number;
  detection: number;
  rpn: number;
  riskLevel: 'ACCEPTABLE' | 'ALARP' | 'UNACCEPTABLE';
  hazardCause: string;
  clinicalOrSafetyEffect: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SuspectLinkRecord {
  id: string;
  sourceKey: string;
  sourceUpdated: string;
  targetKey: string;
  targetUpdated: string;
  reason: string;
  detectedVia: 'TIMESTAMP_DRIFT' | 'JIRA_UPDATE_TRIGGER';
  detectedAt: string;
  resolved: boolean;
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface TraceEdge {
  from: string;
  to: string;
  relation: string;
  suspect: boolean;
}

export interface TraceNodeSummary {
  key: string;
  summary: string;
  artifactType: ArtifactType;
  status: string;
  statusCategory: 'new' | 'indeterminate' | 'done';
  assigneeName: string;
  assigneeAccountId: string | null;
  reporterName: string;
  reporterAccountId: string | null;
  updated: string;
  upstreamKeys: string[];
  downstreamKeys: string[];
  isOrphan: boolean;
  hasSuspectLinks: boolean;
  fmea?: FmeaRecord;
  gapReasons: string[];
}

export interface TraceabilityAnalysis {
  nodes: TraceNodeSummary[];
  edges: TraceEdge[];
  orphanRequirements: string[];
  unmitigatedHazards: string[];
  unverifiedRequirements: string[];
  suspectLinks: SuspectLinkRecord[];
  cycles: string[][];
  coveragePercent: number;
  verifiedPercent: number;
  countsByType: Record<ArtifactType, number>;
}

export interface TeamworkGraphUserContext {
  accountId: string;
  displayName: string;
  teams: Array<{ id: string; displayName: string }>;
  assignedWorkItemCount: number;
  pullRequestCount: number;
  pullRequestTitles: string[];
  source: 'TEAMWORK_GRAPH_LIVE' | 'JIRA_CONTEXT_FALLBACK';
}

export interface SoDConflict {
  id: string;
  severity: 'HIGH' | 'MEDIUM';
  ruleCode: string;
  actorAccountId: string;
  actorName: string;
  involvedKeys: string[];
  description: string;
  evidenceSource: string;
}

export interface SoDAnalysis {
  conflicts: SoDConflict[];
  teamworkGraphConnected: boolean;
  teamworkGraphNote: string;
  userContexts: TeamworkGraphUserContext[];
  distinctTeamsCovered: string[];
}

export type AttestationRole =
  | 'QA_LEAD'
  | 'REGULATORY_AFFAIRS'
  | 'ENGINEERING_LEAD'
  | 'CLINICAL_SAFETY'
  | 'SYSTEM_TRIGGER';

export type AttestationDecision =
  | 'APPROVED'
  | 'REJECTED'
  | 'WAIVER_GRANTED'
  | 'SUSPECT_FLAGGED'
  | 'SUSPECT_RESOLVED'
  | 'FMEA_UPDATED'
  | 'AUTO_REMEDIATED'
  | 'DHF_PUBLISHED';

export interface LedgerEntry {
  seq: number;
  id: string;
  projectKey: string;
  issueKey?: string;
  timestamp: string;
  actorAccountId: string;
  actorName: string;
  role: AttestationRole;
  decision: AttestationDecision;
  rationale: string;
  prevHash: string;
  entryHash: string;
}

export interface LedgerVerificationResult {
  valid: boolean;
  totalEntries: number;
  headHash: string;
  brokenAtSeq: number | null;
  checkedAt: string;
  details: string;
}

export interface GateBlocker {
  id: string;
  severity: 'BLOCKER' | 'WARNING';
  category: string;
  title: string;
  detail: string;
  relatedKeys: string[];
}

export interface ReleaseGateReport {
  projectKey: string;
  profile: ComplianceProfile;
  evaluatedAt: string;
  status: 'PASS' | 'CONDITIONAL' | 'BLOCKED';
  score: number;
  blockers: GateBlocker[];
  warnings: GateBlocker[];
  traceability: TraceabilityAnalysis;
  fmeaRecords: FmeaRecord[];
  sod: SoDAnalysis;
  ledgerVerification: LedgerVerificationResult;
  recentLedger: LedgerEntry[];
  signatureCount: number;
}

export interface AiComplianceReview {
  mode: 'FORGE_LLM_CLAUDE' | 'DETERMINISTIC_REGULATORY_ENGINE';
  modelUsed: string;
  issueKey?: string;
  projectKey: string;
  generatedAt: string;
  executiveSummary: string;
  findings: Array<{
    severity: 'CRITICAL' | 'MAJOR' | 'MINOR';
    clause: string;
    finding: string;
    recommendation: string;
  }>;
  suggestedControls: string[];
}

export interface IssueComplianceContext {
  projectKey: string;
  profile: ComplianceProfile;
  issue: {
    key: string;
    summary: string;
    description: string;
    status: string;
    artifactType: ArtifactType;
    assignee: { accountId: string; displayName: string } | null;
    links: Array<{ relationLabel: string; targetKey: string; targetSummary: string; targetStatus: string }>;
  };
  node: TraceNodeSummary | null;
  fmea: FmeaRecord | null;
  impactRadius: string[];
  relatedSuspects: SuspectLinkRecord[];
  issueLedger: LedgerEntry[];
  ledgerVerification: LedgerVerificationResult;
}
