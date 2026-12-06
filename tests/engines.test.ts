import { describe, expect, it } from 'vitest';
import { buildFmeaRecord, runDeterministicComplianceReview } from '../src/engines/fmea';
import { evaluateReleaseGate, getComplianceProfile } from '../src/engines/gate';
import { createNextLedgerEntry, GENESIS_HASH, verifyLedgerChain } from '../src/engines/ledger';
import { analyzeSegregationOfDuties } from '../src/engines/sod';
import {
  analyzeTraceability,
  classifyArtifactType,
  getImpactRadius,
} from '../src/engines/traceability';
import { buildConfluenceDhfStorageHtml } from '../src/services/confluence';
import { LedgerEntry, NormalizedIssue, TeamworkGraphUserContext } from '../src/types';

function makeIssue(partial: Partial<NormalizedIssue> & { key: string; summary: string }): NormalizedIssue {
  const labels = partial.labels ?? [];
  const issueType = partial.issueType ?? 'Task';
  return {
    id: partial.id ?? partial.key,
    key: partial.key,
    summary: partial.summary,
    description: partial.description ?? 'Detailed medical device engineering specification with ±1.5% tolerance.',
    issueType,
    status: partial.status ?? 'In Progress',
    statusCategory: partial.statusCategory ?? 'indeterminate',
    priority: partial.priority ?? 'High',
    labels,
    created: partial.created ?? '2026-12-01T10:00:00.000Z',
    updated: partial.updated ?? '2026-12-02T10:00:00.000Z',
    assignee: partial.assignee ?? null,
    reporter: partial.reporter ?? null,
    links: partial.links ?? [],
    artifactType:
      partial.artifactType ?? classifyArtifactType(partial.summary, labels, issueType),
  };
}

describe('RegulaGraph Core Regulatory Engines', () => {
  it('classifies V-Model artifacts accurately across labels, prefixes, and overrides', () => {
    expect(classifyArtifactType('[REQ-001] Clamp flow rate', [], 'Task')).toBe('REQUIREMENT');
    expect(classifyArtifactType('Overdose risk', ['FMEA'], 'Task')).toBe('HAZARD');
    expect(classifyArtifactType('Hardware watchdog interlock', [], 'Task')).toBe('MITIGATION');
    expect(classifyArtifactType('Bench verification test protocol', [], 'Task')).toBe('VERIFICATION');
    expect(classifyArtifactType('Random task', [], 'Task', 'CAPA')).toBe('CAPA');
  });

  it('detects orphan requirements, unmitigated high-RPN hazards, suspect timestamp drift, and impact radius', () => {
    const req1 = makeIssue({
      key: 'MED-1',
      summary: '[REQ-001] Flow clamp ≤ 120 mL/h',
      labels: ['REQ'],
      updated: '2026-12-06T12:00:00.000Z', // Updated AFTER verification!
      links: [
        {
          id: 'l1',
          typeName: 'Relates',
          direction: 'outward',
          relationLabel: 'relates to',
          targetKey: 'MED-4',
          targetSummary: '[VER-001] Bench test',
          targetStatus: 'Done',
        },
      ],
    });
    const reqOrphan = makeIssue({
      key: 'MED-2',
      summary: '[REQ-002] Orphan battery alert',
      labels: ['REQ'],
      links: [],
    });
    const hazUnmitigated = makeIssue({
      key: 'MED-3',
      summary: '[HAZ-001] Unmitigated pressure drift',
      labels: ['HAZ'],
      links: [],
    });
    const ver1 = makeIssue({
      key: 'MED-4',
      summary: '[VER-001] Flow OQ bench test',
      labels: ['VER'],
      status: 'Done',
      statusCategory: 'done',
      updated: '2026-12-04T09:00:00.000Z',
      links: [
        {
          id: 'l1',
          typeName: 'Relates',
          direction: 'inward',
          relationLabel: 'relates to',
          targetKey: 'MED-1',
          targetSummary: '[REQ-001] Flow clamp',
          targetStatus: 'In Progress',
        },
      ],
    });

    const fmeaMap = new Map([
      [
        'MED-3',
        buildFmeaRecord({
          issueKey: 'MED-3',
          severity: 5,
          occurrence: 4,
          detection: 4,
          hazardCause: 'Sensor drift',
          clinicalOrSafetyEffect: 'Delayed alarm',
          updatedBy: 'QA Engineer',
        }),
      ],
    ]);

    const trace = analyzeTraceability([req1, reqOrphan, hazUnmitigated, ver1], fmeaMap, [], 45);
    expect(trace.orphanRequirements).toEqual(['MED-2']);
    expect(trace.unmitigatedHazards).toEqual(['MED-3']);
    expect(trace.suspectLinks.length).toBe(1);
    expect(trace.suspectLinks[0].sourceKey).toBe('MED-1');
    expect(trace.suspectLinks[0].targetKey).toBe('MED-4');
    expect(trace.coveragePercent).toBe(50);
    expect(getImpactRadius('MED-1', trace.edges)).toEqual(['MED-4']);
  });

  it('computes ISO 14971 FMEA RPN bands and catches ambiguous requirement wording', () => {
    const high = buildFmeaRecord({
      issueKey: 'MED-3',
      severity: 5,
      occurrence: 4,
      detection: 3,
      hazardCause: 'PWM hang',
      clinicalOrSafetyEffect: 'Bolus overdose',
      updatedBy: 'Safety Lead',
    });
    expect(high.rpn).toBe(60);
    expect(high.riskLevel).toBe('UNACCEPTABLE');

    const reqWeak = makeIssue({
      key: 'MED-9',
      summary: '[REQ-009] System should quickly notify appropriately',
      description: 'Short desc',
      labels: ['REQ'],
      links: [],
    });
    const review = runDeterministicComplianceReview(
      'MED',
      getComplianceProfile('MEDTECH_IEC62304'),
      reqWeak
    );
    expect(review.findings.some((f) => f.finding.includes('Ambiguous'))).toBe(true);
    expect(review.findings.some((f) => f.severity === 'CRITICAL')).toBe(true);
  });

  it('maintains SHA-256 hash-chained 21 CFR Part 11 ledger and detects single-bit tampering', () => {
    const entries: LedgerEntry[] = [];
    const e1 = createNextLedgerEntry(entries, {
      projectKey: 'MED',
      issueKey: 'MED-1',
      actorAccountId: 'acc-qa',
      actorName: 'Dr. Lin (QA)',
      role: 'QA_LEAD',
      decision: 'APPROVED',
      rationale: 'Verified against IEC 62304 bench evidence.',
      timestamp: '2026-12-06T08:00:00.000Z',
    });
    entries.push(e1);
    expect(e1.prevHash).toBe(GENESIS_HASH);

    const e2 = createNextLedgerEntry(entries, {
      projectKey: 'MED',
      issueKey: 'MED-4',
      actorAccountId: 'acc-reg',
      actorName: 'Elena (RA)',
      role: 'REGULATORY_AFFAIRS',
      decision: 'APPROVED',
      rationale: 'Design History File sign-off complete.',
      timestamp: '2026-12-06T09:00:00.000Z',
    });
    entries.push(e2);
    expect(e2.prevHash).toBe(e1.entryHash);

    const validCheck = verifyLedgerChain(entries);
    expect(validCheck.valid).toBe(true);
    expect(validCheck.totalEntries).toBe(2);

    // Tamper entry #1 rationale
    const tampered = [{ ...e1, rationale: 'Tampered rationale' }, e2];
    const tamperedCheck = verifyLedgerChain(tampered);
    expect(tamperedCheck.valid).toBe(false);
    expect(tamperedCheck.brokenAtSeq).toBe(1);
  });

  it('detects Teamwork Graph & Jira Segregation of Duties conflicts and transitions gate BLOCKED -> PASS', () => {
    const devUser = { accountId: 'acc-dev', displayName: 'Alex Dev' };
    const qaUser = { accountId: 'acc-qa', displayName: 'Sarah QA' };

    const req = makeIssue({
      key: 'MED-1',
      summary: '[REQ-001] Flow rate ≤ 120 mL/h (±1.5%)',
      labels: ['REQ'],
      assignee: devUser,
      reporter: devUser,
      updated: '2026-12-01T10:00:00.000Z',
      links: [
        {
          id: 'l1',
          typeName: 'Relates',
          direction: 'outward',
          relationLabel: 'relates to',
          targetKey: 'MED-2',
          targetSummary: '[VER-001] Bench OQ',
          targetStatus: 'Done',
        },
      ],
    });
    const verSameOwner = makeIssue({
      key: 'MED-2',
      summary: '[VER-001] Bench OQ Flow Rate Verification',
      labels: ['VER'],
      status: 'Done',
      statusCategory: 'done',
      assignee: devUser, // SoD violation!
      updated: '2026-12-05T10:00:00.000Z',
    });

    const twgContexts: TeamworkGraphUserContext[] = [
      {
        accountId: 'acc-dev',
        displayName: 'Alex Dev',
        teams: [{ id: 't1', displayName: 'Embedded Firmware' }],
        assignedWorkItemCount: 2,
        pullRequestCount: 1,
        pullRequestTitles: ['fix(pump): MED-1 clamp pwm loop'],
        source: 'TEAMWORK_GRAPH_LIVE',
      },
    ];

    const trace = analyzeTraceability([req, verSameOwner], new Map(), [], 45);
    const sodBad = analyzeSegregationOfDuties(
      [req, verSameOwner],
      trace.edges,
      [],
      twgContexts,
      true,
      'Live TWG'
    );
    expect(sodBad.conflicts.length).toBe(1);
    expect(sodBad.conflicts[0].ruleCode).toBe('SOD_REQ_VER_SAME_OWNER');

    const blockedGate = evaluateReleaseGate({
      projectKey: 'MED',
      profileId: 'MEDTECH_IEC62304',
      issues: [req, verSameOwner],
      fmeaRecords: [],
      storedSuspects: [],
      sod: sodBad,
      ledger: [],
    });
    expect(blockedGate.status).toBe('BLOCKED');

    // Now reassign verification to independent QA user + add QA approval signature -> PASS!
    const verIndependent = { ...verSameOwner, assignee: qaUser };
    const cleanLedger = [
      createNextLedgerEntry([], {
        projectKey: 'MED',
        issueKey: 'MED-1',
        actorAccountId: qaUser.accountId,
        actorName: qaUser.displayName,
        role: 'QA_LEAD',
        decision: 'APPROVED',
        rationale: 'Independent verification passed.',
      }),
    ];
    const sodClean = analyzeSegregationOfDuties(
      [req, verIndependent],
      trace.edges,
      cleanLedger,
      twgContexts,
      true,
      'Live TWG'
    );
    const passGate = evaluateReleaseGate({
      projectKey: 'MED',
      profileId: 'MEDTECH_IEC62304',
      issues: [req, verIndependent],
      fmeaRecords: [],
      storedSuspects: [],
      sod: sodClean,
      ledger: cleanLedger,
    });
    expect(passGate.status).toBe('PASS');
    expect(passGate.score).toBe(100);

    const dhfXml = buildConfluenceDhfStorageHtml(passGate);
    expect(dhfXml).toContain('RegulaGraph Automated Design History File');
    expect(dhfXml).toContain('PASS (100/100)');
    expect(dhfXml).toContain(passGate.ledgerVerification.headHash);
  });
});
