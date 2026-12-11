import api, { route } from '@forge/api';
import { classifyArtifactType } from '../engines/traceability';
import {
  ArtifactType,
  JiraLinkRef,
  JiraUserRef,
  NormalizedIssue,
} from '../types';

function extractPlainTextFromAdf(node: unknown): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) {
    return node.map(extractPlainTextFromAdf).filter(Boolean).join('\n');
  }
  if (typeof node === 'object') {
    const rec = node as Record<string, unknown>;
    if (typeof rec.text === 'string') return rec.text;
    if (Array.isArray(rec.content)) {
      return rec.content
        .map(extractPlainTextFromAdf)
        .filter(Boolean)
        .join(rec.type === 'paragraph' || rec.type === 'heading' ? ' ' : '\n');
    }
  }
  return '';
}

function toAdf(text: string) {
  return {
    type: 'doc',
    version: 1,
    content: text.split('\n\n').map((para) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: para }],
    })),
  };
}

function normalizeStatusCategory(key?: string): 'new' | 'indeterminate' | 'done' {
  if (key === 'done') return 'done';
  if (key === 'indeterminate') return 'indeterminate';
  return 'new';
}

function normalizeUser(raw: any): JiraUserRef | null {
  if (!raw || !raw.accountId) return null;
  return {
    accountId: String(raw.accountId),
    displayName: String(raw.displayName || raw.accountId),
    emailAddress: raw.emailAddress ? String(raw.emailAddress) : undefined,
  };
}

export function normalizeJiraIssue(
  raw: any,
  overrides: Record<string, ArtifactType> = {}
): NormalizedIssue {
  const fields = raw.fields || {};
  const links: JiraLinkRef[] = [];

  for (const l of fields.issuelinks || []) {
    if (l.outwardIssue) {
      links.push({
        id: String(l.id || `${raw.key}-out-${l.outwardIssue.key}`),
        typeName: String(l.type?.name || 'Relates'),
        direction: 'outward',
        relationLabel: String(l.type?.outward || l.type?.name || 'relates to'),
        targetKey: String(l.outwardIssue.key),
        targetSummary: String(l.outwardIssue.fields?.summary || ''),
        targetStatus: String(l.outwardIssue.fields?.status?.name || ''),
      });
    } else if (l.inwardIssue) {
      links.push({
        id: String(l.id || `${raw.key}-in-${l.inwardIssue.key}`),
        typeName: String(l.type?.name || 'Relates'),
        direction: 'inward',
        relationLabel: String(l.type?.inward || l.type?.name || 'is related to'),
        targetKey: String(l.inwardIssue.key),
        targetSummary: String(l.inwardIssue.fields?.summary || ''),
        targetStatus: String(l.inwardIssue.fields?.status?.name || ''),
      });
    }
  }

  const summary = String(fields.summary || '');
  const labels: string[] = Array.isArray(fields.labels) ? fields.labels.map(String) : [];
  const issueType = String(fields.issuetype?.name || 'Task');
  const key = String(raw.key);

  return {
    id: String(raw.id || key),
    key,
    summary,
    description: extractPlainTextFromAdf(fields.description).trim(),
    issueType,
    status: String(fields.status?.name || 'To Do'),
    statusCategory: normalizeStatusCategory(fields.status?.statusCategory?.key),
    priority: String(fields.priority?.name || 'Medium'),
    labels,
    created: String(fields.created || new Date().toISOString()),
    updated: String(fields.updated || new Date().toISOString()),
    assignee: normalizeUser(fields.assignee),
    reporter: normalizeUser(fields.reporter),
    links,
    artifactType: classifyArtifactType(summary, labels, issueType, overrides[key]),
  };
}

export async function fetchCurrentUser(): Promise<JiraUserRef> {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/myself`);
    if (res.ok) {
      const data = await res.json();
      return {
        accountId: String(data.accountId || 'unknown-user'),
        displayName: String(data.displayName || 'Current Jira User'),
        emailAddress: data.emailAddress ? String(data.emailAddress) : undefined,
      };
    }
  } catch {
    // fallback below
  }
  return { accountId: 'system-actor', displayName: 'Jira Reviewer' };
}

export async function fetchProjectIssues(
  projectKey: string,
  overrides: Record<string, ArtifactType> = {},
  useAppAuth = false
): Promise<NormalizedIssue[]> {
  const client = useAppAuth ? api.asApp() : api.asUser();
  const safeKey = projectKey.replace(/[^A-Za-z0-9_]/g, '');
  const jql = `project = "${safeKey}" ORDER BY created ASC`;
  const fields = [
    'summary',
    'description',
    'issuetype',
    'status',
    'priority',
    'labels',
    'created',
    'updated',
    'assignee',
    'reporter',
    'issuelinks',
  ];

  // Jira Cloud v3 /search/jql endpoint (standard in 2025/2026) with graceful fallback to /search
  let res = await client.requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql, maxResults: 100, fields }),
  });

  if (res.status === 404 || res.status === 405) {
    res = await client.requestJira(route`/rest/api/3/search`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jql, maxResults: 100, fields }),
    });
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Jira search failed (${res.status}): ${errText.slice(0, 240)}`);
  }

  const data = await res.json();
  const rawIssues = Array.isArray(data.issues) ? data.issues : [];
  return rawIssues.map((raw: any) => normalizeJiraIssue(raw, overrides));
}

export async function fetchSingleIssue(
  issueKey: string,
  overrides: Record<string, ArtifactType> = {},
  useAppAuth = false
): Promise<NormalizedIssue> {
  const client = useAppAuth ? api.asApp() : api.asUser();
  const res = await client.requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,issuetype,status,priority,labels,created,updated,assignee,reporter,issuelinks`
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch issue ${issueKey} (${res.status}): ${errText.slice(0, 200)}`);
  }
  const raw = await res.json();
  return normalizeJiraIssue(raw, overrides);
}

interface SeedSpec {
  ref: string;
  summary: string;
  description: string;
  labels: string[];
  assignToMe?: boolean;
}

const DEMO_SPECS: SeedSpec[] = [
  {
    ref: 'REQ1',
    summary: '[REQ-001] SmartMed Infusion Pump shall clamp flow rate to ≤ 120.0 mL/h (±1.5%)',
    description:
      'IEC 62304 Class C Safety Requirement: The infusion motor controller shall enforce a hard upper flow rate bound of 120.0 mL/h with steady-state tolerance ±1.5% across 24 hours of continuous operation.',
    labels: ['REQ', 'IEC-62304', 'Class-C', 'regulagraph-demo'],
    assignToMe: true,
  },
  {
    ref: 'REQ2',
    summary: '[REQ-002] Occlusion alarm shall trigger within 250 ms at pressure ≥ 150 kPa',
    description:
      'Upstream and downstream line occlusion sensor shall halt infusion and emit audible + visual Level-1 clinical alarm within 250 ms when line pressure exceeds 150 kPa.',
    labels: ['REQ', 'IEC-62304', 'regulagraph-demo'],
    assignToMe: true,
  },
  {
    ref: 'REQ3',
    summary: '[REQ-003] Battery fail-safe telemetry should quickly alert clinicians appropriately',
    description:
      'Orphan safety requirement intentionally seeded for Codegeist demo: lacks linked verification test and contains ambiguous wording for AI compliance review.',
    labels: ['REQ', 'IEC-62304', 'regulagraph-demo'],
  },
  {
    ref: 'HAZ1',
    summary: '[HAZ-001] Unintended bolus overdose due to motor driver runaway',
    description:
      'ISO 14971 Hazard: Single-point firmware hang in PWM duty cycle loop could deliver >200% prescribed drug volume, resulting in severe patient injury.',
    labels: ['HAZ', 'ISO-14971', 'FMEA', 'regulagraph-demo'],
    assignToMe: true,
  },
  {
    ref: 'HAZ2',
    summary: '[HAZ-002] Delayed occlusion detection causing air embolism or therapy interruption',
    description:
      'ISO 14971 Hazard: Pressure transducer drift or uncalibrated ADC channel delays alarm trigger beyond clinical safety window. Intentionally left unmitigated for demo gate inspection.',
    labels: ['HAZ', 'ISO-14971', 'FMEA', 'regulagraph-demo'],
  },
  {
    ref: 'MIT1',
    summary: '[MIT-001] Independent hardware watchdog + dual-channel Hall flow sensor interlock',
    description:
      'Risk Control Measure (ISO 14971 §7): Hardware supervisor MCU monitors Hall-effect flow sensor independently and cuts H-bridge power within 15 ms if rate exceeds 122 mL/h.',
    labels: ['MIT', 'ISO-14971', 'regulagraph-demo'],
  },
  {
    ref: 'DES1',
    summary: '[DES-001] Closed-loop PID Pump Controller & Supervisor Watchdog Architecture',
    description:
      'Software Design Specification (SDS v2.4): Dual-MCU split architecture separating clinical UI from real-time Cortex-M33 infusion control loop.',
    labels: ['DES', 'IEC-62304', 'regulagraph-demo'],
  },
  {
    ref: 'VER1',
    summary: '[VER-001] OQ Bench Protocol: 24h Flow Accuracy & Over-Rate Interlock Fault Injection',
    description:
      'Verification Protocol covering REQ-001 and MIT-001: Inject synthetic PWM runaway fault and assert hardware interlock cuts actuator power in ≤ 15 ms with ±1.2% nominal accuracy.',
    labels: ['VER', 'OQ', 'IEC-62304', 'regulagraph-demo'],
    assignToMe: true, // Intentionally creates a Segregation of Duties conflict with REQ-001!
  },
  {
    ref: 'CAPA1',
    summary: '[CAPA-001] Field Advisory 2026-Q3: Calibration drift on batch B42 pressure transducers',
    description:
      'Corrective & Preventive Action linked to HAZ-002 and REQ-002: Mandate dual-point startup self-test before pump priming.',
    labels: ['CAPA', 'ISO-13485', 'regulagraph-demo'],
  },
];

const DEMO_LINKS: Array<{ from: string; to: string }> = [
  { from: 'REQ1', to: 'DES1' },
  { from: 'REQ1', to: 'VER1' },
  { from: 'REQ1', to: 'HAZ1' },
  { from: 'HAZ1', to: 'MIT1' },
  { from: 'MIT1', to: 'VER1' },
  { from: 'REQ2', to: 'HAZ2' },
  { from: 'CAPA1', to: 'HAZ2' },
  { from: 'CAPA1', to: 'REQ2' },
];

export async function seedRegulatorySandboxInJira(
  projectKey: string,
  currentUser: JiraUserRef
): Promise<{
  createdMap: Record<string, string>;
  linksCreated: number;
  notes: string[];
}> {
  const notes: string[] = [];

  // Idempotency guard: avoid duplicating demo issues if sandbox was already seeded
  const existingIssues = await fetchProjectIssues(projectKey);
  const existingDemo = existingIssues.filter((i) => i.labels.includes('regulagraph-demo'));
  if (existingDemo.length >= 6) {
    const existingMap: Record<string, string> = {};
    existingDemo.forEach((iss, idx) => {
      existingMap[`EXISTING_${idx + 1}`] = iss.key;
    });
    notes.push(
      `Regulatory sandbox already seeded (${existingDemo.length} demo artifacts present); skipped duplicate creation.`
    );
    return { createdMap: existingMap, linksCreated: 0, notes };
  }

  // 1. Discover valid non-subtask issue type for this project
  let issueTypeId: string | undefined;
  let issueTypeName = 'Task';
  try {
    const metaRes = await api
      .asUser()
      .requestJira(route`/rest/api/3/project/${projectKey}`);
    if (metaRes.ok) {
      const proj = await metaRes.json();
      const types: any[] = Array.isArray(proj.issueTypes) ? proj.issueTypes : [];
      const preferred =
        types.find((t) => !t.subtask && /^task$/i.test(t.name)) ||
        types.find((t) => !t.subtask && /^story$/i.test(t.name)) ||
        types.find((t) => !t.subtask);
      if (preferred) {
        issueTypeId = String(preferred.id);
        issueTypeName = String(preferred.name);
      }
    }
  } catch {
    notes.push('Using default issue type "Task".');
  }

  // 2. Discover a valid link type name
  let linkTypeName = 'Relates';
  try {
    const ltRes = await api.asUser().requestJira(route`/rest/api/3/issueLinkType`);
    if (ltRes.ok) {
      const ltData = await ltRes.json();
      const types: any[] = ltData.issueLinkTypes || [];
      const found =
        types.find((t) => /relate/i.test(t.name)) ||
        types.find((t) => /block/i.test(t.name)) ||
        types[0];
      if (found?.name) linkTypeName = String(found.name);
    }
  } catch {
    notes.push('Using default link type "Relates".');
  }

  // 3. Create issues
  const createdMap: Record<string, string> = {};
  for (const spec of DEMO_SPECS) {
    const fields: Record<string, unknown> = {
      project: { key: projectKey },
      summary: spec.summary,
      description: toAdf(spec.description),
      issuetype: issueTypeId ? { id: issueTypeId } : { name: issueTypeName },
      labels: spec.labels,
    };
    if (spec.assignToMe && currentUser.accountId && currentUser.accountId !== 'system-actor') {
      fields.assignee = { accountId: currentUser.accountId };
    }

    const res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    });

    if (res.ok) {
      const created = await res.json();
      createdMap[spec.ref] = String(created.key);
    } else {
      const errTxt = await res.text();
      notes.push(`Skipped ${spec.ref}: ${errTxt.slice(0, 120)}`);
    }
  }

  // 4. Create traceability links
  let linksCreated = 0;
  for (const pair of DEMO_LINKS) {
    const inwardKey = createdMap[pair.from];
    const outwardKey = createdMap[pair.to];
    if (!inwardKey || !outwardKey) continue;
    const res = await api.asUser().requestJira(route`/rest/api/3/issueLink`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: { name: linkTypeName },
        inwardIssue: { key: inwardKey },
        outwardIssue: { key: outwardKey },
      }),
    });
    if (res.ok) linksCreated++;
  }

  return { createdMap, linksCreated, notes };
}

export async function createLinkedComplianceArtifactInJira(params: {
  projectKey: string;
  sourceIssueKey: string;
  summary: string;
  description: string;
  labels: string[];
}): Promise<{ createdKey: string; linked: boolean }> {
  let issueTypeId: string | undefined;
  let issueTypeName = 'Task';
  try {
    const metaRes = await api
      .asUser()
      .requestJira(route`/rest/api/3/project/${params.projectKey}`);
    if (metaRes.ok) {
      const proj = await metaRes.json();
      const types: any[] = Array.isArray(proj.issueTypes) ? proj.issueTypes : [];
      const preferred =
        types.find((t) => !t.subtask && /^task$/i.test(t.name)) ||
        types.find((t) => !t.subtask && /^story$/i.test(t.name)) ||
        types.find((t) => !t.subtask);
      if (preferred) {
        issueTypeId = String(preferred.id);
        issueTypeName = String(preferred.name);
      }
    }
  } catch {
    // default Task
  }

  const createRes = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        project: { key: params.projectKey },
        summary: params.summary,
        description: toAdf(params.description),
        issuetype: issueTypeId ? { id: issueTypeId } : { name: issueTypeName },
        labels: params.labels,
      },
    }),
  });

  if (!createRes.ok) {
    const errTxt = await createRes.text();
    throw new Error(`Failed to create Jira artifact (${createRes.status}): ${errTxt.slice(0, 200)}`);
  }

  const created = await createRes.json();
  const createdKey = String(created.key);

  let linkTypeName = 'Relates';
  try {
    const ltRes = await api.asUser().requestJira(route`/rest/api/3/issueLinkType`);
    if (ltRes.ok) {
      const ltData = await ltRes.json();
      const types: any[] = ltData.issueLinkTypes || [];
      const found =
        types.find((t) => /relate/i.test(t.name)) ||
        types.find((t) => /block/i.test(t.name)) ||
        types[0];
      if (found?.name) linkTypeName = String(found.name);
    }
  } catch {
    // default Relates
  }

  const linkRes = await api.asUser().requestJira(route`/rest/api/3/issueLink`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: { name: linkTypeName },
      inwardIssue: { key: params.sourceIssueKey },
      outwardIssue: { key: createdKey },
    }),
  });

  return { createdKey, linked: linkRes.ok };
}

export async function postAuditCommentToJira(
  issueKey: string,
  commentText: string
): Promise<boolean> {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: toAdf(commentText) }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
