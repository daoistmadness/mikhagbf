type HighlanderWeaponRow = {
  slotType: string;
  weapon: {
    name: string;
    isHighlanderEligible: boolean;
  };
};

export function evaluateHighlanderGrid(
  enabled: boolean,
  rows: HighlanderWeaponRow[],
  reason?: string | null
) {
  if (!enabled) {
    return { enabled: false };
  }

  const poolRows = rows.filter((row) => row.slotType === 'basic' || row.slotType === 'extra');
  const nameCounts = new Map<string, number>();

  for (const row of poolRows) {
    if (!row?.weapon?.name) continue;
    const name = row.weapon.name.trim();
    if (!name) continue;
    nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
  }

  const duplicates = Array.from(nameCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([name]) => name);
  const allEligible = poolRows.every((row) => row?.weapon?.isHighlanderEligible !== false);

  return {
    enabled: true,
    reason: reason?.trim() || null,
    ready: poolRows.length > 0 && duplicates.length === 0 && allEligible,
    duplicate_weapon_names: duplicates,
    ignored_slots: ['mainhand']
  };
}
