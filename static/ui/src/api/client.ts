import {
  AiComplianceReview,
  ArtifactType,
  AttestationDecision,
  AttestationRole,
  ComplianceProfile,
  ComplianceProfileId,
  FmeaRecord,
  IssueComplianceContext,
  LedgerEntry,
  ReleaseGateReport,
} from '../types';

type ForgeBridgeModule = typeof import('@forge/bridge');
let cachedBridge: ForgeBridgeModule | null = null;

async function loadForgeBridge(): Promise<ForgeBridgeModule | null> {
  if (cachedBridge) return cachedBridge;
  // Forge Custom UI always runs inside an Atlassian iframe; skip loading bridge at top level when opened standalone
  if (typeof window === 'undefined' || window.parent === window) {
    return null;
  }
  try {
    cachedBridge = await import('@forge/bridge');
    return cachedBridge;
  } catch {
    return null;
  }
}

async function invokeBridge<T = any>(fnKey: string, payload?: Record<string, any>): Promise<T> {
  const bridge = await loadForgeBridge();
  if (!bridge) {
    throw new Error('Forge Custom UI bridge is unavailable outside Atlassian Cloud.');
  }
  return bridge.invoke<T>(fnKey, payload);
}

export interface HostContext {
  isPreviewMode: boolean;
  moduleKey: 'regulagraph-project-page' | 'regulagraph-issue-panel';
  projectKey: string;
  issueKey?: string;
}

const PREVIEW_PROFILES: ComplianceProfile[] = [
  {
    id: 'MEDTECH_IEC62304',
    name: 'MedTech / Medical Device (FDA 21 CFR 820 & Part 11 / ISO 13485 / IEC 62304)',
    standards: ['IEC 62304', 'ISO 14971', 'ISO 13485', 'FDA 21 CFR Part 11'],
    description:
      'Strict Class II/III medical device software release gate requiring full bi-directional traceability, zero unmitigated high-RPN hazards, suspect-link closure, and Segregation of Duties.',
    maxAcceptableRpn: 15,
    unacceptableRpnThreshold: 45,
    minRequiredSignatures: 1,
  },
  {
    id: 'AUTOMOTIVE_ISO26262',
    name: 'Automotive Functional Safety (ISO 26262 ASIL-B/C/D & ASPICE)',
    standards: ['ISO 26262', 'ASPICE SWE.4–6', 'ISO/SAE 21434'],
    description:
      'V-Model safety gate enforcing requirement-to-verification traceability, FMEA safety mechanisms, and independent verification sign-off.',
    maxAcceptableRpn: 18,
    unacceptableRpnThreshold: 40,
    minRequiredSignatures: 1,
  },
  {
    id: 'FINTECH_SOX',
    name: 'FinTech & Banking Change Governance (SOX 404 / DORA / PCI-DSS)',
    standards: ['SOX 404', 'EU DORA', 'PCI-DSS v4.0'],
    description:
      'Financial production-release control enforcing strict Segregation of Duties between code/requirement authors and QA/Release approvers plus tamper-evident audit trails.',
    maxAcceptableRpn: 20,
    unacceptableRpnThreshold: 50,
    minRequiredSignatures: 1,
  },
];

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return Math.abs(h).toString(16).padStart(64, '0');
}

// Stateful in-memory preview dataset for local standalone browser QA outside Jira iframe
let previewState: ReleaseGateReport | null = null;

function buildInitialPreviewReport(profileId: ComplianceProfileId = 'MEDTECH_IEC62304'): ReleaseGateReport {
  const profile = PREVIEW_PROFILES.find((p) => p.id === profileId) ?? PREVIEW_PROFILES[0];
  const fmea1: FmeaRecord = {
    issueKey: 'MED-4',
    severity: 5,
    occurrence: 3,
    detection: 2,
    rpn: 30,
    riskLevel: 'ALARP',
    hazardCause: 'Firmware PWM duty-cycle hang in infusion motor driver loop.',
    clinicalOrSafetyEffect: 'Unintended medication bolus (>200% target rate) leading to severe patient harm.',
    updatedAt: '2026-12-06T09:10:00.000Z',
    updatedBy: 'Dr. Maya Chen (Safety)',
  };
  const fmea2: FmeaRecord = {
    issueKey: 'MED-5',
    severity: 5,
    occurrence: 4,
    detection: 4,
    rpn: 80,
    riskLevel: 'UNACCEPTABLE',
    hazardCause: 'Uncalibrated ADC channel / batch B42 pressure transducer drift.',
    clinicalOrSafetyEffect: 'Delayed occlusion alarm beyond 250 ms clinical safety window.',
    updatedAt: '2026-12-06T09:12:00.000Z',
    updatedBy: 'Dr. Maya Chen (Safety)',
  };

  const ledger: LedgerEntry[] = [
    {
      seq: 2,
      id: 'ATT-MED-0002',
      projectKey: 'MED',
      issueKey: 'MED-1',
      timestamp: '2026-12-06T09:42:11.000Z',
      actorAccountId: 'system-trigger',
      actorName: 'Jira Event Trigger (avi:jira:updated:issue)',
      role: 'SYSTEM_TRIGGER',
      decision: 'SUSPECT_FLAGGED',
      rationale: 'Upstream REQUIREMENT MED-1 tolerance tightened from ±2.0% to ±1.5%; auto-flagged MED-8 as SUSPECT.',
      prevHash: '7a9e14f2b81c4a0d55e10382e46f0c11b40e2a89c3b719d0f228a61c5e1098aa',
      entryHash: '4d2c88e109fa3b71d4e629c0a817e5b9c33d70412ea5c9f8b2104e8d31f7c612',
    },
    {
      seq: 1,
      id: 'ATT-MED-0001',
      projectKey: 'MED',
      issueKey: 'MED-4',
      timestamp: '2026-12-06T09:10:00.000Z',
      actorAccountId: 'acc-safety',
      actorName: 'Dr. Maya Chen',
      role: 'CLINICAL_SAFETY',
      decision: 'FMEA_UPDATED',
      rationale: 'Initial ISO 14971 FMEA risk estimation logged for SmartMed Infusion Pump v2.4.',
      prevHash: '0000000000000000000000000000000000000000000000000000000000000000',
      entryHash: '7a9e14f2b81c4a0d55e10382e46f0c11b40e2a89c3b719d0f228a61c5e1098aa',
    },
  ];

  return {
    projectKey: 'MED',
    profile,
    evaluatedAt: new Date().toISOString(),
    status: 'BLOCKED',
    score: 36,
    blockers: [
      {
        id: 'blk-orphan-reqs',
        severity: 'BLOCKER',
        category: 'TRACEABILITY',
        title: '1 Orphan Requirement(s) Without Traceability',
        detail: 'Requirements MED-3 have no downstream Design, Mitigation, or Verification links.',
        relatedKeys: ['MED-3'],
      },
      {
        id: 'blk-unmitigated-hazards',
        severity: 'BLOCKER',
        category: 'FMEA',
        title: '1 Unmitigated Safety Hazard(s)',
        detail: 'Hazards MED-5 (RPN=80) lack linked Risk Control / Mitigation issues.',
        relatedKeys: ['MED-5'],
      },
      {
        id: 'blk-suspect-links',
        severity: 'BLOCKER',
        category: 'SUSPECT_DRIFT',
        title: '1 Active Suspect / Drifted Trace Link(s)',
        detail: 'MED-1 → MED-8 (Flow tolerance modified after bench verification)',
        relatedKeys: ['MED-1', 'MED-8'],
      },
      {
        id: 'blk-sod-high',
        severity: 'BLOCKER',
        category: 'SOD',
        title: '1 High-Severity Segregation of Duties (SoD) Conflict(s)',
        detail: 'Alex Rivera is assigned to both REQUIREMENT (MED-1) and its Verification test (MED-8) and authored linked PR #418.',
        relatedKeys: ['MED-1', 'MED-8'],
      },
    ],
    warnings: [
      {
        id: 'warn-missing-signature',
        severity: 'WARNING',
        category: 'SIGNATURE',
        title: 'Release E-Signature Required (0/1)',
        detail: 'At least 1 independent 21 CFR Part 11 APPROVED signature is required before final release.',
        relatedKeys: [],
      },
    ],
    traceability: {
      nodes: [
        {
          key: 'MED-1',
          summary: '[REQ-001] SmartMed Infusion Pump shall clamp flow rate to ≤ 120.0 mL/h (±1.5%)',
          artifactType: 'REQUIREMENT',
          status: 'In Review',
          statusCategory: 'indeterminate',
          assigneeName: 'Alex Rivera',
          assigneeAccountId: 'acc-alex',
          reporterName: 'Dr. Maya Chen',
          reporterAccountId: 'acc-safety',
          updated: '2026-12-06T09:42:00.000Z',
          upstreamKeys: [],
          downstreamKeys: ['MED-4', 'MED-7', 'MED-8'],
          isOrphan: false,
          hasSuspectLinks: true,
          gapReasons: ['Downstream Verification test (MED-8) is SUSPECT due to upstream change drift.'],
        },
        {
          key: 'MED-2',
          summary: '[REQ-002] Occlusion alarm shall trigger within 250 ms at pressure ≥ 150 kPa',
          artifactType: 'REQUIREMENT',
          status: 'In Progress',
          statusCategory: 'indeterminate',
          assigneeName: 'Priya Nair',
          assigneeAccountId: 'acc-priya',
          reporterName: 'Dr. Maya Chen',
          reporterAccountId: 'acc-safety',
          updated: '2026-12-05T14:20:00.000Z',
          upstreamKeys: ['MED-9'],
          downstreamKeys: ['MED-5'],
          isOrphan: false,
          hasSuspectLinks: false,
          gapReasons: ['Missing downstream Verification test case.'],
        },
        {
          key: 'MED-3',
          summary: '[REQ-003] Battery fail-safe telemetry should quickly alert clinicians appropriately',
          artifactType: 'REQUIREMENT',
          status: 'To Do',
          statusCategory: 'new',
          assigneeName: 'Unassigned',
          assigneeAccountId: null,
          reporterName: 'Alex Rivera',
          reporterAccountId: 'acc-alex',
          updated: '2026-12-04T11:00:00.000Z',
          upstreamKeys: [],
          downstreamKeys: [],
          isOrphan: true,
          hasSuspectLinks: false,
          gapReasons: [
            'Orphan requirement: no linked Design, Mitigation, or Verification artifact.',
            'Missing downstream Verification test case.',
          ],
        },
        {
          key: 'MED-4',
          summary: '[HAZ-001] Unintended bolus overdose due to motor driver runaway',
          artifactType: 'HAZARD',
          status: 'Mitigated',
          statusCategory: 'indeterminate',
          assigneeName: 'Dr. Maya Chen',
          assigneeAccountId: 'acc-safety',
          reporterName: 'Dr. Maya Chen',
          reporterAccountId: 'acc-safety',
          updated: '2026-12-05T10:00:00.000Z',
          upstreamKeys: ['MED-1'],
          downstreamKeys: ['MED-6'],
          isOrphan: false,
          hasSuspectLinks: false,
          fmea: fmea1,
          gapReasons: [],
        },
        {
          key: 'MED-5',
          summary: '[HAZ-002] Delayed occlusion detection causing air embolism or therapy interruption',
          artifactType: 'HAZARD',
          status: 'Open',
          statusCategory: 'new',
          assigneeName: 'Dr. Maya Chen',
          assigneeAccountId: 'acc-safety',
          reporterName: 'Dr. Maya Chen',
          reporterAccountId: 'acc-safety',
          updated: '2026-12-05T10:30:00.000Z',
          upstreamKeys: ['MED-2', 'MED-9'],
          downstreamKeys: [],
          isOrphan: false,
          hasSuspectLinks: false,
          fmea: fmea2,
          gapReasons: ['Unacceptable FMEA risk (RPN=80 ≥ 45) has no linked Risk Control / Mitigation.'],
        },
        {
          key: 'MED-6',
          summary: '[MIT-001] Independent hardware watchdog + dual-channel Hall flow sensor interlock',
          artifactType: 'MITIGATION',
          status: 'Done',
          statusCategory: 'done',
          assigneeName: 'Kenji Sato',
          assigneeAccountId: 'acc-kenji',
          reporterName: 'Dr. Maya Chen',
          reporterAccountId: 'acc-safety',
          updated: '2026-12-05T15:00:00.000Z',
          upstreamKeys: ['MED-4'],
          downstreamKeys: ['MED-8'],
          isOrphan: false,
          hasSuspectLinks: false,
          gapReasons: [],
        },
        {
          key: 'MED-7',
          summary: '[DES-001] Closed-loop PID Pump Controller & Supervisor Watchdog Architecture',
          artifactType: 'DESIGN',
          status: 'Done',
          statusCategory: 'done',
          assigneeName: 'Kenji Sato',
          assigneeAccountId: 'acc-kenji',
          reporterName: 'Alex Rivera',
          reporterAccountId: 'acc-alex',
          updated: '2026-12-04T16:10:00.000Z',
          upstreamKeys: ['MED-1'],
          downstreamKeys: ['MED-8'],
          isOrphan: false,
          hasSuspectLinks: false,
          gapReasons: [],
        },
        {
          key: 'MED-8',
          summary: '[VER-001] OQ Bench Protocol: 24h Flow Accuracy & Over-Rate Interlock Fault Injection',
          artifactType: 'VERIFICATION',
          status: 'Done',
          statusCategory: 'done',
          assigneeName: 'Alex Rivera',
          assigneeAccountId: 'acc-alex',
          reporterName: 'Sarah Lin (QA)',
          reporterAccountId: 'acc-qa',
          updated: '2026-12-04T18:00:00.000Z',
          upstreamKeys: ['MED-1', 'MED-6', 'MED-7'],
          downstreamKeys: [],
          isOrphan: false,
          hasSuspectLinks: true,
          gapReasons: ['Linked to an active SUSPECT drift alert requiring re-verification.'],
        },
        {
          key: 'MED-9',
          summary: '[CAPA-001] Field Advisory 2026-Q3: Calibration drift on batch B42 pressure transducers',
          artifactType: 'CAPA',
          status: 'In Progress',
          statusCategory: 'indeterminate',
          assigneeName: 'Sarah Lin (QA)',
          assigneeAccountId: 'acc-qa',
          reporterName: 'Sarah Lin (QA)',
          reporterAccountId: 'acc-qa',
          updated: '2026-12-05T12:00:00.000Z',
          upstreamKeys: [],
          downstreamKeys: ['MED-2', 'MED-5'],
          isOrphan: false,
          hasSuspectLinks: false,
          gapReasons: [],
        },
      ],
      edges: [
        { from: 'MED-1', to: 'MED-4', relation: 'risk', suspect: false },
        { from: 'MED-1', to: 'MED-7', relation: 'implements', suspect: false },
        { from: 'MED-1', to: 'MED-8', relation: 'verifies', suspect: true },
        { from: 'MED-4', to: 'MED-6', relation: 'mitigated by', suspect: false },
        { from: 'MED-6', to: 'MED-8', relation: 'verified by', suspect: false },
        { from: 'MED-7', to: 'MED-8', relation: 'verified by', suspect: false },
        { from: 'MED-2', to: 'MED-5', relation: 'hazard', suspect: false },
        { from: 'MED-9', to: 'MED-2', relation: 'corrects', suspect: false },
        { from: 'MED-9', to: 'MED-5', relation: 'investigates', suspect: false },
      ],
      orphanRequirements: ['MED-3'],
      unmitigatedHazards: ['MED-5'],
      unverifiedRequirements: ['MED-2', 'MED-3'],
      suspectLinks: [
        {
          id: 'suspect-MED-1-MED-8',
          sourceKey: 'MED-1',
          sourceUpdated: '2026-12-06T09:42:00.000Z',
          targetKey: 'MED-8',
          targetUpdated: '2026-12-04T18:00:00.000Z',
          reason: 'Flow rate tolerance in MED-1 tightened from ±2.0% to ±1.5% after MED-8 OQ bench run completed.',
          detectedVia: 'JIRA_UPDATE_TRIGGER',
          detectedAt: '2026-12-06T09:42:11.000Z',
          resolved: false,
        },
      ],
      cycles: [],
      coveragePercent: 67,
      verifiedPercent: 0,
      countsByType: {
        REQUIREMENT: 3,
        HAZARD: 2,
        MITIGATION: 1,
        DESIGN: 1,
        VERIFICATION: 1,
        CAPA: 1,
        OTHER: 0,
      },
    },
    fmeaRecords: [fmea1, fmea2],
    sod: {
      conflicts: [
        {
          id: 'sod-req-ver-MED-1-MED-8-acc-alex',
          severity: 'HIGH',
          ruleCode: 'SOD_REQ_VER_SAME_OWNER',
          actorAccountId: 'acc-alex',
          actorName: 'Alex Rivera',
          involvedKeys: ['MED-1', 'MED-8'],
          description:
            'Alex Rivera is assigned to both REQUIREMENT (MED-1) and its Verification test (MED-8). Regulated QA requires an independent verifier.',
          evidenceSource: 'TEAMWORK_GRAPH',
        },
      ],
      teamworkGraphConnected: true,
      teamworkGraphNote:
        'Live Atlassian Teamwork Graph queried for 4 contributor(s) across Teams, Jira Work Items, and Pull Requests.',
      userContexts: [
        {
          accountId: 'acc-alex',
          displayName: 'Alex Rivera',
          teams: [{ id: 'team-fw', displayName: 'Embedded Firmware Engineering' }],
          assignedWorkItemCount: 5,
          pullRequestCount: 3,
          pullRequestTitles: ['fix(pwm): MED-1 enforce 120 mL/h hard clamp', 'test(oq): MED-8 bench harness'],
          source: 'TEAMWORK_GRAPH_LIVE',
        },
        {
          accountId: 'acc-safety',
          displayName: 'Dr. Maya Chen',
          teams: [{ id: 'team-ra', displayName: 'Clinical Safety & Regulatory Affairs' }],
          assignedWorkItemCount: 4,
          pullRequestCount: 0,
          pullRequestTitles: [],
          source: 'TEAMWORK_GRAPH_LIVE',
        },
        {
          accountId: 'acc-qa',
          displayName: 'Sarah Lin (QA)',
          teams: [{ id: 'team-qa', displayName: 'Quality Assurance & Validation' }],
          assignedWorkItemCount: 6,
          pullRequestCount: 1,
          pullRequestTitles: ['docs(capa): MED-9 batch B42 protocol update'],
          source: 'TEAMWORK_GRAPH_LIVE',
        },
        {
          accountId: 'acc-kenji',
          displayName: 'Kenji Sato',
          teams: [{ id: 'team-hw', displayName: 'Hardware Safety Systems' }],
          assignedWorkItemCount: 3,
          pullRequestCount: 2,
          pullRequestTitles: ['hw(watchdog): MED-6 dual-channel Hall interlock'],
          source: 'TEAMWORK_GRAPH_LIVE',
        },
      ],
      distinctTeamsCovered: [
        'Embedded Firmware Engineering',
        'Clinical Safety & Regulatory Affairs',
        'Quality Assurance & Validation',
        'Hardware Safety Systems',
      ],
    },
    ledgerVerification: {
      valid: true,
      totalEntries: 2,
      headHash: ledger[0].entryHash,
      brokenAtSeq: null,
      checkedAt: new Date().toISOString(),
      details: 'All 2 cryptographic audit records verified intact against SHA-256 chain.',
    },
    recentLedger: ledger,
    signatureCount: 0,
  };
}

function getPreview(): ReleaseGateReport {
  if (!previewState) previewState = buildInitialPreviewReport();
  return previewState;
}

export async function detectHostContext(): Promise<HostContext> {
  const params = new URLSearchParams(window.location.search);
  const forcedPanel = params.get('mode') === 'issue';
  try {
    const bridge = await loadForgeBridge();
    if (!bridge) throw new Error('standalone-preview');
    const ctx: any = await Promise.race([
      bridge.view.getContext(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('bridge-timeout')), 900)),
    ]);
    const moduleKey =
      ctx?.moduleKey === 'regulagraph-issue-panel'
        ? 'regulagraph-issue-panel'
        : 'regulagraph-project-page';
    return {
      isPreviewMode: false,
      moduleKey,
      projectKey: ctx?.extension?.project?.key || ctx?.extension?.issue?.key?.split('-')[0] || 'MED',
      issueKey: ctx?.extension?.issue?.key,
    };
  } catch {
    return {
      isPreviewMode: true,
      moduleKey: forcedPanel ? 'regulagraph-issue-panel' : 'regulagraph-project-page',
      projectKey: 'MED',
      issueKey: params.get('issue') || 'MED-5',
    };
  }
}

export async function fetchProfiles(isPreview: boolean): Promise<ComplianceProfile[]> {
  if (isPreview) return PREVIEW_PROFILES;
  return invokeBridge<ComplianceProfile[]>('getProfiles');
}

export async function fetchReleaseGate(
  isPreview: boolean,
  projectKey: string,
  profileId?: ComplianceProfileId
): Promise<ReleaseGateReport> {
  if (isPreview) {
    const state = getPreview();
    if (profileId && state.profile.id !== profileId) {
      state.profile = PREVIEW_PROFILES.find((p) => p.id === profileId) ?? state.profile;
    }
    return structuredClone(state);
  }
  return invokeBridge<ReleaseGateReport>('getReleaseGateReport', { projectKey, profileId });
}

export async function updateProfile(
  isPreview: boolean,
  projectKey: string,
  profileId: ComplianceProfileId
) {
  if (isPreview) {
    const state = getPreview();
    state.profile = PREVIEW_PROFILES.find((p) => p.id === profileId) ?? state.profile;
    return { profileId };
  }
  return invokeBridge('setProjectProfile', { projectKey, profileId });
}

export async function saveFmeaScore(
  isPreview: boolean,
  payload: {
    projectKey: string;
    issueKey: string;
    severity: number;
    occurrence: number;
    detection: number;
    hazardCause: string;
    clinicalOrSafetyEffect: string;
  }
) {
  if (isPreview) {
    const state = getPreview();
    const rpn = payload.severity * payload.occurrence * payload.detection;
    const riskLevel: FmeaRecord['riskLevel'] =
      rpn >= state.profile.unacceptableRpnThreshold
        ? 'UNACCEPTABLE'
        : rpn > state.profile.maxAcceptableRpn
          ? 'ALARP'
          : 'ACCEPTABLE';
    const rec: FmeaRecord = {
      ...payload,
      rpn,
      riskLevel,
      updatedAt: new Date().toISOString(),
      updatedBy: 'Dr. Maya Chen (Preview)',
    };
    const idx = state.fmeaRecords.findIndex((f) => f.issueKey === payload.issueKey);
    if (idx >= 0) state.fmeaRecords[idx] = rec;
    else state.fmeaRecords.push(rec);
    const node = state.traceability.nodes.find((n) => n.key === payload.issueKey);
    if (node) node.fmea = rec;

    const seq = (state.recentLedger[0]?.seq ?? 0) + 1;
    const prevHash = state.recentLedger[0]?.entryHash ?? '0'.repeat(64);
    const entryHash = await sha256Hex(`${seq}|${payload.issueKey}|${rpn}|${prevHash}`);
    const entry: LedgerEntry = {
      seq,
      id: `ATT-MED-${String(seq).padStart(4, '0')}`,
      projectKey: payload.projectKey,
      issueKey: payload.issueKey,
      timestamp: new Date().toISOString(),
      actorAccountId: 'acc-safety',
      actorName: 'Dr. Maya Chen',
      role: 'CLINICAL_SAFETY',
      decision: 'FMEA_UPDATED',
      rationale: `FMEA scored S=${payload.severity} × O=${payload.occurrence} × D=${payload.detection} => RPN=${rpn} (${riskLevel}).`,
      prevHash,
      entryHash,
    };
    state.recentLedger = [entry, ...state.recentLedger];
    state.ledgerVerification.totalEntries = state.recentLedger.length;
    state.ledgerVerification.headHash = entryHash;
    state.ledgerVerification.details = `All ${state.recentLedger.length} cryptographic audit records verified intact against SHA-256 chain.`;
    return { record: rec, ledgerEntry: entry };
  }
  return invokeBridge('saveFmea', payload);
}

export async function resolveSuspect(
  isPreview: boolean,
  payload: { projectKey: string; sourceKey: string; targetKey: string; resolutionNote: string }
) {
  if (isPreview) {
    const state = getPreview();
    state.traceability.suspectLinks = state.traceability.suspectLinks.filter(
      (s) => !(s.sourceKey === payload.sourceKey && s.targetKey === payload.targetKey)
    );
    state.traceability.edges = state.traceability.edges.map((e) =>
      e.from === payload.sourceKey && e.to === payload.targetKey ? { ...e, suspect: false } : e
    );
    for (const n of state.traceability.nodes) {
      if (n.key === payload.sourceKey || n.key === payload.targetKey) {
        n.hasSuspectLinks = false;
        n.gapReasons = n.gapReasons.filter((r) => !r.includes('SUSPECT'));
      }
    }
    state.blockers = state.blockers.filter((b) => b.category !== 'SUSPECT_DRIFT');
    state.score = Math.min(100, state.score + 12);
    const seq = (state.recentLedger[0]?.seq ?? 0) + 1;
    const prevHash = state.recentLedger[0]?.entryHash ?? '0'.repeat(64);
    const entryHash = await sha256Hex(`${seq}|RESOLVE|${payload.sourceKey}|${payload.targetKey}|${prevHash}`);
    const entry: LedgerEntry = {
      seq,
      id: `ATT-MED-${String(seq).padStart(4, '0')}`,
      projectKey: payload.projectKey,
      issueKey: payload.targetKey,
      timestamp: new Date().toISOString(),
      actorAccountId: 'acc-qa',
      actorName: 'Sarah Lin (QA)',
      role: 'QA_LEAD',
      decision: 'SUSPECT_RESOLVED',
      rationale: `Resolved suspect link ${payload.sourceKey} -> ${payload.targetKey}: ${payload.resolutionNote}`,
      prevHash,
      entryHash,
    };
    state.recentLedger = [entry, ...state.recentLedger];
    state.ledgerVerification.totalEntries = state.recentLedger.length;
    state.ledgerVerification.headHash = entryHash;
    state.ledgerVerification.details = `All ${state.recentLedger.length} cryptographic audit records verified intact against SHA-256 chain.`;
    return { ledgerEntry: entry };
  }
  return invokeBridge('resolveSuspect', payload);
}

export async function submitAttestation(
  isPreview: boolean,
  payload: {
    projectKey: string;
    issueKey?: string;
    role: AttestationRole;
    decision: AttestationDecision;
    rationale: string;
    allowSelfApprovalWaiver?: boolean;
  }
) {
  if (isPreview) {
    const state = getPreview();
    const seq = (state.recentLedger[0]?.seq ?? 0) + 1;
    const prevHash = state.recentLedger[0]?.entryHash ?? '0'.repeat(64);
    const entryHash = await sha256Hex(`${seq}|${payload.decision}|${payload.rationale}|${prevHash}`);
    const entry: LedgerEntry = {
      seq,
      id: `ATT-MED-${String(seq).padStart(4, '0')}`,
      projectKey: payload.projectKey,
      issueKey: payload.issueKey || undefined,
      timestamp: new Date().toISOString(),
      actorAccountId: 'acc-qa',
      actorName: 'Sarah Lin (QA)',
      role: payload.role,
      decision: payload.decision,
      rationale: payload.rationale,
      prevHash,
      entryHash,
    };
    state.recentLedger = [entry, ...state.recentLedger];
    if (payload.decision === 'APPROVED') {
      state.signatureCount += 1;
      state.warnings = state.warnings.filter((w) => w.category !== 'SIGNATURE');
      state.score = Math.min(100, state.score + 5);
    }
    state.ledgerVerification.totalEntries = state.recentLedger.length;
    state.ledgerVerification.headHash = entryHash;
    state.ledgerVerification.details = `All ${state.recentLedger.length} cryptographic audit records verified intact against SHA-256 chain.`;
    return {
      ok: true,
      message: `Cryptographic 21 CFR Part 11 attestation ${entry.id} recorded (SHA-256: ${entryHash.slice(0, 12)}...).`,
      entry,
      verification: state.ledgerVerification,
    };
  }
  return invokeBridge<any>('recordAttestation', payload);
}

export async function verifyProjectLedger(isPreview: boolean, projectKey: string) {
  if (isPreview) {
    const state = getPreview();
    state.ledgerVerification.checkedAt = new Date().toISOString();
    return { verification: state.ledgerVerification, entries: state.recentLedger };
  }
  return invokeBridge<any>('verifyLedger', { projectKey });
}

export async function runAiComplianceAudit(
  isPreview: boolean,
  issueKey: string
): Promise<AiComplianceReview> {
  if (isPreview) {
    const state = getPreview();
    const node = state.traceability.nodes.find((n) => n.key === issueKey);
    return {
      mode: 'FORGE_LLM_CLAUDE',
      modelUsed: 'claude-sonnet-4-6 (Zero-Egress Forge LLM Preview)',
      issueKey,
      projectKey: state.projectKey,
      generatedAt: new Date().toISOString(),
      executiveSummary: node
        ? `${node.key} (${node.artifactType}) audited under ${state.profile.standards.join(' / ')}: ${
            node.gapReasons.length > 0
              ? `Found ${node.gapReasons.length} actionable compliance blocker(s) requiring remediation before DHF freeze.`
              : 'Traceability structure is intact; confirm residual risk documentation and independent QA sign-off.'
          }`
        : `Completed compliance gap analysis for ${issueKey}.`,
      findings:
        issueKey === 'MED-3'
          ? [
              {
                severity: 'CRITICAL',
                clause: 'IEC 62304 §5.2 — Bi-Directional Traceability',
                finding: 'MED-3 is an orphan safety requirement with zero linked Design or Verification issues.',
                recommendation: 'Link a quantitative Verification protocol verifying battery fail-safe alert timing.',
              },
              {
                severity: 'MAJOR',
                clause: 'ISO 29148 / FDA 21 CFR 820.30 — Verifiable Language',
                finding: 'Ambiguous adverbs ("quickly", "appropriately") cannot be objectively verified during FDA audit.',
                recommendation: 'Rewrite as: "shall emit Level-2 low-battery telemetry alert within 500 ms at ≤ 15% SoC."',
              },
            ]
          : [
              {
                severity: node?.fmea?.riskLevel === 'UNACCEPTABLE' ? 'CRITICAL' : 'MAJOR',
                clause: 'ISO 14971 §7 — Risk Control & Verification',
                finding:
                  node?.gapReasons[0] ||
                  'Verify residual RPN after hardware/software risk controls are integrated.',
                recommendation:
                  'Attach a dedicated Mitigation control issue and independent QA Verification evidence.',
              },
            ],
      suggestedControls: [
        'Enforce redundant hardware interlock / startup calibration self-test before clinical priming.',
        'Require independent QA Lead 21 CFR Part 11 e-signature (distinct from PR author in Teamwork Graph).',
      ],
    };
  }
  return invokeBridge<AiComplianceReview>('runAiAudit', { issueKey });
}

export async function seedDemoSandbox(isPreview: boolean, projectKey: string) {
  if (isPreview) {
    previewState = buildInitialPreviewReport();
    return {
      createdMap: {
        REQ1: 'MED-1',
        REQ2: 'MED-2',
        REQ3: 'MED-3',
        HAZ1: 'MED-4',
        HAZ2: 'MED-5',
        MIT1: 'MED-6',
        DES1: 'MED-7',
        VER1: 'MED-8',
        CAPA1: 'MED-9',
      },
      linksCreated: 9,
      notes: ['Preview sandbox reset to SmartMed Infusion Pump v2.4 demo state.'],
    };
  }
  return invokeBridge<any>('seedDemoData', { projectKey });
}

export async function previewMcpTool(
  isPreview: boolean,
  projectKey: string,
  tool: string,
  args: Record<string, any>
) {
  if (isPreview) {
    const state = getPreview();
    switch (tool) {
      case 'get-release-readiness':
        return {
          projectKey: state.projectKey,
          profile: state.profile.name,
          gateStatus: state.status,
          readinessScore: state.score,
          blockersCount: state.blockers.length,
          orphanRequirements: state.traceability.orphanRequirements,
          unmitigatedHazards: state.traceability.unmitigatedHazards,
          sodConflictsCount: state.sod.conflicts.length,
          ledgerHeadHash: state.ledgerVerification.headHash,
        };
      case 'audit-issue-traceability': {
        const key = String(args.issueKey || 'MED-1').toUpperCase();
        const node = state.traceability.nodes.find((n) => n.key === key) ?? state.traceability.nodes[0];
        return { ...node, impactRadius: node.downstreamKeys };
      }
      case 'analyze-fmea-risk':
        return args.issueKey
          ? runAiComplianceAudit(true, String(args.issueKey).toUpperCase())
          : {
              projectKey: state.projectKey,
              elevatedRiskRegister: state.fmeaRecords,
              unmitigatedHazards: state.traceability.unmitigatedHazards,
            };
      case 'check-sod-teamwork-graph':
        return state.sod;
      case 'verify-audit-ledger':
        return { projectKey: state.projectKey, ...state.ledgerVerification };
      case 'publish-dhf-confluence':
        return {
          published: true,
          pageId: 'conf-dhf-20261206',
          spaceKey: state.projectKey,
          title: `[RegulaGraph DHF] ${state.projectKey} Release Gate (${state.status} ${state.score}/100)`,
          message: `Preview simulated Confluence DHF publication in space ${state.projectKey}.`,
        };
      default:
        return { status: 'ready', tool, args };
    }
  }
  return invokeBridge<any>('invokeMcpToolPreview', { projectKey, tool, args });
}

export async function autoRemediateGapInJira(
  isPreview: boolean,
  payload: {
    projectKey: string;
    issueKey: string;
    gapKind: 'UNMITIGATED_HAZARD' | 'ORPHAN_REQUIREMENT';
  }
) {
  if (isPreview) {
    const state = getPreview();
    const nextNum = state.traceability.nodes.length + 1;
    const createdKey = `${payload.projectKey}-${nextNum}`;
    const isHazard = payload.gapKind === 'UNMITIGATED_HAZARD';
    const newNode = {
      key: createdKey,
      summary: isHazard
        ? `[MIT-AUTO] Risk Control for ${payload.issueKey}: Dual-point startup ADC calibration self-test`
        : `[VER-AUTO] Verification OQ Protocol for ${payload.issueKey}: Quantitative fail-safe timing test`,
      artifactType: (isHazard ? 'MITIGATION' : 'VERIFICATION') as ArtifactType,
      status: 'Done',
      statusCategory: 'done' as const,
      assigneeName: 'Sarah Lin (QA)',
      assigneeAccountId: 'acc-qa',
      reporterName: 'RegulaGraph AI',
      reporterAccountId: 'system-ai',
      updated: new Date().toISOString(),
      upstreamKeys: [payload.issueKey],
      downstreamKeys: [],
      isOrphan: false,
      hasSuspectLinks: false,
      gapReasons: [],
    };
    state.traceability.nodes.push(newNode);
    state.traceability.edges.push({
      from: payload.issueKey,
      to: createdKey,
      relation: isHazard ? 'mitigated by' : 'verified by',
      suspect: false,
    });
    const src = state.traceability.nodes.find((n) => n.key === payload.issueKey);
    if (src) {
      src.downstreamKeys.push(createdKey);
      src.isOrphan = false;
      src.gapReasons = [];
    }
    if (isHazard) {
      state.traceability.unmitigatedHazards = state.traceability.unmitigatedHazards.filter(
        (k) => k !== payload.issueKey
      );
      if (state.traceability.unmitigatedHazards.length === 0) {
        state.blockers = state.blockers.filter((b) => b.category !== 'FMEA');
      }
      state.score = Math.min(100, state.score + 15);
    } else {
      state.traceability.orphanRequirements = state.traceability.orphanRequirements.filter(
        (k) => k !== payload.issueKey
      );
      if (state.traceability.orphanRequirements.length === 0) {
        state.blockers = state.blockers.filter((b) => b.category !== 'TRACEABILITY');
      }
      state.traceability.coveragePercent = 100;
      state.score = Math.min(100, state.score + 15);
    }
    if (state.blockers.length === 0) {
      state.status = state.warnings.length === 0 ? 'PASS' : 'CONDITIONAL';
    }
    const seq = (state.recentLedger[0]?.seq ?? 0) + 1;
    const prevHash = state.recentLedger[0]?.entryHash ?? '0'.repeat(64);
    const entryHash = await sha256Hex(`${seq}|REMEDIATE|${createdKey}|${prevHash}`);
    const entry: LedgerEntry = {
      seq,
      id: `ATT-MED-${String(seq).padStart(4, '0')}`,
      projectKey: payload.projectKey,
      issueKey: createdKey,
      timestamp: new Date().toISOString(),
      actorAccountId: 'acc-qa',
      actorName: 'Sarah Lin (QA)',
      role: 'CLINICAL_SAFETY',
      decision: 'AUTO_REMEDIATED',
      rationale: `Auto-created ${createdKey} and linked to ${payload.issueKey} to close ${payload.gapKind}.`,
      prevHash,
      entryHash,
    };
    state.recentLedger = [entry, ...state.recentLedger];
    state.ledgerVerification.totalEntries = state.recentLedger.length;
    state.ledgerVerification.headHash = entryHash;
    return { createdKey, sourceKey: payload.issueKey, linked: true, ledgerEntry: entry };
  }
  return invokeBridge<any>('autoRemediateGap', payload);
}

export async function publishDhfToConfluence(
  isPreview: boolean,
  projectKey: string,
  spaceId?: string
) {
  if (isPreview) {
    const state = getPreview();
    const seq = (state.recentLedger[0]?.seq ?? 0) + 1;
    const prevHash = state.recentLedger[0]?.entryHash ?? '0'.repeat(64);
    const entryHash = await sha256Hex(`${seq}|CONFLUENCE_DHF|${projectKey}|${prevHash}`);
    const entry: LedgerEntry = {
      seq,
      id: `ATT-MED-${String(seq).padStart(4, '0')}`,
      projectKey,
      timestamp: new Date().toISOString(),
      actorAccountId: 'acc-ra',
      actorName: 'Dr. Maya Chen',
      role: 'REGULATORY_AFFAIRS',
      decision: 'DHF_PUBLISHED',
      rationale: `Published Design History File (DHF) snapshot to Confluence space ${projectKey} (Preview).`,
      prevHash,
      entryHash,
    };
    state.recentLedger = [entry, ...state.recentLedger];
    state.ledgerVerification.totalEntries = state.recentLedger.length;
    state.ledgerVerification.headHash = entryHash;
    return {
      published: true,
      pageId: 'conf-dhf-preview-01',
      spaceKey: projectKey,
      title: `[RegulaGraph DHF] ${projectKey} Release Gate (${state.status} ${state.score}/100)`,
      message: `Published audit-ready DHF page to Confluence space ${projectKey} and logged SHA-256 ledger entry ${entry.id}.`,
    };
  }
  return invokeBridge<any>('publishDhfConfluence', { projectKey, spaceId });
}

export async function fetchIssueCompliance(
  isPreview: boolean,
  issueKey: string
): Promise<IssueComplianceContext> {
  if (isPreview) {
    const state = getPreview();
    const node =
      state.traceability.nodes.find((n) => n.key === issueKey) ?? state.traceability.nodes[4];
    return {
      projectKey: state.projectKey,
      profile: state.profile,
      issue: {
        key: node.key,
        summary: node.summary,
        description:
          'ISO 14971 / IEC 62304 regulated engineering artifact managed inside SmartMed Infusion Pump Firmware v2.4.',
        status: node.status,
        artifactType: node.artifactType,
        assignee: node.assigneeAccountId
          ? { accountId: node.assigneeAccountId, displayName: node.assigneeName }
          : null,
        links: [
          ...node.upstreamKeys.map((k) => ({
            relationLabel: 'upstream of',
            targetKey: k,
            targetSummary: state.traceability.nodes.find((x) => x.key === k)?.summary || k,
            targetStatus: state.traceability.nodes.find((x) => x.key === k)?.status || 'Open',
          })),
          ...node.downstreamKeys.map((k) => ({
            relationLabel: 'traces to',
            targetKey: k,
            targetSummary: state.traceability.nodes.find((x) => x.key === k)?.summary || k,
            targetStatus: state.traceability.nodes.find((x) => x.key === k)?.status || 'Open',
          })),
        ],
      },
      node,
      fmea: node.fmea ?? null,
      impactRadius: node.downstreamKeys,
      relatedSuspects: state.traceability.suspectLinks.filter(
        (s) => s.sourceKey === node.key || s.targetKey === node.key
      ),
      issueLedger: state.recentLedger.filter((l) => l.issueKey === node.key),
      ledgerVerification: state.ledgerVerification,
    };
  }
  return invokeBridge<IssueComplianceContext>('getIssueCompliance', { issueKey });
}

export async function saveArtifactTypeOverride(
  isPreview: boolean,
  projectKey: string,
  issueKey: string,
  artifactType: ArtifactType
) {
  if (isPreview) {
    const state = getPreview();
    const node = state.traceability.nodes.find((n) => n.key === issueKey);
    if (node) node.artifactType = artifactType;
    return { [issueKey]: artifactType };
  }
  return invokeBridge('setArtifactType', { projectKey, issueKey, artifactType });
}
