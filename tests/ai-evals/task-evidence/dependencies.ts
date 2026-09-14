import type { AccountExport } from '../types';

export type EvidenceEntityType = 'team' | 'grid' | 'character' | 'weapon' | 'summon';
export type EvidenceReferenceType = 'team_character' | 'team_linked_grid' | 'grid_weapon' | 'grid_summon';

export interface EvidenceReference {
  type: EvidenceReferenceType;
  source: string;
  target: string;
  requiredForClosure: true;
}

export interface EvidenceDependencyGraph {
  entities: string[];
  references: EvidenceReference[];
  dangling: EvidenceReference[];
}

function entityKey(type: EvidenceEntityType, id: unknown): string {
  return `${type}:${String(id)}`;
}

function elementRows(value: unknown): any[] {
  if (!value || typeof value !== 'object') return [];
  return Object.values(value as Record<string, unknown>).flatMap((rows) => Array.isArray(rows) ? rows : []);
}

function addEntity(entities: Set<string>, type: EvidenceEntityType, id: unknown) {
  if (id !== null && id !== undefined) entities.add(entityKey(type, id));
}

function addReference(references: EvidenceReference[], type: EvidenceReferenceType, source: string, targetType: EvidenceEntityType, targetId: unknown) {
  if (targetId === null || targetId === undefined) return;
  references.push({ type, source, target: entityKey(targetType, targetId), requiredForClosure: true });
}

export function buildEvidenceDependencyGraph(account: AccountExport): EvidenceDependencyGraph {
  const entities = new Set<string>();
  const references: EvidenceReference[] = [];
  for (const row of account.characters ?? []) addEntity(entities, 'character', row.id);
  for (const row of account.weapons ?? []) addEntity(entities, 'weapon', row.id);
  for (const row of account.summons ?? []) addEntity(entities, 'summon', row.id);

  const grids = elementRows(account.grids);
  for (const grid of grids) {
    const source = entityKey('grid', grid.id);
    addEntity(entities, 'grid', grid.id);
    for (const group of Object.values(grid.weapons ?? {}) as any[][]) {
      for (const slot of group ?? []) addReference(references, 'grid_weapon', source, 'weapon', slot.weapon?.id);
    }
    for (const group of Object.values(grid.summons ?? {}) as any[][]) {
      for (const slot of group ?? []) addReference(references, 'grid_summon', source, 'summon', slot.summon?.id);
    }
  }

  for (const team of elementRows(account.teams)) {
    const source = entityKey('team', team.id);
    addEntity(entities, 'team', team.id);
    addReference(references, 'team_linked_grid', source, 'grid', team.linked_grid_id);
    for (const slot of team.characters ?? []) addReference(references, 'team_character', source, 'character', slot.character_id);
  }

  const sortedEntities = [...entities].sort();
  const sortedReferences = references.sort((left, right) => `${left.source}|${left.type}|${left.target}`.localeCompare(`${right.source}|${right.type}|${right.target}`));
  return {
    entities: sortedEntities,
    references: sortedReferences,
    dangling: sortedReferences.filter((reference) => !entities.has(reference.target))
  };
}

export function resolveReferenceClosure(graph: EvidenceDependencyGraph, roots: readonly string[]): string[] {
  const included = new Set(roots);
  const queue = [...roots];
  const bySource = new Map<string, EvidenceReference[]>();
  for (const reference of graph.references) {
    const rows = bySource.get(reference.source) ?? [];
    rows.push(reference);
    bySource.set(reference.source, rows);
  }
  while (queue.length > 0) {
    const source = queue.shift()!;
    for (const reference of bySource.get(source) ?? []) {
      if (included.has(reference.target)) continue;
      included.add(reference.target);
      queue.push(reference.target);
    }
  }
  return [...included].sort();
}
