export type IndexedGridSlot = { slotIndex: number };

export function findGridSlot<T extends IndexedGridSlot>(slots: readonly T[] | undefined, slotIndex: number) {
  return slots?.find((slot) => slot.slotIndex === slotIndex);
}
