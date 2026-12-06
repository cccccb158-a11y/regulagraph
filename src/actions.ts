import { verifyLedgerChain } from './engines/ledger';
import {
  getFullReleaseGateReport,
  getIssueComplianceContext,
  publishProjectDhfToConfluence,
  recordAttestation,
  runIssueAiAudit,
} from './services/complianceOrchestrator';
import { getLedger } from './services/storage';
import { AttestationDecision, AttestationRole, ComplianceProfileId } from './types';

function extractPayload(event: any): Record<string, any> {
  if (!event) return {};
  return event.payload ?? event.inputs ?? event;
}

export async function getReleaseReadinessAction(event: any) {
  const input = extractPayload(event);
  const projectKey = String(input.projectKey || '').trim().toUpperCase();
  if (!projectKey) {
    return { error: 'projectKey is required (e.g., MED or PROJ).' };
  }
  const profile = input.profile as ComplianceProfileId | undefined;
  const report = await getFullReleaseGateReport(projectKey, profile);
  return {
    projectKey: report.projectKey,
    profile: report.profile.name,
    gateStatus: report.status,
    readinessScore: report.score,
    coveragePercent: report.traceability.coveragePercent,
    verifiedPercent: report.traceability.verifiedPercent,
    blockersCount: report.blockers.length,
    warningsCount: report.warnings.length,
    blockers: report.blockers,
    warnings: report.warnings,
    orphanRequirements: report.traceability.orphanRequirements,
    unmitigatedHazards: report.traceability.unmitigatedHazards,
    activeSuspectLinks: report.traceability.suspectLinks.map((s) => `${s.sourceKey} -> ${s.targetKey}: ${s.reason}`),
    sodConflictsCount: report.sod.conflicts.length,
    teamworkGraphConnected: report.sod.teamworkGraphConnected,
    ledgerIntegrityValid: report.ledgerVerification.valid,
    ledgerHeadHash: report.ledgerVerification.headHash,
  };
}

export async function auditIssueTraceabilityAction(event: any) {
  const input = extractPayload(event);
  const issueKey = String(input.issueKey || '').trim().toUpperCase();
  if (!issueKey) {
    return { error: 'issueKey is required (e.g., MED-1).' };
  }
  const ctx = await getIssueComplianceContext(issueKey);
  return {
    issueKey: ctx.issue.key,
    summary: ctx.issue.summary,
    artifactType: ctx.issue.artifactType,
    status: ctx.issue.status,
    upstreamKeys: ctx.node?.upstreamKeys ?? [],
    downstreamKeys: ctx.node?.downstreamKeys ?? [],
    impactRadius: ctx.impactRadius,
    isOrphan: ctx.node?.isOrphan ?? false,
    hasSuspectLinks: ctx.node?.hasSuspectLinks ?? false,
    suspectAlerts: ctx.relatedSuspects,
    fmea: ctx.fmea,
    complianceGaps: ctx.node?.gapReasons ?? [],
    recentAttestations: ctx.issueLedger.slice(0, 5),
  };
}

export async function analyzeFmeaRiskAction(event: any) {
  const input = extractPayload(event);
  const projectKey = String(input.projectKey || '').trim().toUpperCase();
  const issueKey = input.issueKey ? String(input.issueKey).trim().toUpperCase() : undefined;

  if (issueKey) {
    const aiReview = await runIssueAiAudit(issueKey);
    return aiReview;
  }
  if (!projectKey) {
    return { error: 'Provide either projectKey or issueKey to analyze FMEA risk.' };
  }
  const report = await getFullReleaseGateReport(projectKey);
  const highRisks = report.fmeaRecords
    .filter((r) => r.riskLevel !== 'ACCEPTABLE')
    .sort((a, b) => b.rpn - a.rpn);

  return {
    projectKey,
    profile: report.profile.name,
    unacceptableThreshold: report.profile.unacceptableRpnThreshold,
    totalScoredHazards: report.fmeaRecords.length,
    unmitigatedHazards: report.traceability.unmitigatedHazards,
    elevatedRiskRegister: highRisks,
  };
}

export async function checkSoDTeamworkGraphAction(event: any) {
  const input = extractPayload(event);
  const projectKey = String(input.projectKey || '').trim().toUpperCase();
  if (!projectKey) {
    return { error: 'projectKey is required.' };
  }
  const report = await getFullReleaseGateReport(projectKey);
  return {
    projectKey,
    teamworkGraphConnected: report.sod.teamworkGraphConnected,
    teamworkGraphNote: report.sod.teamworkGraphNote,
    distinctTeamsCovered: report.sod.distinctTeamsCovered,
    conflictCount: report.sod.conflicts.length,
    conflicts: report.sod.conflicts,
    contributorsAudited: report.sod.userContexts.map((u) => ({
      name: u.displayName,
      teams: u.teams.map((t) => t.displayName),
      assignedWorkItems: u.assignedWorkItemCount,
      pullRequests: u.pullRequestCount,
      source: u.source,
    })),
  };
}

export async function recordComplianceAttestationAction(event: any) {
  const input = extractPayload(event);
  const projectKey = String(input.projectKey || '').trim().toUpperCase();
  if (!projectKey) {
    return { error: 'projectKey is required.' };
  }
  const issueKey = input.issueKey ? String(input.issueKey).trim().toUpperCase() : undefined;
  const role = (input.role || 'QA_LEAD') as AttestationRole;
  const decision = (input.decision || 'APPROVED') as AttestationDecision;
  const rationale = String(input.rationale || 'Recorded via Rovo / Atlassian MCP.');

  return recordAttestation({
    projectKey,
    issueKey,
    role,
    decision,
    rationale,
  });
}

export async function verifyAuditLedgerAction(event: any) {
  const input = extractPayload(event);
  const projectKey = String(input.projectKey || '').trim().toUpperCase();
  if (!projectKey) {
    return { error: 'projectKey is required.' };
  }
  const ledger = await getLedger(projectKey);
  const verification = verifyLedgerChain(ledger);
  return {
    projectKey,
    ...verification,
    latestEntries: [...ledger].sort((a, b) => b.seq - a.seq).slice(0, 10),
  };
}

export async function publishDhfConfluenceAction(event: any) {
  const input = extractPayload(event);
  const projectKey = String(input.projectKey || '').trim().toUpperCase();
  if (!projectKey) {
    return { error: 'projectKey is required.' };
  }
  const spaceId = input.spaceId ? String(input.spaceId).trim() : undefined;
  return publishProjectDhfToConfluence(projectKey, spaceId);
}
