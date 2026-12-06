import {
  LedgerEntry,
  NormalizedIssue,
  SoDAnalysis,
  SoDConflict,
  TeamworkGraphUserContext,
  TraceEdge,
} from '../types';

export function analyzeSegregationOfDuties(
  issues: NormalizedIssue[],
  edges: TraceEdge[],
  ledger: LedgerEntry[],
  userContexts: TeamworkGraphUserContext[],
  teamworkGraphConnected: boolean,
  teamworkGraphNote: string
): SoDAnalysis {
  const byKey = new Map<string, NormalizedIssue>();
  for (const issue of issues) {
    byKey.set(issue.key, issue);
  }

  const contextByAccount = new Map<string, TeamworkGraphUserContext>();
  const teamSet = new Set<string>();
  for (const ctx of userContexts) {
    contextByAccount.set(ctx.accountId, ctx);
    for (const t of ctx.teams) {
      if (t.displayName) teamSet.add(t.displayName);
    }
  }

  const conflicts: SoDConflict[] = [];
  const seenConflictIds = new Set<string>();

  const pushConflict = (c: SoDConflict) => {
    if (!seenConflictIds.has(c.id)) {
      seenConflictIds.add(c.id);
      conflicts.push(c);
    }
  };

  // Rule 1: Same person owns both upstream REQUIREMENT/DESIGN and downstream VERIFICATION
  for (const edge of edges) {
    const src = byKey.get(edge.from);
    const dst = byKey.get(edge.to);
    if (!src || !dst) continue;

    if (
      (src.artifactType === 'REQUIREMENT' || src.artifactType === 'DESIGN') &&
      dst.artifactType === 'VERIFICATION'
    ) {
      const srcOwner = src.assignee?.accountId;
      const dstOwner = dst.assignee?.accountId;
      if (srcOwner && dstOwner && srcOwner === dstOwner) {
        const name = src.assignee?.displayName ?? srcOwner;
        pushConflict({
          id: `sod-req-ver-${src.key}-${dst.key}-${srcOwner}`,
          severity: 'HIGH',
          ruleCode: 'SOD_REQ_VER_SAME_OWNER',
          actorAccountId: srcOwner,
          actorName: name,
          involvedKeys: [src.key, dst.key],
          description: `${name} is assigned to both ${src.artifactType} (${src.key}) and its Verification test (${dst.key}). Regulated QA requires an independent verifier.`,
          evidenceSource: teamworkGraphConnected ? 'TEAMWORK_GRAPH' : 'JIRA_OWNERSHIP',
        });
      }
    }

    // Rule 2: Same person owns both HAZARD and MITIGATION without independent QA check
    if (src.artifactType === 'HAZARD' && dst.artifactType === 'MITIGATION') {
      const srcOwner = src.assignee?.accountId;
      const dstOwner = dst.assignee?.accountId;
      if (srcOwner && dstOwner && srcOwner === dstOwner) {
        const name = src.assignee?.displayName ?? srcOwner;
        pushConflict({
          id: `sod-haz-mit-${src.key}-${dst.key}-${srcOwner}`,
          severity: 'MEDIUM',
          ruleCode: 'SOD_HAZARD_MITIGATION_SAME_OWNER',
          actorAccountId: srcOwner,
          actorName: name,
          involvedKeys: [src.key, dst.key],
          description: `${name} owns both Hazard analysis (${src.key}) and Risk Mitigation (${dst.key}). Consider independent risk review.`,
          evidenceSource: 'JIRA_OWNERSHIP',
        });
      }
    }
  }

  // Rule 3: Self-Approval on 21 CFR Part 11 Ledger
  for (const entry of ledger) {
    if (entry.decision !== 'APPROVED' || !entry.issueKey) continue;
    const issue = byKey.get(entry.issueKey);
    if (!issue) continue;
    const isAuthorOrAssignee =
      issue.assignee?.accountId === entry.actorAccountId ||
      issue.reporter?.accountId === entry.actorAccountId;
    if (isAuthorOrAssignee) {
      pushConflict({
        id: `sod-self-sign-${entry.issueKey}-${entry.actorAccountId}`,
        severity: 'HIGH',
        ruleCode: 'SOD_SELF_SIGNOFF',
        actorAccountId: entry.actorAccountId,
        actorName: entry.actorName,
        involvedKeys: [entry.issueKey],
        description: `${entry.actorName} recorded an APPROVED e-signature (${entry.id}) on ${entry.issueKey}, which they authored or own.`,
        evidenceSource: 'LEDGER',
      });
    }
  }

  // Rule 4: Teamwork Graph cross-product PR author vs QA Approver overlap
  for (const entry of ledger) {
    if (entry.decision !== 'APPROVED') continue;
    const ctx = contextByAccount.get(entry.actorAccountId);
    if (!ctx || ctx.pullRequestCount === 0) continue;
    const matchingPr = ctx.pullRequestTitles.find((t) =>
      entry.issueKey ? t.toUpperCase().includes(entry.issueKey.toUpperCase()) : false
    );
    if (matchingPr) {
      pushConflict({
        id: `sod-pr-approver-${entry.issueKey ?? entry.projectKey}-${entry.actorAccountId}`,
        severity: 'HIGH',
        ruleCode: 'SOD_PR_APPROVER_OVERLAP',
        actorAccountId: entry.actorAccountId,
        actorName: entry.actorName,
        involvedKeys: entry.issueKey ? [entry.issueKey] : [],
        description: `Teamwork Graph detected ${entry.actorName} authored PR "${matchingPr}" AND signed off compliance approval (${entry.id}).`,
        evidenceSource: 'TEAMWORK_GRAPH',
      });
    }
  }

  return {
    conflicts,
    teamworkGraphConnected,
    teamworkGraphNote,
    userContexts,
    distinctTeamsCovered: Array.from(teamSet),
  };
}
