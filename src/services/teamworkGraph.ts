import api from '@forge/api';
import { NormalizedIssue, TeamworkGraphUserContext } from '../types';

const TWG_USER_CONTEXT_QUERY = `
  query RegulaGraphUserContext($userId: ID!) {
    atlassianTeamsByUser(userId: $userId, first: 10) {
      edges {
        node {
          id
          displayName
        }
      }
    }
    atlassianUserAssignedJiraWorkItems(userId: $userId, first: 25) {
      edges {
        node {
          id
          displayName
        }
      }
    }
    atlassianUserPullRequests(userId: $userId, first: 25) {
      edges {
        node {
          id
          displayName
        }
      }
    }
  }
`;

function toUserAri(accountId: string): string {
  if (accountId.startsWith('ari:')) return accountId;
  return `ari:cloud:identity::user/${accountId}`;
}

export async function fetchTeamworkGraphContexts(
  issues: NormalizedIssue[],
  useAppAuth = false
): Promise<{
  connected: boolean;
  note: string;
  userContexts: TeamworkGraphUserContext[];
}> {
  // Collect distinct involved actors (cap to 8 users to stay well within Forge function timeout)
  const usersMap = new Map<string, string>();
  for (const issue of issues) {
    if (issue.assignee?.accountId) {
      usersMap.set(issue.assignee.accountId, issue.assignee.displayName);
    }
    if (issue.reporter?.accountId) {
      usersMap.set(issue.reporter.accountId, issue.reporter.displayName);
    }
  }

  const users = Array.from(usersMap.entries()).slice(0, 8);
  const contexts: TeamworkGraphUserContext[] = [];

  if (useAppAuth || users.length === 0) {
    return {
      connected: false,
      note: useAppAuth
        ? 'Background trigger ran in app context; Teamwork Graph requires interactive user context.'
        : 'No assigned Jira users in project yet.',
      userContexts: [],
    };
  }

  let anyLiveSuccess = false;
  let lastErrorNote = '';

  for (const [accountId, displayName] of users) {
    const localAssignedCount = issues.filter((i) => i.assignee?.accountId === accountId).length;
    try {
      const requester = api.asUser() as any;
      if (typeof requester.requestTeamworkGraph !== 'function') {
        throw new Error('requestTeamworkGraph API not available in current runtime');
      }

      const response = await requester.requestTeamworkGraph(TWG_USER_CONTEXT_QUERY, {
        userId: toUserAri(accountId),
      });

      if (!response.ok) {
        lastErrorNote = `Teamwork Graph HTTP ${response.status}`;
        contexts.push({
          accountId,
          displayName,
          teams: [],
          assignedWorkItemCount: localAssignedCount,
          pullRequestCount: 0,
          pullRequestTitles: [],
          source: 'JIRA_CONTEXT_FALLBACK',
        });
        continue;
      }

      const payload = await response.json();
      const data = payload?.data;
      if (data) {
        anyLiveSuccess = true;
        const teams = (data.atlassianTeamsByUser?.edges || [])
          .map((e: any) => ({
            id: String(e?.node?.id || ''),
            displayName: String(e?.node?.displayName || ''),
          }))
          .filter((t: any) => t.displayName);

        const workItems = data.atlassianUserAssignedJiraWorkItems?.edges || [];
        const prs = data.atlassianUserPullRequests?.edges || [];
        const prTitles = prs
          .map((e: any) => String(e?.node?.displayName || ''))
          .filter(Boolean);

        contexts.push({
          accountId,
          displayName,
          teams,
          assignedWorkItemCount: Math.max(workItems.length, localAssignedCount),
          pullRequestCount: prs.length,
          pullRequestTitles: prTitles,
          source: 'TEAMWORK_GRAPH_LIVE',
        });
      } else {
        lastErrorNote = payload?.errors?.[0]?.message || 'Empty Teamwork Graph response';
        contexts.push({
          accountId,
          displayName,
          teams: [],
          assignedWorkItemCount: localAssignedCount,
          pullRequestCount: 0,
          pullRequestTitles: [],
          source: 'JIRA_CONTEXT_FALLBACK',
        });
      }
    } catch (err: any) {
      lastErrorNote = err?.message || 'Teamwork Graph unavailable on this sandbox';
      contexts.push({
        accountId,
        displayName,
        teams: [],
        assignedWorkItemCount: localAssignedCount,
        pullRequestCount: 0,
        pullRequestTitles: [],
        source: 'JIRA_CONTEXT_FALLBACK',
      });
    }
  }

  return {
    connected: anyLiveSuccess,
    note: anyLiveSuccess
      ? `Live Atlassian Teamwork Graph queried for ${users.length} contributor(s) across Teams, Jira Work Items, and Pull Requests.`
      : `Teamwork Graph fallback active (${lastErrorNote || 'sandbox preview disabled'}); SoD rules evaluated via live Jira ownership & audit ledger.`,
    userContexts: contexts,
  };
}
