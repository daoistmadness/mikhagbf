import { and, asc, eq } from 'drizzle-orm';
import type { AppDb } from '../auth';
import { ensureProgressionSeeded } from './registration';
import { eternals, evokers, proudQuests, sandboxZones } from '../../db/schema';

export type ProgressionType = 'eternals' | 'evokers' | 'sandbox-zones' | 'proud-quests';

function serialize(type: ProgressionType, row: any) {
  if (type === 'eternals') return { name: row.name, obtained: Boolean(row.obtained), uncap_stage: row.uncapStage, revenant_weapon: Boolean(row.revenantWeapon), revenant_weapon_flb: Boolean(row.revenantWeaponFlb), domain_weapon: Boolean(row.revenantWeapon), domain_weapon_flb: Boolean(row.revenantWeaponFlb), transcendence_stage: row.transcendenceStage, updated_at: row.updatedAt };
  if (type === 'evokers') return { name: row.name, obtained: Boolean(row.obtained), uncap_stage: row.uncapStage, sephira_domain: Boolean(row.sephiraDomain), nwf_weapon_stage: row.nwfWeaponStage, domain_summon: Boolean(row.sephiraDomain), providence_key_stage: row.nwfWeaponStage, updated_at: row.updatedAt };
  if (type === 'sandbox-zones') return { name: row.name, element: row.element, unlocked: Boolean(row.unlocked), boss_cleared: Boolean(row.bossCleared), host_materials_farmed: Boolean(row.hostMaterialsFarmed), updated_at: row.updatedAt };
  return { name: row.name, cleared: Boolean(row.cleared), updated_at: row.updatedAt };
}

function tableFor(type: ProgressionType) { return type === 'eternals' ? eternals : type === 'evokers' ? evokers : type === 'sandbox-zones' ? sandboxZones : proudQuests; }

export class ProgressionServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProgressionServiceError';
  }
}

export async function listProgression(db: AppDb, userId: string, type: ProgressionType) {
  await ensureProgressionSeeded(db, userId);
  const rows = await db.select().from(tableFor(type)).where(eq(tableFor(type).userId, userId)).orderBy(asc(tableFor(type).id)).all();
  return rows.map((row) => serialize(type, row));
}

export async function updateProgression(db: AppDb, userId: string, type: ProgressionType, name: string, fields: Record<string, unknown>) {
  await ensureProgressionSeeded(db, userId);
  const table: any = tableFor(type);
  const existing = await db.select().from(table).where(and(eq(table.userId, userId), eq(table.name, name))).get();
  if (!existing) { const label = type === 'sandbox-zones' ? 'Sandbox zone' : type === 'proud-quests' ? 'Proud quest' : type === 'eternals' ? 'Eternal' : 'Evoker'; throw new ProgressionServiceError(`${label} with name "${name}" not found.`); }
  const updates: Record<string, unknown> = { updatedAt: Date.now() };
  if (type === 'eternals') {
    if (fields.obtained !== undefined) updates.obtained = fields.obtained ? 1 : 0;
    if (fields.uncap_stage !== undefined) updates.uncapStage = fields.uncap_stage;
    if (fields.revenant_weapon !== undefined || fields.domain_weapon !== undefined) updates.revenantWeapon = (fields.revenant_weapon ?? fields.domain_weapon) ? 1 : 0;
    if (fields.revenant_weapon_flb !== undefined || fields.domain_weapon_flb !== undefined) updates.revenantWeaponFlb = (fields.revenant_weapon_flb ?? fields.domain_weapon_flb) ? 1 : 0;
    if (fields.transcendence_stage !== undefined) updates.transcendenceStage = fields.transcendence_stage;
  } else if (type === 'evokers') {
    if (fields.obtained !== undefined) updates.obtained = fields.obtained ? 1 : 0;
    if (fields.uncap_stage !== undefined) updates.uncapStage = fields.uncap_stage;
    if (fields.sephira_domain !== undefined || fields.domain_summon !== undefined) updates.sephiraDomain = (fields.sephira_domain ?? fields.domain_summon) ? 1 : 0;
    if (fields.nwf_weapon_stage !== undefined || fields.providence_key_stage !== undefined) updates.nwfWeaponStage = fields.nwf_weapon_stage ?? fields.providence_key_stage;
  } else if (type === 'sandbox-zones') {
    if (fields.unlocked !== undefined) updates.unlocked = fields.unlocked ? 1 : 0;
    if (fields.boss_cleared !== undefined) updates.bossCleared = fields.boss_cleared ? 1 : 0;
    if (fields.host_materials_farmed !== undefined) updates.hostMaterialsFarmed = fields.host_materials_farmed ? 1 : 0;
  } else if (fields.cleared !== undefined) updates.cleared = fields.cleared ? 1 : 0;
  await db.update(table).set(updates).where(and(eq(table.userId, userId), eq(table.name, name)));
  const updated = await db.select().from(table).where(and(eq(table.userId, userId), eq(table.name, name))).get();
  return serialize(type, updated);
}
