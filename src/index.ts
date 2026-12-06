import Resolver from '@forge/resolver';
import {
  analyzeFmeaRiskAction,
  auditIssueTraceabilityAction,
  checkSoDTeamworkGraphAction,
  getReleaseReadinessAction,
  publishDhfConfluenceAction,
  recordComplianceAttestationAction,
  verifyAuditLedgerAction,
} from './actions';
import { COMPLIANCE_PROFILES } from './engines/gate';
import { verifyLedgerChain } from './engines/ledger';
import {
  autoRemediateComplianceGap,
  getAvailableConfluenceSpaces,
  getFullReleaseGateReport,
  getIssueComplianceContext,
  publishProjectDhfToConfluence,
  recordAttestation,
  resolveSuspectLink,
  runIssueAiAudit,
  runSandboxDemoSeed,
  saveIssueFmea,
  updateIssueArtifactType,
  updateProjectProfile,
} from './services/complianceOrchestrator';
import { fetchCurrentUser } from './services/jira';
import { getLedger } from './services/storage';
import { onIssueUpdated } from './trigger';
import {
  ArtifactType,
  AttestationDecision,
  AttestationRole,
  ComplianceProfileId,
} from './types';

const resolver = new Resolver();

resolver.define('getCurrentUser', async () => {
  return fetchCurrentUser();
});

resolver.define('getProfiles', async () => {
  return Object.values(COMPLIANCE_PROFILES);
});

resolver.define('getReleaseGateReport', async ({ payload, context }) => {
  const projectKey = String(
    payload?.projectKey || context?.extension?.project?.key || ''
  ).toUpperCase();
  if (!projectKey) {
    throw new Error('Project key could not be resolved from Jira context.');
  }
  return getFullReleaseGateReport(projectKey, payload?.profileId);
});

resolver.define('setProjectProfile', async ({ payload, context }) => {
  const projectKey = String(
    payload?.projectKey || context?.extension?.project?.key || ''
  ).toUpperCase();
  const profileId = payload?.profileId as ComplianceProfileId;
  return updateProjectProfile(projectKey, profileId);
});

resolver.define('getIssueCompliance', async ({ payload, context }) => {
  const issueKey = String(
    payload?.issueKey || context?.extension?.issue?.key || ''
  ).toUpperCase();
  if (!issueKey) {
    throw new Error('Issue key could not be resolved from Jira context.');
  }
  return getIssueComplianceContext(issueKey);
});

resolver.define('saveFmea', async ({ payload, context }) => {
  const issueKey = String(
    payload?.issueKey || context?.extension?.issue?.key || ''
  ).toUpperCase();
  const projectKey = String(
    payload?.projectKey || issueKey.split('-')[0] || context?.extension?.project?.key || ''
  ).toUpperCase();
  return saveIssueFmea({
    projectKey,
    issueKey,
    severity: Number(payload.severity),
    occurrence: Number(payload.occurrence),
    detection: Number(payload.detection),
    hazardCause: String(payload.hazardCause || ''),
    clinicalOrSafetyEffect: String(payload.clinicalOrSafetyEffect || ''),
  });
});

resolver.define('setArtifactType', async ({ payload, context }) => {
  const issueKey = String(
    payload?.issueKey || context?.extension?.issue?.key || ''
  ).toUpperCase();
  const projectKey = String(
    payload?.projectKey || issueKey.split('-')[0] || context?.extension?.project?.key || ''
  ).toUpperCase();
  return updateIssueArtifactType(projectKey, issueKey, payload.artifactType as ArtifactType);
});

resolver.define('resolveSuspect', async ({ payload, context }) => {
  const projectKey = String(
    payload?.projectKey || context?.extension?.project?.key || ''
  ).toUpperCase();
  return resolveSuspectLink({
    projectKey,
    sourceKey: String(payload.sourceKey).toUpperCase(),
    targetKey: String(payload.targetKey).toUpperCase(),
    resolutionNote: String(payload.resolutionNote || ''),
  });
});

resolver.define('recordAttestation', async ({ payload, context }) => {
  const projectKey = String(
    payload?.projectKey || context?.extension?.project?.key || ''
  ).toUpperCase();
  return recordAttestation({
    projectKey,
    issueKey: payload?.issueKey ? String(payload.issueKey).toUpperCase() : undefined,
    role: (payload?.role || 'QA_LEAD') as AttestationRole,
    decision: (payload?.decision || 'APPROVED') as AttestationDecision,
    rationale: String(payload?.rationale || ''),
    allowSelfApprovalWaiver: Boolean(payload?.allowSelfApprovalWaiver),
  });
});

resolver.define('verifyLedger', async ({ payload, context }) => {
  const projectKey = String(
    payload?.projectKey || context?.extension?.project?.key || ''
  ).toUpperCase();
  const ledger = await getLedger(projectKey);
  return {
    verification: verifyLedgerChain(ledger),
    entries: [...ledger].sort((a, b) => b.seq - a.seq),
  };
});

resolver.define('runAiAudit', async ({ payload, context }) => {
  const issueKey = String(
    payload?.issueKey || context?.extension?.issue?.key || ''
  ).toUpperCase();
  return runIssueAiAudit(issueKey);
});

resolver.define('seedDemoData', async ({ payload, context }) => {
  const projectKey = String(
    payload?.projectKey || context?.extension?.project?.key || ''
  ).toUpperCase();
  return runSandboxDemoSeed(projectKey);
});

resolver.define('autoRemediateGap', async ({ payload, context }) => {
  const projectKey = String(
    payload?.projectKey || context?.extension?.project?.key || ''
  ).toUpperCase();
  return autoRemediateComplianceGap({
    projectKey,
    issueKey: String(payload?.issueKey || '').toUpperCase(),
    gapKind:
      payload?.gapKind === 'UNMITIGATED_HAZARD' ? 'UNMITIGATED_HAZARD' : 'ORPHAN_REQUIREMENT',
  });
});

resolver.define('getConfluenceSpaces', async () => {
  return getAvailableConfluenceSpaces();
});

resolver.define('publishDhfConfluence', async ({ payload, context }) => {
  const projectKey = String(
    payload?.projectKey || context?.extension?.project?.key || ''
  ).toUpperCase();
  return publishProjectDhfToConfluence(
    projectKey,
    payload?.spaceId ? String(payload.spaceId) : undefined
  );
});

resolver.define('invokeMcpToolPreview', async ({ payload, context }) => {
  const projectKey = String(
    payload?.projectKey || context?.extension?.project?.key || ''
  ).toUpperCase();
  const tool = String(payload?.tool || '');
  const args = { projectKey, ...(payload?.args || {}) };
  switch (tool) {
    case 'get-release-readiness':
      return getReleaseReadinessAction(args);
    case 'audit-issue-traceability':
      return auditIssueTraceabilityAction(args);
    case 'analyze-fmea-risk':
      return analyzeFmeaRiskAction(args);
    case 'check-sod-teamwork-graph':
      return checkSoDTeamworkGraphAction(args);
    case 'record-compliance-attestation':
      return recordComplianceAttestationAction(args);
    case 'verify-audit-ledger':
      return verifyAuditLedgerAction(args);
    case 'publish-dhf-confluence':
      return publishDhfConfluenceAction(args);
    default:
      throw new Error(`Unknown MCP tool: ${tool}`);
  }
});

export const handler = resolver.getDefinitions();
export {
  analyzeFmeaRiskAction,
  auditIssueTraceabilityAction,
  checkSoDTeamworkGraphAction,
  getReleaseReadinessAction,
  onIssueUpdated,
  publishDhfConfluenceAction,
  recordComplianceAttestationAction,
  verifyAuditLedgerAction,
};
