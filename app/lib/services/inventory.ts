import { and, desc, eq, exists, inArray, like, sql } from 'drizzle-orm';
import { gridSummons, gridWeapons, summonCopies, summons, weaponCopies, weapons } from '../../db/schema';
import type { AppDb } from '../auth';

export class InventoryServiceError extends Error { constructor(public status: number, message: string, public code?: string) { super(message); } }

const weaponFields = ['name', 'element', 'type', 'series', 'isHighlanderEligible', 'imageFile', 'imageUrl', 'imageSyncedAt', 'createdAt', 'updatedAt'] as const;
// D1 allows at most 100 bound SQLite variables. The copy join needs one
// variable for the user id in addition to one variable per registry id.
const COPY_QUERY_ID_BATCH_SIZE = 99;
function copyFields<T extends Record<string, any>>(copy: T) { return copy; }

export type InventoryListFilters = { element?:string; series?:string; type?:string; name?:string; ownedOnly?:boolean };
export type InventoryListParams = InventoryListFilters & { limit:number; offset:number };

function weaponFilters(db: AppDb, userId: string, query: InventoryListFilters) {
  const filters = [] as any[];
  if (query.element && query.element !== 'All') filters.push(eq(weapons.element, query.element as any));
  if (query.series && query.series !== 'All') filters.push(eq(weapons.series, query.series as any));
  if (query.type && query.type !== 'All') filters.push(eq(weapons.type, query.type as any));
  if (query.name?.trim()) filters.push(like(weapons.name, `%${query.name.trim()}%`));
  if (query.ownedOnly) {
    filters.push(exists(db.select().from(weaponCopies).where(and(
      eq(weaponCopies.userId, userId),
      eq(weaponCopies.weaponId, weapons.id)
    ))));
  }
  return filters.length ? and(...filters) : undefined;
}

async function composeWeaponRows(db: AppDb, userId: string, ids: Array<{ id: number }>) {
  if (!ids.length) return [];
  const rows = [] as Array<{ weapon: typeof weapons.$inferSelect; copy: typeof weaponCopies.$inferSelect | null }>;
  for (let start = 0; start < ids.length; start += COPY_QUERY_ID_BATCH_SIZE) {
    const idBatch = ids.slice(start, start + COPY_QUERY_ID_BATCH_SIZE).map((row) => row.id);
    rows.push(...await db.select({ weapon: weapons, copy: weaponCopies }).from(weapons).leftJoin(weaponCopies, and(eq(weapons.id, weaponCopies.weaponId), eq(weaponCopies.userId, userId))).where(inArray(weapons.id, idBatch)));
  }
  const map = new Map<number, any>();
  for (const row of rows) { const item = map.get(row.weapon.id) ?? { ...row.weapon, isOwned: false, totalCopies: 0, copies: [] }; if (row.copy) { item.copies.push(copyFields(row.copy)); item.totalCopies += row.copy.quantity; item.isOwned = true; } map.set(row.weapon.id, item); }
  return ids.map(({ id }) => map.get(id)).filter(Boolean).map((item) => ({ ...item, copies: item.copies.sort((a:any,b:any) => b.stars-a.stars) }));
}

export async function listWeapons(db: AppDb, userId: string, query: InventoryListParams) {
  const limit = Math.min(Math.max(query.limit || 50, 1), 100);
  const offset = Math.max(query.offset || 0, 0);
  const where = weaponFilters(db, userId, query);
  const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(weapons).where(where);
  const ids = await db.select({ id: weapons.id }).from(weapons).where(where).orderBy(desc(weapons.updatedAt), desc(weapons.id)).limit(limit).offset(offset);
  const data = await composeWeaponRows(db, userId, ids);
  return { data, total: Number(count), limit, offset };
}

export async function listAllWeaponsForRoster(db: AppDb, userId: string, query: InventoryListFilters = {}) {
  const where = weaponFilters(db, userId, query);
  const ids = await db.select({ id: weapons.id }).from(weapons).where(where).orderBy(desc(weapons.updatedAt), desc(weapons.id));
  const data = await composeWeaponRows(db, userId, ids);
  return { data, total: data.length, limit: data.length, offset: 0 };
}

export async function createWeapon(db: AppDb, body: any) { const [row] = await db.insert(weapons).values({ name: body.name, element: body.element, type: body.type, series: body.series, isHighlanderEligible: body.is_highlander_eligible ?? true, updatedAt: Date.now() }).returning(); return { data: { ...row, copies: [] } }; }
export async function updateWeapon(db: AppDb, body: any) { const updates:any = {}; for (const [input, column] of [['name','name'],['element','element'],['type','type'],['series','series'],['is_highlander_eligible','isHighlanderEligible']] as const) if (body[input] !== undefined) updates[column]=body[input]; if (!Object.keys(updates).length) throw new InventoryServiceError(400,'No registry fields to update.'); const [row] = await db.update(weapons).set({ ...updates, updatedAt: Date.now() }).where(eq(weapons.id, body.id)).returning(); if (!row) throw new InventoryServiceError(404,'Weapon not found.'); return { data: row }; }
export async function deleteWeapon(db: AppDb, id:number) { const deleted = await db.delete(weapons).where(eq(weapons.id,id)).returning({id:weapons.id}); if (!deleted.length) throw new InventoryServiceError(404,'Weapon not found.'); return { data: deleted[0] }; }

function summonFilters(db: AppDb, userId: string, query: InventoryListFilters) {
  const filters = [] as any[];
  if (query.element && query.element !== 'All') filters.push(eq(summons.element, query.element as any));
  if (query.series && query.series !== 'All') filters.push(eq(summons.series, query.series as any));
  if (query.name?.trim()) filters.push(like(summons.name, `%${query.name.trim()}%`));
  if (query.ownedOnly) filters.push(exists(db.select().from(summonCopies).where(and(
    eq(summonCopies.userId, userId),
    eq(summonCopies.summonId, summons.id)
  ))));
  return filters.length ? and(...filters) : undefined;
}

async function composeSummonRows(db: AppDb, userId: string, ids: Array<{ id: number }>) {
  if (!ids.length) return [];
  const rows = [] as Array<{ summon: typeof summons.$inferSelect; copy: typeof summonCopies.$inferSelect | null }>;
  for (let start = 0; start < ids.length; start += COPY_QUERY_ID_BATCH_SIZE) {
    const idBatch = ids.slice(start, start + COPY_QUERY_ID_BATCH_SIZE).map((row) => row.id);
    rows.push(...await db.select({ summon: summons, copy: summonCopies }).from(summons).leftJoin(summonCopies, and(eq(summons.id, summonCopies.summonId), eq(summonCopies.userId, userId))).where(inArray(summons.id, idBatch)));
  }
  const map = new Map<number, any>();
  for (const row of rows) { const item = map.get(row.summon.id) ?? { ...row.summon, isOwned: false, totalCopies: 0, copies: [] }; if (row.copy) { item.copies.push(row.copy); item.totalCopies += row.copy.quantity; item.isOwned = true; } map.set(row.summon.id, item); }
  return ids.map(({ id }) => map.get(id)).filter(Boolean).map((item) => ({ ...item, copies: item.copies.sort((a: any, b: any) => b.stars - a.stars) }));
}

export async function listSummons(db: AppDb, userId: string, query: InventoryListParams) {
  const limit = Math.min(Math.max(query.limit || 50, 1), 100);
  const offset = Math.max(query.offset || 0, 0);
  const where = summonFilters(db, userId, query);
  const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(summons).where(where);
  const ids = await db.select({ id: summons.id }).from(summons).where(where).orderBy(desc(summons.updatedAt), desc(summons.id)).limit(limit).offset(offset);
  const data = await composeSummonRows(db, userId, ids);
  return { data, total: Number(count), limit, offset };
}

export async function listAllSummonsForRoster(db: AppDb, userId: string, query: InventoryListFilters = {}) {
  const where = summonFilters(db, userId, query);
  const ids = await db.select({ id: summons.id }).from(summons).where(where).orderBy(desc(summons.updatedAt), desc(summons.id));
  const data = await composeSummonRows(db, userId, ids);
  return { data, total: data.length, limit: data.length, offset: 0 };
}
export async function createSummon(db:AppDb,body:any){const [row]=await db.insert(summons).values({name:body.name,element:body.element,series:body.series,updatedAt:Date.now()}).returning();return {data:{...row,copies:[]}};}
export async function updateSummon(db:AppDb,body:any){const updates:any={};for(const [input,column] of [['name','name'],['element','element'],['series','series']] as const)if(body[input]!==undefined)updates[column]=body[input];if(!Object.keys(updates).length)throw new InventoryServiceError(400,'No registry fields to update.');const [row]=await db.update(summons).set({...updates,updatedAt:Date.now()}).where(eq(summons.id,body.id)).returning();if(!row)throw new InventoryServiceError(404,'Summon not found.');return {data:row};}
export async function deleteSummon(db:AppDb,id:number){const deleted=await db.delete(summons).where(eq(summons.id,id)).returning({id:summons.id});if(!deleted.length)throw new InventoryServiceError(404,'Summon not found.');return {data:deleted[0]};}

function validateCopy(body:any){if(!Number.isInteger(body.stars)||body.stars<0||body.stars>5)throw new InventoryServiceError(400,'Invalid stars value (0-5).');if(body.quantity!==undefined&&(!Number.isInteger(body.quantity)||body.quantity<0))throw new InventoryServiceError(400,'Quantity must be a positive integer, or 0 to remove the copy state.');if(body.transcendence_level!==undefined&&(!Number.isInteger(body.transcendence_level)||body.transcendence_level<0||body.transcendence_level>5))throw new InventoryServiceError(400,'Transcendence level must be between 0 and 5.');if(body.plus_marks!==undefined&&(!Number.isInteger(body.plus_marks)||body.plus_marks<0))throw new InventoryServiceError(400,'Plus marks must be a non-negative integer.');}
export async function weaponCopiesFor(db:AppDb,userId:string,weaponId:number){return {data:await db.select().from(weaponCopies).where(and(eq(weaponCopies.userId,userId),eq(weaponCopies.weaponId,weaponId))).orderBy(weaponCopies.stars)};}
export async function upsertWeaponCopy(db:AppDb,userId:string,weaponId:number,body:any){validateCopy(body);const where=and(eq(weaponCopies.userId,userId),eq(weaponCopies.weaponId,weaponId),eq(weaponCopies.stars,body.stars));if(body.quantity===0){const existingCopy=await db.select().from(weaponCopies).where(where).get();if(existingCopy){const inGrid=await db.select({id:gridWeapons.id}).from(gridWeapons).where(eq(gridWeapons.weaponCopyId,existingCopy.id)).limit(1);if(inGrid[0])throw new InventoryServiceError(409,'Cannot remove weapon copy state while assigned to a grid slot.','WEAPON_IN_GRID');}await db.delete(weaponCopies).where(where);return {message:'Copy removed',data:null};}const existing=await db.select().from(weaponCopies).where(where).get();const awakeningType=body.awakening_type??existing?.awakeningType??'None';const values={userId,weaponId,stars:body.stars,quantity:body.quantity??existing?.quantity??1,awakeningType,awakeningLevel:awakeningType==='None'?0:body.awakening_level??existing?.awakeningLevel??0,transcendenceLevel:body.transcendence_level??existing?.transcendenceLevel??0,notes:body.notes??existing?.notes??'',plusMarks:body.plus_marks??existing?.plusMarks??0,axSkills:body.ax_skills??existing?.axSkills??'',skillLevel:body.skill_level??existing?.skillLevel??1,isFavorite:body.is_favorite??existing?.isFavorite??false,updatedAt:Date.now()};const [data]=await db.insert(weaponCopies).values(values).onConflictDoUpdate({target:[weaponCopies.userId,weaponCopies.weaponId,weaponCopies.stars],set:values}).returning();return {data};}
export async function deleteWeaponCopy(db:AppDb,userId:string,weaponId:number,stars:number){const copy=await db.select().from(weaponCopies).where(and(eq(weaponCopies.userId,userId),eq(weaponCopies.weaponId,weaponId),eq(weaponCopies.stars,stars))).get();if(!copy)throw new InventoryServiceError(404,'Weapon copy not found.');const inGrid=await db.select({id:gridWeapons.id}).from(gridWeapons).where(eq(gridWeapons.weaponCopyId,copy.id)).limit(1);if(inGrid[0])throw new InventoryServiceError(409,'Cannot delete weapon copy while assigned to a grid slot.','WEAPON_IN_GRID');const deleted=await db.delete(weaponCopies).where(eq(weaponCopies.id,copy.id)).returning({id:weaponCopies.id});return {data:{...deleted[0],message:'Copy removed'}};}
export async function summonCopiesFor(db:AppDb,userId:string,summonId:number){return {data:await db.select().from(summonCopies).where(and(eq(summonCopies.userId,userId),eq(summonCopies.summonId,summonId))).orderBy(summonCopies.stars)};}
export async function upsertSummonCopy(db:AppDb,userId:string,summonId:number,body:any){validateCopy(body);const where=and(eq(summonCopies.userId,userId),eq(summonCopies.summonId,summonId),eq(summonCopies.stars,body.stars));if(body.quantity===0){const existingCopy=await db.select().from(summonCopies).where(where).get();if(existingCopy){const inGrid=await db.select({id:gridSummons.id}).from(gridSummons).where(eq(gridSummons.summonCopyId,existingCopy.id)).limit(1);if(inGrid[0])throw new InventoryServiceError(409,'Cannot remove summon copy state while assigned to a grid slot.','SUMMON_IN_GRID');}await db.delete(summonCopies).where(where);return {message:'Copy removed',data:null};}const existing=await db.select().from(summonCopies).where(where).get();const values={userId,summonId,stars:body.stars,quantity:body.quantity??existing?.quantity??1,transcendenceLevel:body.transcendence_level??existing?.transcendenceLevel??0,notes:body.notes??existing?.notes??'',plusMarks:body.plus_marks??existing?.plusMarks??0,subAuraRelevance:body.sub_aura_relevance??existing?.subAuraRelevance??false,isFavorite:body.is_favorite??existing?.isFavorite??false,updatedAt:Date.now()};const [data]=await db.insert(summonCopies).values(values).onConflictDoUpdate({target:[summonCopies.userId,summonCopies.summonId,summonCopies.stars],set:values}).returning();return {data};}
export async function deleteSummonCopy(db:AppDb,userId:string,summonId:number,stars:number){const copy=await db.select().from(summonCopies).where(and(eq(summonCopies.userId,userId),eq(summonCopies.summonId,summonId),eq(summonCopies.stars,stars))).get();if(!copy)throw new InventoryServiceError(404,'Summon copy not found.');const inGrid=await db.select({id:gridSummons.id}).from(gridSummons).where(eq(gridSummons.summonCopyId,copy.id)).limit(1);if(inGrid[0])throw new InventoryServiceError(409,'Cannot delete summon copy while assigned to a grid slot.','SUMMON_IN_GRID');const deleted=await db.delete(summonCopies).where(eq(summonCopies.id,copy.id)).returning({id:summonCopies.id});return {data:{...deleted[0],message:'Copy removed'}};}
