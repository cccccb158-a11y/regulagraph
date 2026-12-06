import { createNextLedgerEntry } from './engines/ledger';
import { fetchSingleIssue } from './services/jira';
import {
  getArtifactOverrides,
  getLedger,
  getSuspectLinks,
  saveLedger,
  saveSuspectLinks,
} from './services/storage';
import { SuspectLinkRecord } from './types';

/**
 * Real-time Jira Event Trigger (avi:jira:updated:issue).
 * Whenever a regulated upstream artifact (REQUIREMENT / DESIGN / MITIGATION) is updated,
 * automatically flags all linked Verification tests as SUSPECT and appends a SHA-256 audit entry.
 */
export async function onIssueUpdated(event: any) {
  try {
    const issueKey: string | undefined = event?.issue?.key;
    if (!issueKey) return;

    const projectKey = issueKey.split('-')[0].toUpperCase();
    const overrides = await getArtifactOverrides(projectKey);
    const updatedIssue = await fetchSingleIssue(issueKey, overrides, true);

    const isUpstreamRegulated =
      updatedIssue.artifactType === 'REQUIREMENT' ||
      updatedIssue.artifactType === 'DESIGN' ||
      updatedIssue.artifactType === 'MITIGATION';

    if (!isUpstreamRegulated || updatedIssue.links.length === 0) {
      return;
    }

    const existingSuspects = await getSuspectLinks(projectKey);
    const nextSuspects = [...existingSuspects];
    const newlyFlagged: string[] = [];
    const now = new Date().toISOString();

    for (const link of updatedIssue.links) {
      try {
        const linkedIssue = await fetchSingleIssue(link.targetKey, overrides, true);
        if (linkedIssue.artifactType !== 'VERIFICATION') continue;

        const id = `suspect-${updatedIssue.key}-${linkedIssue.key}`;
        const record: SuspectLinkRecord = {
          id,
          sourceKey: updatedIssue.key,
          sourceUpdated: updatedIssue.updated || now,
          targetKey: linkedIssue.key,
          targetUpdated: linkedIssue.updated || now,
          reason: `Real-time trigger: upstream ${updatedIssue.artifactType} (${updatedIssue.key}) was modified; re-verify ${linkedIssue.key}.`,
          detectedVia: 'JIRA_UPDATE_TRIGGER',
          detectedAt: now,
          resolved: false,
        };

        const idx = nextSuspects.findIndex((s) => s.id === id);
        if (idx >= 0) nextSuspects[idx] = record;
        else nextSuspects.push(record);
        newlyFlagged.push(linkedIssue.key);
      } catch (innerErr) {
        console.warn(`Could not inspect linked issue ${link.targetKey}:`, innerErr);
      }
    }

    if (newlyFlagged.length > 0) {
      await saveSuspectLinks(projectKey, nextSuspects);
      const ledger = await getLedger(projectKey);
      const actorName = event?.atlassianId
        ? `Jira User (${event.atlassianId})`
        : 'Jira Event Trigger';
      const entry = createNextLedgerEntry(ledger, {
        projectKey,
        issueKey: updatedIssue.key,
        actorAccountId: String(event?.atlassianId || 'system-trigger'),
        actorName,
        role: 'SYSTEM_TRIGGER',
        decision: 'SUSPECT_FLAGGED',
        rationale: `Upstream ${updatedIssue.artifactType} ${updatedIssue.key} updated; auto-flagged downstream verification(s) as SUSPECT: ${newlyFlagged.join(', ')}.`,
        metadata: { flaggedTargets: newlyFlagged },
      });
      await saveLedger(projectKey, [...ledger, entry]);
      console.log(`RegulaGraph trigger flagged suspect links for ${updatedIssue.key} -> ${newlyFlagged.join(', ')}`);
    }
  } catch (err) {
    console.error('RegulaGraph onIssueUpdated trigger error:', err);
  }
}
