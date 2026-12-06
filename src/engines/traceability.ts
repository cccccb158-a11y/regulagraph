import {
  ArtifactType,
  FmeaRecord,
  NormalizedIssue,
  SuspectLinkRecord,
  TraceabilityAnalysis,
  TraceEdge,
  TraceNodeSummary,
} from '../types';

const LABEL_MAP: Array<{ pattern: RegExp; type: ArtifactType }> = [
  { pattern: /^(req|requirement|srs|urs|user-need|reg-req)$/i, type: 'REQUIREMENT' },
  { pattern: /^(haz|hazard|fmea|risk|iso14971)$/i, type: 'HAZARD' },
  { pattern: /^(mit|mitigation|risk-control|control|safeguard)$/i, type: 'MITIGATION' },
  { pattern: /^(des|design|sds|spec|architecture)$/i, type: 'DESIGN' },
  { pattern: /^(ver|verification|val|validation|test|iq|oq|pq|qa-test)$/i, type: 'VERIFICATION' },
  { pattern: /^(capa|ncr|deviation|incident)$/i, type: 'CAPA' },
];

const SUMMARY_PREFIX_MAP: Array<{ pattern: RegExp; type: ArtifactType }> = [
  { pattern: /^\[(REQ|SRS|URS|REQUIREMENT)[^\]]*\]/i, type: 'REQUIREMENT' },
  { pattern: /^\[(HAZ|FMEA|RISK|HAZARD)[^\]]*\]/i, type: 'HAZARD' },
  { pattern: /^\[(MIT|CTRL|CONTROL|MITIGATION)[^\]]*\]/i, type: 'MITIGATION' },
  { pattern: /^\[(DES|SDS|DESIGN|SPEC)[^\]]*\]/i, type: 'DESIGN' },
  { pattern: /^\[(VER|VAL|TEST|OQ|PQ)[^\]]*\]/i, type: 'VERIFICATION' },
  { pattern: /^\[(CAPA|NCR|DEV)[^\]]*\]/i, type: 'CAPA' },
];

export function classifyArtifactType(
  summary: string,
  labels: string[],
  issueType: string,
  override?: ArtifactType
): ArtifactType {
  if (override && override !== 'OTHER') {
    return override;
  }
  for (const label of labels) {
    for (const entry of LABEL_MAP) {
      if (entry.pattern.test(label.trim())) {
        return entry.type;
      }
    }
  }
  for (const entry of SUMMARY_PREFIX_MAP) {
    if (entry.pattern.test(summary.trim())) {
      return entry.type;
    }
  }
  const combined = `${issueType} ${summary}`.toLowerCase();
  if (/\b(capa|corrective action|non-conformance)\b/.test(combined)) return 'CAPA';
  if (/\b(hazard|fmea|failure mode|overdose|thermal runaway)\b/.test(combined)) return 'HAZARD';
  if (/\b(mitigation|risk control|watchdog|interlock|safeguard)\b/.test(combined)) return 'MITIGATION';
  if (/\b(verification|validation|test protocol|test case|iq\/oq)\b/.test(combined)) return 'VERIFICATION';
  if (/\b(design spec|architecture|schematic|sds)\b/.test(combined)) return 'DESIGN';
  if (/\b(requirement|shall |must |srs|urs)\b/.test(combined)) return 'REQUIREMENT';
  return 'OTHER';
}

const ARTIFACT_ORDER: Record<ArtifactType, number> = {
  REQUIREMENT: 1,
  HAZARD: 2,
  DESIGN: 3,
  MITIGATION: 3,
  VERIFICATION: 4,
  CAPA: 5,
  OTHER: 6,
};

function isDownstreamRelation(source: ArtifactType, target: ArtifactType): boolean {
  if (source === 'REQUIREMENT' && (target === 'DESIGN' || target === 'VERIFICATION' || target === 'HAZARD' || target === 'MITIGATION')) {
    return true;
  }
  if (source === 'HAZARD' && (target === 'MITIGATION' || target === 'VERIFICATION' || target === 'CAPA')) {
    return true;
  }
  if ((source === 'DESIGN' || source === 'MITIGATION') && target === 'VERIFICATION') {
    return true;
  }
  if (source === 'CAPA' && (target === 'REQUIREMENT' || target === 'MITIGATION' || target === 'VERIFICATION')) {
    return true;
  }
  return ARTIFACT_ORDER[source] < ARTIFACT_ORDER[target];
}

export function detectCycles(adjacency: Map<string, string[]>): string[][] {
  const visited = new Set<string>();
  const stack = new Set<string>();
  const path: string[] = [];
  const cycles: string[][] = [];
  const seenSignatures = new Set<string>();

  function dfs(node: string) {
    visited.add(node);
    stack.add(node);
    path.push(node);

    const neighbors = adjacency.get(node) ?? [];
    for (const next of neighbors) {
      if (!visited.has(next)) {
        dfs(next);
      } else if (stack.has(next)) {
        const startIdx = path.indexOf(next);
        if (startIdx >= 0) {
          const cycle = [...path.slice(startIdx), next];
          const sig = [...cycle.slice(0, -1)].sort().join('->');
          if (!seenSignatures.has(sig)) {
            seenSignatures.add(sig);
            cycles.push(cycle);
          }
        }
      }
    }

    path.pop();
    stack.delete(node);
  }

  for (const key of adjacency.keys()) {
    if (!visited.has(key)) {
      dfs(key);
    }
  }
  return cycles;
}

export function analyzeTraceability(
  issues: NormalizedIssue[],
  fmeaMap: Map<string, FmeaRecord>,
  storedSuspects: SuspectLinkRecord[],
  unacceptableRpnThreshold: number
): TraceabilityAnalysis {
  const byKey = new Map<string, NormalizedIssue>();
  for (const issue of issues) {
    byKey.set(issue.key, issue);
  }

  const countsByType: Record<ArtifactType, number> = {
    REQUIREMENT: 0,
    HAZARD: 0,
    MITIGATION: 0,
    DESIGN: 0,
    VERIFICATION: 0,
    CAPA: 0,
    OTHER: 0,
  };

  for (const issue of issues) {
    countsByType[issue.artifactType]++;
  }

  // Merge stored suspect links + proactive timestamp drift detection
  const suspectByPair = new Map<string, SuspectLinkRecord>();
  for (const s of storedSuspects) {
    suspectByPair.set(`${s.sourceKey}->${s.targetKey}`, s);
  }

  const edges: TraceEdge[] = [];
  const seenEdges = new Set<string>();
  const upstreamMap = new Map<string, Set<string>>();
  const downstreamMap = new Map<string, Set<string>>();
  const directedAdj = new Map<string, string[]>();

  for (const issue of issues) {
    upstreamMap.set(issue.key, new Set());
    downstreamMap.set(issue.key, new Set());
    directedAdj.set(issue.key, []);
  }

  for (const issue of issues) {
    for (const link of issue.links) {
      const target = byKey.get(link.targetKey);
      if (!target) continue;

      let from = issue.key;
      let to = target.key;
      const relation = link.relationLabel || link.typeName;

      // Orient edges along the V-Model flow when types differ; otherwise respect Jira outward link
      if (issue.artifactType !== target.artifactType) {
        if (!isDownstreamRelation(issue.artifactType, target.artifactType) && isDownstreamRelation(target.artifactType, issue.artifactType)) {
          from = target.key;
          to = issue.key;
        }
      } else if (link.direction === 'inward') {
        from = target.key;
        to = issue.key;
      }

      const edgeSig = `${from}->${to}`;
      if (seenEdges.has(edgeSig)) continue;
      seenEdges.add(edgeSig);

      const fromIssue = byKey.get(from)!;
      const toIssue = byKey.get(to)!;

      // Check timestamp drift: upstream REQ/DESIGN/MITIGATION modified AFTER downstream VERIFICATION was last updated (and test is done or updated earlier by >60s)
      const isDriftCandidate =
        (fromIssue.artifactType === 'REQUIREMENT' ||
          fromIssue.artifactType === 'DESIGN' ||
          fromIssue.artifactType === 'MITIGATION') &&
        toIssue.artifactType === 'VERIFICATION';

      if (isDriftCandidate) {
        const fromMs = Date.parse(fromIssue.updated);
        const toMs = Date.parse(toIssue.updated);
        if (!Number.isNaN(fromMs) && !Number.isNaN(toMs) && fromMs - toMs > 60_000) {
          const existing = suspectByPair.get(edgeSig);
          const resolvedAfterChange =
            existing?.resolved && existing.resolvedAt && Date.parse(existing.resolvedAt) >= fromMs;
          if (!existing || (!existing.resolved && Date.parse(existing.sourceUpdated) < fromMs)) {
            suspectByPair.set(edgeSig, {
              id: `suspect-${from}-${to}`,
              sourceKey: from,
              sourceUpdated: fromIssue.updated,
              targetKey: to,
              targetUpdated: toIssue.updated,
              reason: `Upstream ${fromIssue.artifactType} (${from}) was modified after downstream VERIFICATION (${to}) was last updated.`,
              detectedVia: 'TIMESTAMP_DRIFT',
              detectedAt: new Date().toISOString(),
              resolved: false,
            });
          } else if (existing && existing.resolved && !resolvedAfterChange) {
            // Upstream changed again after previous resolution
            suspectByPair.set(edgeSig, {
              ...existing,
              sourceUpdated: fromIssue.updated,
              resolved: false,
              reason: `Upstream ${fromIssue.artifactType} (${from}) changed again after previous suspect resolution.`,
            });
          }
        }
      }

      const suspectRecord = suspectByPair.get(edgeSig);
      const isSuspect = Boolean(suspectRecord && !suspectRecord.resolved);

      edges.push({ from, to, relation, suspect: isSuspect });
      downstreamMap.get(from)!.add(to);
      upstreamMap.get(to)!.add(from);
      directedAdj.get(from)!.push(to);
    }
  }

  const activeSuspects = Array.from(suspectByPair.values()).filter((s) => !s.resolved);
  const suspectKeySet = new Set<string>();
  for (const s of activeSuspects) {
    suspectKeySet.add(s.sourceKey);
    suspectKeySet.add(s.targetKey);
  }

  // BFS helper to find reachable downstream artifact types (supports multi-hop REQ -> DES -> VER)
  function reachableTypes(startKey: string): Set<ArtifactType> {
    const visited = new Set<string>([startKey]);
    const queue = [startKey];
    const types = new Set<ArtifactType>();
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const next of downstreamMap.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          const nextIssue = byKey.get(next);
          if (nextIssue) types.add(nextIssue.artifactType);
          queue.push(next);
        }
      }
    }
    return types;
  }

  function hasPassingDownstreamVerification(startKey: string): boolean {
    const visited = new Set<string>([startKey]);
    const queue = [startKey];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const next of downstreamMap.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          const nextIssue = byKey.get(next);
          if (nextIssue?.artifactType === 'VERIFICATION' && nextIssue.statusCategory === 'done') {
            return true;
          }
          queue.push(next);
        }
      }
    }
    return false;
  }

  const orphanRequirements: string[] = [];
  const unverifiedRequirements: string[] = [];
  const unmitigatedHazards: string[] = [];
  const nodes: TraceNodeSummary[] = [];

  let totalRequirements = 0;
  let tracedRequirements = 0;
  let verifiedRequirements = 0;

  for (const issue of issues) {
    const upstreamKeys = Array.from(upstreamMap.get(issue.key) ?? []);
    const downstreamKeys = Array.from(downstreamMap.get(issue.key) ?? []);
    const reachable = reachableTypes(issue.key);
    const fmea = fmeaMap.get(issue.key);
    const gapReasons: string[] = [];
    let isOrphan = false;

    if (issue.artifactType === 'REQUIREMENT') {
      totalRequirements++;
      const hasTrace = reachable.has('VERIFICATION') || reachable.has('DESIGN') || reachable.has('MITIGATION');
      const hasVerification = reachable.has('VERIFICATION');
      const hasDoneVerification = hasPassingDownstreamVerification(issue.key);

      if (!hasTrace) {
        isOrphan = true;
        orphanRequirements.push(issue.key);
        gapReasons.push('Orphan requirement: no linked Design, Mitigation, or Verification artifact.');
      } else {
        tracedRequirements++;
      }

      if (!hasVerification) {
        unverifiedRequirements.push(issue.key);
        gapReasons.push('Missing downstream Verification test case.');
      } else if (!hasDoneVerification) {
        unverifiedRequirements.push(issue.key);
        gapReasons.push('Linked Verification test has not reached Done/Passed state.');
      } else if (!suspectKeySet.has(issue.key)) {
        verifiedRequirements++;
      } else {
        gapReasons.push('Downstream Verification test is SUSPECT due to upstream change drift.');
      }
    }

    if (issue.artifactType === 'HAZARD') {
      const hasMitigation = reachable.has('MITIGATION') || upstreamKeys.some((k) => byKey.get(k)?.artifactType === 'MITIGATION');
      const hasVerification = reachable.has('VERIFICATION');
      const rpn = fmea?.rpn ?? 0;

      if (!fmea) {
        gapReasons.push('Hazard lacks ISO 14971 FMEA risk scoring (Severity / Occurrence / Detection).');
      }
      if (rpn >= unacceptableRpnThreshold && !hasMitigation) {
        unmitigatedHazards.push(issue.key);
        gapReasons.push(`Unacceptable FMEA risk (RPN=${rpn} ≥ ${unacceptableRpnThreshold}) has no linked Risk Control / Mitigation.`);
      } else if (!hasMitigation) {
        unmitigatedHazards.push(issue.key);
        gapReasons.push('Hazard has no linked Mitigation / Risk Control.');
      } else if (!hasVerification) {
        gapReasons.push('Hazard mitigation lacks linked Verification evidence.');
      }
    }

    if (issue.artifactType === 'VERIFICATION' && upstreamKeys.length === 0) {
      isOrphan = true;
      gapReasons.push('Unlinked Verification test: not tracing back to any Requirement, Hazard, or Design.');
    }

    if (suspectKeySet.has(issue.key)) {
      if (!gapReasons.some((r) => r.includes('SUSPECT'))) {
        gapReasons.push('Linked to an active SUSPECT drift alert requiring re-verification.');
      }
    }

    nodes.push({
      key: issue.key,
      summary: issue.summary,
      artifactType: issue.artifactType,
      status: issue.status,
      statusCategory: issue.statusCategory,
      assigneeName: issue.assignee?.displayName ?? 'Unassigned',
      assigneeAccountId: issue.assignee?.accountId ?? null,
      reporterName: issue.reporter?.displayName ?? 'Unknown',
      reporterAccountId: issue.reporter?.accountId ?? null,
      updated: issue.updated,
      upstreamKeys,
      downstreamKeys,
      isOrphan,
      hasSuspectLinks: suspectKeySet.has(issue.key),
      fmea,
      gapReasons,
    });
  }

  const cycles = detectCycles(directedAdj);
  const coveragePercent =
    totalRequirements === 0 ? 100 : Math.round((tracedRequirements / totalRequirements) * 100);
  const verifiedPercent =
    totalRequirements === 0 ? 100 : Math.round((verifiedRequirements / totalRequirements) * 100);

  return {
    nodes,
    edges,
    orphanRequirements,
    unmitigatedHazards,
    unverifiedRequirements,
    suspectLinks: activeSuspects,
    cycles,
    coveragePercent,
    verifiedPercent,
    countsByType,
  };
}

export function getImpactRadius(startKey: string, edges: TraceEdge[]): string[] {
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    const arr = adj.get(e.from) ?? [];
    arr.push(e.to);
    adj.set(e.from, arr);
  }
  const visited = new Set<string>([startKey]);
  const queue = [startKey];
  const impacted: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const next of adj.get(curr) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        impacted.push(next);
        queue.push(next);
      }
    }
  }
  return impacted;
}
