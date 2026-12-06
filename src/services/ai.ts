import { chat } from '@forge/llm';
import { runDeterministicComplianceReview } from '../engines/fmea';
import {
  AiComplianceReview,
  ComplianceProfile,
  FmeaRecord,
  NormalizedIssue,
} from '../types';

const FORGE_LLM_MODEL = 'claude-sonnet-4-6';

function extractJsonBlock(raw: string): any | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function runZeroEgressAiReview(params: {
  projectKey: string;
  profile: ComplianceProfile;
  issue: NormalizedIssue;
  fmea?: FmeaRecord;
  relatedContext?: string;
}): Promise<AiComplianceReview> {
  const baseline = runDeterministicComplianceReview(
    params.projectKey,
    params.profile,
    params.issue,
    params.fmea
  );

  const systemPrompt = [
    `You are RegulaGraph, a Principal Regulatory Affairs & Functional Safety Auditor specializing in ${params.profile.name}.`,
    `Applicable standards: ${params.profile.standards.join(', ')}.`,
    'Respond strictly in JSON matching this exact schema:',
    '{"executiveSummary": string, "findings": [{"severity": "CRITICAL"|"MAJOR"|"MINOR", "clause": string, "finding": string, "recommendation": string}], "suggestedControls": string[]}',
    'Keep output concise, concrete, and audit-ready. Never include markdown prose outside JSON.',
  ].join('\n');

  const userPrompt = JSON.stringify(
    {
      issueKey: params.issue.key,
      artifactType: params.issue.artifactType,
      status: params.issue.status,
      summary: params.issue.summary,
      description: params.issue.description,
      labels: params.issue.labels,
      linksCount: params.issue.links.length,
      links: params.issue.links.map((l) => `${l.relationLabel} ${l.targetKey} (${l.targetStatus})`),
      fmea: params.fmea ?? null,
      deterministicFindings: baseline.findings,
      relatedContext: params.relatedContext ?? null,
    },
    null,
    2
  );

  try {
    const response = await chat({
      model: FORGE_LLM_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.2,
      max_completion_tokens: 700,
    });

    const msgContent = response?.choices?.[0]?.message?.content;
    const rawText =
      typeof msgContent === 'string'
        ? msgContent
        : Array.isArray(msgContent)
          ? msgContent.map((p: any) => p.text || '').join('\n')
          : '';

    const parsed = extractJsonBlock(rawText);
    if (parsed && typeof parsed.executiveSummary === 'string' && Array.isArray(parsed.findings)) {
      return {
        mode: 'FORGE_LLM_CLAUDE',
        modelUsed: FORGE_LLM_MODEL,
        issueKey: params.issue.key,
        projectKey: params.projectKey,
        generatedAt: new Date().toISOString(),
        executiveSummary: parsed.executiveSummary,
        findings: parsed.findings.slice(0, 6).map((f: any) => ({
          severity: ['CRITICAL', 'MAJOR', 'MINOR'].includes(f.severity) ? f.severity : 'MAJOR',
          clause: String(f.clause || params.profile.standards[0]),
          finding: String(f.finding || ''),
          recommendation: String(f.recommendation || ''),
        })),
        suggestedControls: Array.isArray(parsed.suggestedControls)
          ? parsed.suggestedControls.map(String).slice(0, 5)
          : baseline.suggestedControls,
      };
    }
  } catch (err) {
    // Graceful zero-failure fallback to deterministic regulatory rule engine
    console.warn('Forge LLM unavailable or unentitled; falling back to deterministic engine:', err);
  }

  return baseline;
}
