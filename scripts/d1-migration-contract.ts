import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Database } from 'bun:sqlite';

export interface MigrationIdentity {
  legacyFile: string;
  directory: string;
  sha256: string;
}

export const HISTORICAL_MIGRATION_COUNT = 13;

export const MIGRATION_IDENTITIES: readonly MigrationIdentity[] = [
  {
    legacyFile: '0000_initial_schema.sql',
    directory: '20260531172359_initial_schema',
    sha256: 'b95af03227bc9eccb1aa52e6e41f098a1d536e36250611efbab1c188b7aee013',
  },
  {
    legacyFile: '0001_lean_leader.sql',
    directory: '20260601040837_lean_leader',
    sha256: 'c8fe07bbbd353d6c7fb41ceff3310ffd229392d4c12580670e8ae6c9cbe987d8',
  },
  {
    legacyFile: '0002_lucky_albert_cleary.sql',
    directory: '20260601044939_lucky_albert_cleary',
    sha256: '5354de33095ac7892d485e11443018498aa1bce6e277aa13eb6911076ba33951',
  },
  {
    legacyFile: '0003_breezy_morgan_stark.sql',
    directory: '20260601075057_breezy_morgan_stark',
    sha256: '1e4c75d1b8b8ec06071953112bffa13aab82756c61205c1da08de8077c687ea3',
  },
  {
    legacyFile: '0004_production_reconciliation.sql',
    directory: '20260601172856_production_reconciliation',
    sha256: 'b9564d8ae9552c6287449f8ce01da397b33e86fb3bd4fb96bef1b7b1338b1ac6',
  },
  {
    legacyFile: '0005_remarkable_demogoblin.sql',
    directory: '20260605074832_remarkable_demogoblin',
    sha256: '580a715478f7dbba6e7bcab357f541c874585d5d4df259808cacc7ce20b81c45',
  },
  {
    legacyFile: '0006_watery_morlun.sql',
    directory: '20260605094354_watery_morlun',
    sha256: '572cacece3a251f7a058f097a29ed413ca2f5650536e6b9024bbbc62ba0a8c1a',
  },
  {
    legacyFile: '0007_pink_wallop.sql',
    directory: '20260710094407_pink_wallop',
    sha256: '2d641fd16413198c1b8528de5a99f3696a3632a3255c0c48aba194bbeadc9266',
  },
  {
    legacyFile: '0008_setup_guides.sql',
    directory: '20260810022823_setup_guides',
    sha256: '9139668e2ee0292f7f786d9a2c06ac109fa6c6e56cb5abac90d2d19f7610552e',
  },
  {
    legacyFile: '0009_registry_copy_constraints.sql',
    directory: '20260810030119_registry_copy_constraints',
    sha256: '4c0ad30e592786eaba835dfd7d047225f13e5f49c621d6a55284012c1ec28cf3',
  },
  {
    legacyFile: '0010_tough_lord_tyger.sql',
    directory: '20260811025039_tough_lord_tyger',
    sha256: '6d5aba04b9894cbcac7606858a6ddd200101507a6095d8538cdd67cba715ce06',
  },
  {
    legacyFile: '0011_worried_hiroim.sql',
    directory: '20260811052718_worried_hiroim',
    sha256: '12e9c13c50555f26442eaca90dc8f69863e1bf19f3efe6e0facf1249b37d8fbc',
  },
  {
    legacyFile: '0012_tidy_timeslip.sql',
    directory: '20260812130000_tidy_timeslip',
    sha256: '3d6bdf7faa5474ea23ec00112881fcd47f9c412f2ce3e17afeea3474d2da3726',
  },
  {
    legacyFile: '0013_registry_sync_publishing.sql',
    directory: '20261231000000_registry_sync_publishing',
    sha256: '63fe31b19c546d3bbc8535c9d9509f0a4a1abe7b42171e055b615423963d7f69',
  },
] as const;

export interface LegacyProjectionFile {
  legacyFile: string;
  directory: string;
  content: Buffer;
}

function sha256(content: Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

function validateManifest(identities: readonly MigrationIdentity[]): void {
  if (identities.length < HISTORICAL_MIGRATION_COUNT) {
    throw new Error(
      `Migration identity manifest contains fewer than ${HISTORICAL_MIGRATION_COUNT} historical entries.`,
    );
  }

  const legacyNames = new Set<string>();
  const directories = new Set<string>();
  for (const [index, identity] of identities.entries()) {
    const expectedPrefix = `${String(index).padStart(4, '0')}_`;
    if (!identity.legacyFile.startsWith(expectedPrefix) || !identity.legacyFile.endsWith('.sql')) {
      throw new Error(
        `Migration identity ${index} must retain the ordered legacy filename ${expectedPrefix}*.sql.`,
      );
    }
    if (!/^\d{14}_[a-z0-9_-]+$/.test(identity.directory)) {
      throw new Error(`Unsupported Drizzle migration directory: ${identity.directory}`);
    }
    if (!/^[a-f0-9]{64}$/.test(identity.sha256)) {
      throw new Error(`Invalid SHA-256 for ${identity.legacyFile}.`);
    }
    if (legacyNames.has(identity.legacyFile) || directories.has(identity.directory)) {
      throw new Error(
        `Duplicate migration identity in manifest: ${identity.legacyFile} / ${identity.directory}`,
      );
    }
    legacyNames.add(identity.legacyFile);
    directories.add(identity.directory);
  }
}

function walkSqlFiles(root: string, current = root): string[] {
  return readdirSync(current, { withFileTypes: true }).flatMap((entry) => {
    const path = join(current, entry.name);
    if (entry.isSymbolicLink())
      throw new Error(`Migration inventory must not contain symbolic links: ${path}`);
    if (entry.isDirectory()) return walkSqlFiles(root, path);
    if (entry.isFile() && entry.name.endsWith('.sql'))
      return [relative(root, path).split(sep).join('/')];
    return [];
  });
}

export function readLegacyProjectionSources(
  migrationsRoot: string,
  identities: readonly MigrationIdentity[] = MIGRATION_IDENTITIES,
): LegacyProjectionFile[] {
  validateManifest(identities);
  if (!existsSync(migrationsRoot))
    throw new Error(`Migration source directory is missing: ${migrationsRoot}`);

  const expectedPaths = identities.map((identity) => `${identity.directory}/migration.sql`).sort();
  const actualPaths = walkSqlFiles(migrationsRoot).sort();
  if (actualPaths.length === 0) throw new Error('Migration source inventory is empty.');
  if (
    actualPaths.length !== expectedPaths.length ||
    actualPaths.some((path, index) => path !== expectedPaths[index])
  ) {
    throw new Error(
      `Migration SQL inventory differs from the explicit identity manifest. Expected ${expectedPaths.length}, found ${actualPaths.length}.`,
    );
  }

  return identities.map((identity) => {
    const content = readFileSync(join(migrationsRoot, identity.directory, 'migration.sql'));
    const actualHash = sha256(content);
    if (actualHash !== identity.sha256) {
      throw new Error(
        `Historical migration SQL changed for ${identity.legacyFile} (SHA-256 ${actualHash}).`,
      );
    }
    return { legacyFile: identity.legacyFile, directory: identity.directory, content };
  });
}

export function materializeLegacyProjection(
  migrationsRoot: string,
  projectionDir: string,
  identities: readonly MigrationIdentity[] = MIGRATION_IDENTITIES,
): LegacyProjectionFile[] {
  const sources = readLegacyProjectionSources(migrationsRoot, identities);
  mkdirSync(projectionDir, { recursive: false });
  try {
    for (const source of sources) {
      const path = join(projectionDir, source.legacyFile);
      writeFileSync(path, source.content, { flag: 'wx', mode: 0o600 });
      if (sha256(readFileSync(path)) !== sha256(source.content)) {
        throw new Error(
          `Generated migration projection failed byte verification: ${source.legacyFile}`,
        );
      }
    }
    return sources;
  } catch (error) {
    rmSync(projectionDir, { recursive: true, force: true });
    throw error;
  }
}

export function verifyLegacyProjection(
  migrationsRoot: string,
  projectionDir: string,
  identities: readonly MigrationIdentity[] = MIGRATION_IDENTITIES,
): LegacyProjectionFile[] {
  const sources = readLegacyProjectionSources(migrationsRoot, identities);
  if (!existsSync(projectionDir))
    throw new Error(`Legacy migration projection is missing: ${projectionDir}`);
  const entries = readdirSync(projectionDir, { withFileTypes: true });
  if (
    entries.some(
      (entry) => !entry.isFile() || entry.isSymbolicLink() || !entry.name.endsWith('.sql'),
    )
  ) {
    throw new Error(
      'Legacy migration projection contains an unexpected directory or non-SQL file.',
    );
  }
  const expectedNames = sources.map((source) => source.legacyFile).sort();
  const actualNames = entries.map((entry) => entry.name).sort();
  if (
    actualNames.length !== expectedNames.length ||
    actualNames.some((name, index) => name !== expectedNames[index])
  ) {
    throw new Error(
      `Legacy migration projection inventory differs from the manifest. Expected ${expectedNames.length}, found ${actualNames.length}.`,
    );
  }
  for (const source of sources) {
    const projected = readFileSync(join(projectionDir, source.legacyFile));
    if (!projected.equals(source.content))
      throw new Error(`Legacy projection bytes differ from canonical SQL: ${source.legacyFile}`);
  }
  return sources;
}

export interface WranglerMigrationLedgerRow {
  id: number;
  name: string;
  applied_at: string;
}

export interface Migration0009ReferenceCounts {
  weaponReferences: number;
  summonReferences: number;
}

export interface ProductionMigrationAssessment {
  status: 'ready' | 'blocked';
  migration0009: 'applied' | 'pending-without-references' | 'pending-with-references' | 'unknown';
  pendingMigrations: string[];
  appliedMigrations: number;
  weaponReferences: number | null;
  summonReferences: number | null;
  reasons: string[];
}

export interface LocalMigrationAssessment {
  status: 'ready' | 'blocked';
  state: 'fresh' | 'existing' | 'unknown';
  migration0009: ProductionMigrationAssessment['migration0009'];
  pendingMigrations: string[];
  appliedMigrations: number;
  weaponReferences: number | null;
  summonReferences: number | null;
  reasons: string[];
}

export type ReadSqlRows = (sql: string) => readonly unknown[];

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function quoteIdentifier(value: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value))
    throw new Error(`Unsupported SQLite identifier: ${value}`);
  return `"${value}"`;
}

function verifyWranglerLedgerSchema(query: ReadSqlRows): string | null {
  const columns = query('PRAGMA table_info("d1_migrations")').map(record);
  const byName = new Map(
    columns.flatMap((column) => (typeof column?.name === 'string' ? [[column.name, column]] : [])),
  );
  const id = byName.get('id');
  const name = byName.get('name');
  const appliedAt = byName.get('applied_at');
  if (!id || !name || !appliedAt || byName.size !== 3)
    return 'migration ledger columns do not match the supported Wrangler schema';
  if (String(id.type).toUpperCase() !== 'INTEGER' || Number(id.pk) !== 1)
    return 'migration ledger id is not an INTEGER primary key';
  if (String(name.type).toUpperCase() !== 'TEXT') return 'migration ledger name is not TEXT';
  if (
    String(appliedAt.type).toUpperCase() !== 'TIMESTAMP' ||
    Number(appliedAt.notnull) !== 1 ||
    String(appliedAt.dflt_value).toUpperCase() !== 'CURRENT_TIMESTAMP'
  ) {
    return 'migration ledger applied_at does not have Wrangler-compatible defaults';
  }

  const indexes = query('PRAGMA index_list("d1_migrations")').map(record);
  const uniqueIndexes = indexes.filter(
    (index) => Number(index?.unique) === 1 && typeof index?.name === 'string',
  );
  const uniqueName = uniqueIndexes.some((index) => {
    const columns = query(`PRAGMA index_info(${quoteIdentifier(String(index?.name))})`).map(record);
    return columns.length === 1 && columns[0]?.name === 'name';
  });
  return uniqueName ? null : 'migration ledger does not uniquely constrain migration names';
}

function parseLedgerRows(rows: readonly unknown[]): {
  rows: WranglerMigrationLedgerRow[];
  error: string | null;
} {
  const parsed = rows.map(record);
  if (
    parsed.some(
      (row) =>
        !row ||
        !Number.isSafeInteger(row.id) ||
        Number(row.id) < 1 ||
        typeof row.name !== 'string' ||
        row.name.length === 0 ||
        typeof row.applied_at !== 'string' ||
        row.applied_at.length === 0,
    )
  ) {
    return { rows: [], error: 'migration ledger contains malformed or null rows' };
  }
  const normalized = parsed as Array<Record<string, unknown>>;
  let previousId = 0;
  for (const row of normalized) {
    if (Number(row.id) <= previousId)
      return { rows: [], error: 'migration ledger ids are not strictly increasing' };
    previousId = Number(row.id);
  }
  return {
    rows: normalized.map((row) => ({
      id: row.id as number,
      name: row.name as string,
      applied_at: row.applied_at as string,
    })),
    error: null,
  };
}

function readReferenceCounts(query: ReadSqlRows): Migration0009ReferenceCounts | null {
  try {
    const row = record(
      query(`SELECT
      (SELECT COUNT(*) FROM grid_weapons WHERE weapon_copy_id IS NOT NULL) AS weaponReferences,
      (SELECT COUNT(*) FROM grid_summons WHERE summon_copy_id IS NOT NULL) AS summonReferences`).at(
        0,
      ),
    );
    if (!row || !Number.isInteger(row.weaponReferences) || !Number.isInteger(row.summonReferences))
      return null;
    return {
      weaponReferences: row.weaponReferences as number,
      summonReferences: row.summonReferences as number,
    };
  } catch {
    return null;
  }
}

export function inspectProductionMigrationLedger(
  query: ReadSqlRows,
  identities: readonly MigrationIdentity[] = MIGRATION_IDENTITIES,
): ProductionMigrationAssessment {
  const blocked = (
    reason: string,
    migration0009: ProductionMigrationAssessment['migration0009'] = 'unknown',
  ): ProductionMigrationAssessment => ({
    status: 'blocked',
    migration0009,
    pendingMigrations: [],
    appliedMigrations: 0,
    weaponReferences: null,
    summonReferences: null,
    reasons: [reason],
  });

  try {
    validateManifest(identities);
    const table = query(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'd1_migrations'",
    ).map(record);
    if (table.length !== 1)
      return blocked(
        'migration ledger is missing or duplicated; refusing to let Wrangler initialize it',
      );
    const schemaError = verifyWranglerLedgerSchema(query);
    if (schemaError) return blocked(schemaError);
    const ledgerResult = parseLedgerRows(
      query('SELECT id, name, applied_at FROM d1_migrations ORDER BY id ASC'),
    );
    if (ledgerResult.error) return blocked(ledgerResult.error);
    const ledger = ledgerResult.rows;
    if (ledger.length === 0)
      return blocked(
        'migration ledger is empty; fresh or partially initialized remote targets require separate qualification',
      );
    if (ledger.length > identities.length)
      return blocked('migration ledger contains identities absent from the checked-in manifest');

    const reasons: string[] = [];
    for (const [index, row] of ledger.entries()) {
      if (row.name !== identities[index]?.legacyFile) {
        return blocked(
          `migration ledger row ${index + 1} does not match the exact legacy identity expected at that position`,
        );
      }
    }

    let migration0009: ProductionMigrationAssessment['migration0009'] =
      ledger.length > 9 ? 'applied' : 'unknown';
    let references: Migration0009ReferenceCounts | null = null;
    if (ledger.length <= 9) {
      references = readReferenceCounts(query);
      migration0009 = references
        ? references.weaponReferences === 0 && references.summonReferences === 0
          ? 'pending-without-references'
          : 'pending-with-references'
        : 'unknown';
    }

    if (ledger.length < HISTORICAL_MIGRATION_COUNT) {
      reasons.push(
        `only ${ledger.length} of ${HISTORICAL_MIGRATION_COUNT} historical migrations are ledgered; refusing historical replay`,
      );
      if (migration0009 === 'pending-with-references')
        reasons.push('migration 0009 is pending while grid-to-copy references exist');
      if (migration0009 === 'unknown')
        reasons.push('migration 0009 data-loss preflight could not be established');
    }
    const pendingMigrations = identities
      .slice(ledger.length)
      .map((identity) => identity.legacyFile);
    if (
      pendingMigrations.some((_, offset) => ledger.length + offset < HISTORICAL_MIGRATION_COUNT)
    ) {
      reasons.push('historical migration identities are unexpectedly pending');
    }
    if (pendingMigrations.length > 1)
      reasons.push(
        'more than one migration is pending; production applies are limited to one reviewed migration at a time',
      );
    if (pendingMigrations.length > 0 && ledger.length < HISTORICAL_MIGRATION_COUNT) {
      reasons.push(
        'future migrations cannot run before all 13 historical identities are confirmed applied',
      );
    }
    if (migration0009 === 'pending-with-references')
      reasons.push('migration 0009 would clear existing grid-to-copy references');
    if (migration0009 === 'unknown') reasons.push('migration 0009 applicability is unknown');

    const uniqueReasons = [...new Set(reasons)];
    return {
      status: uniqueReasons.length === 0 ? 'ready' : 'blocked',
      migration0009,
      pendingMigrations,
      appliedMigrations: ledger.length,
      weaponReferences: references?.weaponReferences ?? null,
      summonReferences: references?.summonReferences ?? null,
      reasons: uniqueReasons,
    };
  } catch (error) {
    return blocked(
      error instanceof Error ? error.message : 'migration ledger could not be inspected safely',
    );
  }
}

export function inspectSqliteMigrationLedger(
  db: Database,
  identities: readonly MigrationIdentity[] = MIGRATION_IDENTITIES,
): ProductionMigrationAssessment {
  return inspectProductionMigrationLedger((sql) => db.query(sql).all() as unknown[], identities);
}

export function inspectLocalMigrationLedger(
  query: ReadSqlRows,
  identities: readonly MigrationIdentity[] = MIGRATION_IDENTITIES,
): LocalMigrationAssessment {
  const blocked = (
    reason: string,
    migration0009: LocalMigrationAssessment['migration0009'] = 'unknown',
    appliedMigrations = 0,
    references: Migration0009ReferenceCounts | null = null,
  ): LocalMigrationAssessment => ({
    status: 'blocked',
    state: 'unknown',
    migration0009,
    pendingMigrations: [],
    appliedMigrations,
    weaponReferences: references?.weaponReferences ?? null,
    summonReferences: references?.summonReferences ?? null,
    reasons: [reason],
  });

  try {
    validateManifest(identities);
    const table = query(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'd1_migrations'",
    ).map(record);
    if (table.length > 1) return blocked('migration ledger is duplicated');
    if (table.length === 0) {
      const applicationTables = query(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
      ).map(record);
      if (applicationTables.length > 0)
        return blocked('application tables exist without a migration ledger');
      return {
        status: 'ready',
        state: 'fresh',
        migration0009: 'pending-without-references',
        pendingMigrations: identities.map((identity) => identity.legacyFile),
        appliedMigrations: 0,
        weaponReferences: 0,
        summonReferences: 0,
        reasons: [],
      };
    }

    const schemaError = verifyWranglerLedgerSchema(query);
    if (schemaError) return blocked(schemaError);
    const ledgerResult = parseLedgerRows(
      query('SELECT id, name, applied_at FROM d1_migrations ORDER BY id ASC'),
    );
    if (ledgerResult.error) return blocked(ledgerResult.error);
    const ledger = ledgerResult.rows;
    if (ledger.length === 0)
      return blocked('migration ledger exists but contains no applied migrations');
    if (ledger.length > identities.length)
      return blocked('migration ledger contains identities absent from the checked-in manifest');
    for (const [index, row] of ledger.entries()) {
      if (row.name !== identities[index]?.legacyFile)
        return blocked(
          `migration ledger row ${index + 1} does not match the exact legacy identity expected at that position`,
        );
    }
    if (ledger.length < 9)
      return blocked(
        'fewer than the first nine historical migrations are ledgered; migration replay is unsafe',
        'unknown',
        ledger.length,
      );

    let migration0009: LocalMigrationAssessment['migration0009'] =
      ledger.length > 9 ? 'applied' : 'unknown';
    let references: Migration0009ReferenceCounts | null = null;
    if (ledger.length === 9) {
      references = readReferenceCounts(query);
      migration0009 = references
        ? references.weaponReferences === 0 && references.summonReferences === 0
          ? 'pending-without-references'
          : 'pending-with-references'
        : 'unknown';
      if (migration0009 === 'unknown')
        return blocked(
          'migration 0009 reference preflight could not be established',
          migration0009,
          ledger.length,
        );
      if (migration0009 === 'pending-with-references')
        return blocked(
          'migration 0009 would clear existing grid-to-copy references',
          migration0009,
          ledger.length,
          references,
        );
    }

    return {
      status: 'ready',
      state: 'existing',
      migration0009,
      pendingMigrations: identities.slice(ledger.length).map((identity) => identity.legacyFile),
      appliedMigrations: ledger.length,
      weaponReferences: references?.weaponReferences ?? null,
      summonReferences: references?.summonReferences ?? null,
      reasons: [],
    };
  } catch (error) {
    return blocked(
      error instanceof Error
        ? error.message
        : 'local migration state could not be inspected safely',
    );
  }
}

export function inspectSqliteLocalMigrationLedger(
  db: Database,
  identities: readonly MigrationIdentity[] = MIGRATION_IDENTITIES,
): LocalMigrationAssessment {
  return inspectLocalMigrationLedger((sql) => db.query(sql).all() as unknown[], identities);
}
