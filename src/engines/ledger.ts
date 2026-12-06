import crypto from 'crypto';
import {
  AttestationDecision,
  AttestationRole,
  LedgerEntry,
  LedgerVerificationResult,
} from '../types';

export const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalStringify).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`).join(',')}}`;
}

export function computeEntryHash(entry: Omit<LedgerEntry, 'entryHash'>): string {
  const payload = canonicalStringify({
    seq: entry.seq,
    id: entry.id,
    projectKey: entry.projectKey,
    issueKey: entry.issueKey ?? null,
    timestamp: entry.timestamp,
    actorAccountId: entry.actorAccountId,
    actorName: entry.actorName,
    role: entry.role,
    decision: entry.decision,
    rationale: entry.rationale,
    metadata: entry.metadata ?? null,
    prevHash: entry.prevHash,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function createNextLedgerEntry(
  existingEntries: LedgerEntry[],
  params: {
    projectKey: string;
    issueKey?: string;
    actorAccountId: string;
    actorName: string;
    role: AttestationRole;
    decision: AttestationDecision;
    rationale: string;
    metadata?: Record<string, unknown>;
    timestamp?: string;
  }
): LedgerEntry {
  const sorted = [...existingEntries].sort((a, b) => a.seq - b.seq);
  const last = sorted[sorted.length - 1];
  const seq = last ? last.seq + 1 : 1;
  const prevHash = last ? last.entryHash : GENESIS_HASH;
  const timestamp = params.timestamp ?? new Date().toISOString();
  const base: Omit<LedgerEntry, 'entryHash'> = {
    seq,
    id: `ATT-${params.projectKey}-${String(seq).padStart(4, '0')}`,
    projectKey: params.projectKey,
    issueKey: params.issueKey,
    timestamp,
    actorAccountId: params.actorAccountId,
    actorName: params.actorName,
    role: params.role,
    decision: params.decision,
    rationale: params.rationale.trim(),
    metadata: params.metadata,
    prevHash,
  };
  return {
    ...base,
    entryHash: computeEntryHash(base),
  };
}

export function verifyLedgerChain(entries: LedgerEntry[]): LedgerVerificationResult {
  const checkedAt = new Date().toISOString();
  if (entries.length === 0) {
    return {
      valid: true,
      totalEntries: 0,
      headHash: GENESIS_HASH,
      brokenAtSeq: null,
      checkedAt,
      details: 'Genesis state — 0 audit entries recorded yet.',
    };
  }

  const sorted = [...entries].sort((a, b) => a.seq - b.seq);
  let expectedPrevHash = GENESIS_HASH;

  for (let i = 0; i < sorted.length; i++) {
    const entry = sorted[i];
    const expectedSeq = i + 1;
    if (entry.seq !== expectedSeq) {
      return {
        valid: false,
        totalEntries: sorted.length,
        headHash: sorted[sorted.length - 1].entryHash,
        brokenAtSeq: entry.seq,
        checkedAt,
        details: `Sequence gap detected: expected seq ${expectedSeq} but found ${entry.seq}.`,
      };
    }
    if (entry.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        totalEntries: sorted.length,
        headHash: sorted[sorted.length - 1].entryHash,
        brokenAtSeq: entry.seq,
        checkedAt,
        details: `Hash chain break at seq #${entry.seq}: prevHash does not match entry #${entry.seq - 1}.`,
      };
    }
    const { entryHash, ...rest } = entry;
    const recomputed = computeEntryHash(rest);
    if (recomputed !== entryHash) {
      return {
        valid: false,
        totalEntries: sorted.length,
        headHash: sorted[sorted.length - 1].entryHash,
        brokenAtSeq: entry.seq,
        checkedAt,
        details: `Tamper detected at seq #${entry.seq} (${entry.id}): stored SHA-256 hash does not match payload.`,
      };
    }
    expectedPrevHash = entryHash;
  }

  return {
    valid: true,
    totalEntries: sorted.length,
    headHash: expectedPrevHash,
    brokenAtSeq: null,
    checkedAt,
    details: `All ${sorted.length} cryptographic audit records verified intact against SHA-256 chain.`,
  };
}
