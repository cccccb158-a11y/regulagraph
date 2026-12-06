import { kvs } from '@forge/kvs';
import {
  ArtifactType,
  ComplianceProfileId,
  FmeaRecord,
  LedgerEntry,
  SuspectLinkRecord,
} from '../types';

const keyConfig = (projectKey: string) => `rg:v1:cfg:${projectKey.toUpperCase()}`;
const keyFmea = (projectKey: string) => `rg:v1:fmea:${projectKey.toUpperCase()}`;
const keySuspects = (projectKey: string) => `rg:v1:suspects:${projectKey.toUpperCase()}`;
const keyLedger = (projectKey: string) => `rg:v1:ledger:${projectKey.toUpperCase()}`;
const keyOverrides = (projectKey: string) => `rg:v1:overrides:${projectKey.toUpperCase()}`;

export interface ProjectComplianceConfig {
  profileId: ComplianceProfileId;
  updatedAt: string;
}

export async function getProjectConfig(projectKey: string): Promise<ProjectComplianceConfig> {
  const stored = (await kvs.get(keyConfig(projectKey))) as ProjectComplianceConfig | undefined;
  return (
    stored ?? {
      profileId: 'MEDTECH_IEC62304',
      updatedAt: new Date().toISOString(),
    }
  );
}

export async function setProjectConfig(
  projectKey: string,
  profileId: ComplianceProfileId
): Promise<ProjectComplianceConfig> {
  const cfg: ProjectComplianceConfig = {
    profileId,
    updatedAt: new Date().toISOString(),
  };
  await kvs.set(keyConfig(projectKey), cfg);
  return cfg;
}

export async function getFmeaMap(projectKey: string): Promise<Record<string, FmeaRecord>> {
  const stored = (await kvs.get(keyFmea(projectKey))) as Record<string, FmeaRecord> | undefined;
  return stored ?? {};
}

export async function upsertFmeaRecord(
  projectKey: string,
  record: FmeaRecord
): Promise<Record<string, FmeaRecord>> {
  const existing = await getFmeaMap(projectKey);
  existing[record.issueKey] = record;
  await kvs.set(keyFmea(projectKey), existing);
  return existing;
}

export async function getSuspectLinks(projectKey: string): Promise<SuspectLinkRecord[]> {
  const stored = (await kvs.get(keySuspects(projectKey))) as SuspectLinkRecord[] | undefined;
  return Array.isArray(stored) ? stored : [];
}

export async function saveSuspectLinks(
  projectKey: string,
  suspects: SuspectLinkRecord[]
): Promise<void> {
  await kvs.set(keySuspects(projectKey), suspects);
}

export async function getLedger(projectKey: string): Promise<LedgerEntry[]> {
  const stored = (await kvs.get(keyLedger(projectKey))) as LedgerEntry[] | undefined;
  return Array.isArray(stored) ? stored : [];
}

export async function saveLedger(projectKey: string, entries: LedgerEntry[]): Promise<void> {
  // Keep full chain intact (up to 400 entries safely under KVS value size limit)
  await kvs.set(keyLedger(projectKey), entries);
}

export async function getArtifactOverrides(
  projectKey: string
): Promise<Record<string, ArtifactType>> {
  const stored = (await kvs.get(keyOverrides(projectKey))) as
    | Record<string, ArtifactType>
    | undefined;
  return stored ?? {};
}

export async function setArtifactOverride(
  projectKey: string,
  issueKey: string,
  artifactType: ArtifactType
): Promise<Record<string, ArtifactType>> {
  const existing = await getArtifactOverrides(projectKey);
  existing[issueKey] = artifactType;
  await kvs.set(keyOverrides(projectKey), existing);
  return existing;
}
