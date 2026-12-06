import { buildFmeaRecord } from '../engines/fmea';
import { evaluateReleaseGate, getComplianceProfile } from '../engines/gate';
import { createNextLedgerEntry, verifyLedgerChain } from '../engines/ledger';
import { analyzeSegregationOfDuties } from '../engines/sod';
import { analyzeTraceability, getImpactRadius } from '../engines/traceability';
import {
  AiComplianceReview,
  ArtifactType,
  AttestationDecision,
  AttestationRole,
  ComplianceProfileId,
  FmeaRecord,
  LedgerEntry,
  LedgerVerificationResult,
  ReleaseGateReport,
  SuspectLinkRecord,
} from '../types';
import { runZeroEgressAiReview } from './ai';
import {
  listConfluenceSpaces,
  publishDhfPageToConfluence,
} from './confluence';
import {
  createLinkedComplianceArtifactInJira,
  fetchCurrentUser,
  fetchProjectIssues,
  fetchSingleIssue,
  postAuditCommentToJira,
  seedRegulatorySandboxInJira,
} from './jira';
import {
  getArtifactOverrides,
  getFmeaMap,
  getLedger,
  getProjectConfig,
  getSuspectLinks,
  saveLedger,
  saveSuspectLinks,
  setArtifactOverride,
  setProjectConfig,
  upsertFmeaRecord,
} from './storage';
import { fetchTeamworkGraphContexts } from './teamworkGraph';

export async function getFullReleaseGateReport(
  projectKey: string,
  overrideProfileId?: ComplianceProfileId,
  useAppAuth = false
): Promise<ReleaseGateReport> {
  const [config, fmeaObj, storedSuspects, ledger, overrides] = await Promise.all([
    getProjectConfig(projectKey),
    getFmeaMap(projectKey),
    getSuspectLinks(projectKey),
    getLedger(projectKey),
    getArtifactOverrides(projectKey),
  ]);

  const profileId = overrideProfileId ?? config.profileId;
  const profile = getComplianceProfile(profileId);
  const issues = await fetchProjectIssues(projectKey, overrides, useAppAuth);
  const fmeaRecords = Object.values(fmeaObj);

  const fmeaMap = new Map<string, FmeaRecord>();
  for (const r of fmeaRecords) fmeaMap.set(r.issueKey, r);

  const tracePreview = analyzeTraceability(
    issues,
    fmeaMap,
    storedSuspects,
    profile.unacceptableRpnThreshold
  );

  const twg = await fetchTeamworkGraphContexts(issues, useAppAuth);
  const sod = analyzeSegregationOfDuties(
    issues,
    tracePreview.edges,
    ledger,
    twg.userContexts,
    twg.connected,
    twg.note
  );

  return evaluateReleaseGate({
    projectKey,
    profileId,
    issues,
    fmeaRecords,
    storedSuspects,
    sod,
    ledger,
  });
}

export async function getIssueComplianceContext(issueKey: string) {
  const projectKey = issueKey.split('-')[0].toUpperCase();
  const [config, fmeaObj, storedSuspects, ledger, overrides] = await Promise.all([
    getProjectConfig(projectKey),
    getFmeaMap(projectKey),
    getSuspectLinks(projectKey),
    getLedger(projectKey),
    getArtifactOverrides(projectKey),
  ]);

  const profile = getComplianceProfile(config.profileId);
  const [issue, projectIssues] = await Promise.all([
    fetchSingleIssue(issueKey, overrides),
    fetchProjectIssues(projectKey, overrides),
  ]);

  const fmeaRecords = Object.values(fmeaObj);
  const fmeaMap = new Map<string, FmeaRecord>();
  for (const r of fmeaRecords) fmeaMap.set(r.issueKey, r);

  const traceability = analyzeTraceability(
    projectIssues,
    fmeaMap,
    storedSuspects,
    profile.unacceptableRpnThreshold
  );

  const node = traceability.nodes.find((n) => n.key === issueKey) ?? null;
  const impactRadius = getImpactRadius(issueKey, traceability.edges);
  const relatedSuspects = traceability.suspectLinks.filter(
    (s) => s.sourceKey === issueKey || s.targetKey === issueKey
  );
  const issueLedger = ledger.filter((e) => e.issueKey === issueKey).sort((a, b) => b.seq - a.seq);

  return {
    projectKey,
    profile,
    issue,
    node,
    fmea: fmeaObj[issueKey] ?? null,
    impactRadius,
    relatedSuspects,
    issueLedger,
    ledgerVerification: verifyLedgerChain(ledger),
  };
}

export async function saveIssueFmea(params: {
  projectKey: string;
  issueKey: string;
  severity: number;
  occurrence: number;
  detection: number;
  hazardCause: string;
  clinicalOrSafetyEffect: string;
}): Promise<{ record: FmeaRecord; ledgerEntry: LedgerEntry }> {
  const [config, user, ledger] = await Promise.all([
    getProjectConfig(params.projectKey),
    fetchCurrentUser(),
    getLedger(params.projectKey),
  ]);
  const profile = getComplianceProfile(config.profileId);

  const record = buildFmeaRecord({
    issueKey: params.issueKey,
    severity: params.severity,
    occurrence: params.occurrence,
    detection: params.detection,
    hazardCause: params.hazardCause,
    clinicalOrSafetyEffect: params.clinicalOrSafetyEffect,
    updatedBy: user.displayName,
    maxAcceptableRpn: profile.maxAcceptableRpn,
    unacceptableRpnThreshold: profile.unacceptableRpnThreshold,
  });

  await upsertFmeaRecord(params.projectKey, record);

  const entry = createNextLedgerEntry(ledger, {
    projectKey: params.projectKey,
    issueKey: params.issueKey,
    actorAccountId: user.accountId,
    actorName: user.displayName,
    role: 'CLINICAL_SAFETY',
    decision: 'FMEA_UPDATED',
    rationale: `FMEA scored S=${record.severity} × O=${record.occurrence} × D=${record.detection} => RPN=${record.rpn} (${record.riskLevel}).`,
    metadata: { rpn: record.rpn, riskLevel: record.riskLevel },
  });
  await saveLedger(params.projectKey, [...ledger, entry]);

  return { record, ledgerEntry: entry };
}

export async function resolveSuspectLink(params: {
  projectKey: string;
  sourceKey: string;
  targetKey: string;
  resolutionNote: string;
}): Promise<{ resolved: SuspectLinkRecord; ledgerEntry: LedgerEntry }> {
  const [user, suspects, ledger] = await Promise.all([
    fetchCurrentUser(),
    getSuspectLinks(params.projectKey),
    getLedger(params.projectKey),
  ]);

  const now = new Date().toISOString();
  const id = `suspect-${params.sourceKey}-${params.targetKey}`;
  const idx = suspects.findIndex(
    (s) => s.sourceKey === params.sourceKey && s.targetKey === params.targetKey
  );

  const updated: SuspectLinkRecord = {
    id,
    sourceKey: params.sourceKey,
    sourceUpdated: idx >= 0 ? suspects[idx].sourceUpdated : now,
    targetKey: params.targetKey,
    targetUpdated: now,
    reason: idx >= 0 ? suspects[idx].reason : 'Suspect drift alert acknowledged and re-verified.',
    detectedVia: idx >= 0 ? suspects[idx].detectedVia : 'TIMESTAMP_DRIFT',
    detectedAt: idx >= 0 ? suspects[idx].detectedAt : now,
    resolved: true,
    resolvedBy: user.displayName,
    resolvedAt: now,
    resolutionNote: params.resolutionNote.trim() || 'Re-verified against updated requirement.',
  };

  const nextSuspects = [...suspects];
  if (idx >= 0) nextSuspects[idx] = updated;
  else nextSuspects.push(updated);
  await saveSuspectLinks(params.projectKey, nextSuspects);

  const entry = createNextLedgerEntry(ledger, {
    projectKey: params.projectKey,
    issueKey: params.targetKey,
    actorAccountId: user.accountId,
    actorName: user.displayName,
    role: 'QA_LEAD',
    decision: 'SUSPECT_RESOLVED',
    rationale: `Resolved suspect link ${params.sourceKey} -> ${params.targetKey}: ${updated.resolutionNote}`,
    metadata: { sourceKey: params.sourceKey, targetKey: params.targetKey },
  });
  await saveLedger(params.projectKey, [...ledger, entry]);

  return { resolved: updated, ledgerEntry: entry };
}

export async function recordAttestation(params: {
  projectKey: string;
  issueKey?: string;
  role: AttestationRole;
  decision: AttestationDecision;
  rationale: string;
  allowSelfApprovalWaiver?: boolean;
}): Promise<{
  ok: boolean;
  blockedBySoD?: boolean;
  commentSynced?: boolean;
  message: string;
  entry?: LedgerEntry;
  verification: LedgerVerificationResult;
}> {
  const [user, ledger, overrides] = await Promise.all([
    fetchCurrentUser(),
    getLedger(params.projectKey),
    getArtifactOverrides(params.projectKey),
  ]);

  // Enforce 21 CFR Part 11 Segregation of Duties guard on APPROVED signatures
  if (params.decision === 'APPROVED' && params.issueKey && !params.allowSelfApprovalWaiver) {
    try {
      const issue = await fetchSingleIssue(params.issueKey, overrides);
      const isAuthorOrAssignee =
        issue.assignee?.accountId === user.accountId ||
        issue.reporter?.accountId === user.accountId;
      if (isAuthorOrAssignee) {
        return {
          ok: false,
          blockedBySoD: true,
          message: `Segregation of Duties Block (21 CFR Part 11): ${user.displayName} is the author/assignee of ${params.issueKey}. An independent reviewer must sign off, or submit with WAIVER_GRANTED.`,
          verification: verifyLedgerChain(ledger),
        };
      }
    } catch {
      // Allow project-level or unresolvable issue key attestation to proceed
    }
  }

  const entry = createNextLedgerEntry(ledger, {
    projectKey: params.projectKey,
    issueKey: params.issueKey,
    actorAccountId: user.accountId,
    actorName: user.displayName,
    role: params.role,
    decision: params.decision,
    rationale: params.rationale || `${params.decision} recorded by ${params.role}.`,
  });

  const nextLedger = [...ledger, entry];
  await saveLedger(params.projectKey, nextLedger);
  const verification = verifyLedgerChain(nextLedger);

  // Sync tamper-evident 21 CFR Part 11 stamp directly onto the Jira issue timeline
  let commentSynced = false;
  if (params.issueKey) {
    commentSynced = await postAuditCommentToJira(
      params.issueKey,
      `[RegulaGraph 21 CFR Part 11 Electronic Signature]\nAttestation ID: ${entry.id} | Decision: ${entry.decision}\nSigner: ${entry.actorName} (${entry.role}) | UTC: ${entry.timestamp}\nRationale: ${entry.rationale}\nSHA-256 Chain Hash: ${entry.entryHash}`
    );
  }

  return {
    ok: true,
    commentSynced,
    message: `Cryptographic 21 CFR Part 11 attestation ${entry.id} recorded (SHA-256: ${entry.entryHash.slice(0, 12)}...)${commentSynced ? ' & synced to Jira issue comment' : ''}.`,
    entry,
    verification,
  };
}

export async function autoRemediateComplianceGap(params: {
  projectKey: string;
  issueKey: string;
  gapKind: 'UNMITIGATED_HAZARD' | 'ORPHAN_REQUIREMENT';
}) {
  const [user, ledger, overrides] = await Promise.all([
    fetchCurrentUser(),
    getLedger(params.projectKey),
    getArtifactOverrides(params.projectKey),
  ]);
  const sourceIssue = await fetchSingleIssue(params.issueKey, overrides);
  const aiReview = await runIssueAiAudit(params.issueKey);

  const isHazard = params.gapKind === 'UNMITIGATED_HAZARD';
  const controlBullet =
    aiReview.suggestedControls[0] ||
    (isHazard
      ? 'Implement independent hardware/firmware safety interlock with startup calibration self-test.'
      : 'Execute quantitative bench verification protocol covering nominal and boundary fault conditions.');

  const summary = isHazard
    ? `[MIT-AUTO] Risk Control for ${sourceIssue.key}: ${controlBullet.slice(0, 90)}`
    : `[VER-AUTO] Verification OQ Protocol for ${sourceIssue.key}: Quantitative acceptance test`;

  const description = [
    `Auto-generated by RegulaGraph (${aiReview.modelUsed}) to close ${params.gapKind} on ${sourceIssue.key}.`,
    `Source Artifact: ${sourceIssue.key} — ${sourceIssue.summary}`,
    `Executive Context: ${aiReview.executiveSummary}`,
    `Recommended Controls:\n- ${aiReview.suggestedControls.join('\n- ')}`,
  ].join('\n\n');

  const labels = isHazard
    ? ['MIT', 'ISO-14971', 'regulagraph-auto']
    : ['VER', 'OQ', 'IEC-62304', 'regulagraph-auto'];

  const { createdKey, linked } = await createLinkedComplianceArtifactInJira({
    projectKey: params.projectKey,
    sourceIssueKey: sourceIssue.key,
    summary,
    description,
    labels,
  });

  const entry = createNextLedgerEntry(ledger, {
    projectKey: params.projectKey,
    issueKey: createdKey,
    actorAccountId: user.accountId,
    actorName: user.displayName,
    role: 'CLINICAL_SAFETY',
    decision: 'AUTO_REMEDIATED',
    rationale: `Auto-created ${createdKey} and linked to ${sourceIssue.key} to close ${params.gapKind} (${aiReview.modelUsed}).`,
    metadata: { sourceKey: sourceIssue.key, createdKey, gapKind: params.gapKind, linked },
  });
  await saveLedger(params.projectKey, [...ledger, entry]);

  return {
    createdKey,
    sourceKey: sourceIssue.key,
    linked,
    aiMode: aiReview.mode,
    ledgerEntry: entry,
  };
}

export async function publishProjectDhfToConfluence(projectKey: string, spaceId?: string) {
  const [report, user, ledger] = await Promise.all([
    getFullReleaseGateReport(projectKey),
    fetchCurrentUser(),
    getLedger(projectKey),
  ]);

  const result = await publishDhfPageToConfluence(report, spaceId);
  if (result.published) {
    const entry = createNextLedgerEntry(ledger, {
      projectKey,
      actorAccountId: user.accountId,
      actorName: user.displayName,
      role: 'REGULATORY_AFFAIRS',
      decision: 'DHF_PUBLISHED',
      rationale: `Published Design History File (DHF) snapshot to Confluence space ${result.spaceKey} (page ${result.pageId}).`,
      metadata: { pageId: result.pageId, spaceKey: result.spaceKey, webUrl: result.webUrl },
    });
    await saveLedger(projectKey, [...ledger, entry]);
  }
  return result;
}

export async function getAvailableConfluenceSpaces() {
  return listConfluenceSpaces();
}

export async function runIssueAiAudit(issueKey: string): Promise<AiComplianceReview> {
  const ctx = await getIssueComplianceContext(issueKey);
  const relatedContext = ctx.node
    ? `Upstream: ${ctx.node.upstreamKeys.join(', ') || 'None'}; Downstream: ${ctx.node.downstreamKeys.join(', ') || 'None'}; Impact Radius: ${ctx.impactRadius.join(', ') || 'None'}; Suspect Alerts: ${ctx.relatedSuspects.length}`
    : undefined;

  return runZeroEgressAiReview({
    projectKey: ctx.projectKey,
    profile: ctx.profile,
    issue: ctx.issue,
    fmea: ctx.fmea ?? undefined,
    relatedContext,
  });
}

export async function updateProjectProfile(
  projectKey: string,
  profileId: ComplianceProfileId
) {
  return setProjectConfig(projectKey, profileId);
}

export async function updateIssueArtifactType(
  projectKey: string,
  issueKey: string,
  artifactType: ArtifactType
) {
  return setArtifactOverride(projectKey, issueKey, artifactType);
}

export async function runSandboxDemoSeed(projectKey: string) {
  const user = await fetchCurrentUser();
  const seeded = await seedRegulatorySandboxInJira(projectKey, user);

  // Pre-seed ISO 14971 FMEA risk assessments on the created hazard issues
  const haz1 = seeded.createdMap['HAZ1'];
  const haz2 = seeded.createdMap['HAZ2'];
  const req1 = seeded.createdMap['REQ1'];
  const ver1 = seeded.createdMap['VER1'];

  if (haz1) {
    await upsertFmeaRecord(
      projectKey,
      buildFmeaRecord({
        issueKey: haz1,
        severity: 5,
        occurrence: 3,
        detection: 2,
        hazardCause: 'Firmware PWM duty-cycle hang in infusion motor driver loop.',
        clinicalOrSafetyEffect: 'Unintended medication bolus (>200% target rate) leading to severe patient harm.',
        updatedBy: user.displayName,
      })
    );
  }

  if (haz2) {
    await upsertFmeaRecord(
      projectKey,
      buildFmeaRecord({
        issueKey: haz2,
        severity: 5,
        occurrence: 4,
        detection: 4,
        hazardCause: 'Uncalibrated ADC channel / batch B42 pressure transducer drift.',
        clinicalOrSafetyEffect: 'Delayed occlusion alarm beyond 250 ms safety window causing therapy loss or embolism.',
        updatedBy: user.displayName,
      })
    );
  }

  // Pre-seed 1 realistic suspect-link drift alert so judges immediately experience change-impact tracking
  if (req1 && ver1) {
    const existingSuspects = await getSuspectLinks(projectKey);
    const now = new Date().toISOString();
    const older = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
    const demoSuspect: SuspectLinkRecord = {
      id: `suspect-${req1}-${ver1}`,
      sourceKey: req1,
      sourceUpdated: now,
      targetKey: ver1,
      targetUpdated: older,
      reason: `Flow rate tolerance in ${req1} tightened from ±2.0% to ±1.5% after ${ver1} OQ bench run completed.`,
      detectedVia: 'JIRA_UPDATE_TRIGGER',
      detectedAt: now,
      resolved: false,
    };
    const filtered = existingSuspects.filter((s) => s.id !== demoSuspect.id);
    await saveSuspectLinks(projectKey, [...filtered, demoSuspect]);
  }

  // Record genesis 21 CFR Part 11 audit ledger entry
  const ledger = await getLedger(projectKey);
  const entry = createNextLedgerEntry(ledger, {
    projectKey,
    issueKey: req1,
    actorAccountId: user.accountId,
    actorName: user.displayName,
    role: 'SYSTEM_TRIGGER',
    decision: 'SUSPECT_FLAGGED',
    rationale: `Initialized SmartMed Infusion Pump v2.4 regulatory sandbox (${Object.keys(seeded.createdMap).length} artifacts, ${seeded.linksCreated} traceability links).`,
    metadata: { seededKeys: seeded.createdMap },
  });
  await saveLedger(projectKey, [...ledger, entry]);

  return {
    ...seeded,
    genesisEntryId: entry.id,
    genesisHash: entry.entryHash,
  };
}
