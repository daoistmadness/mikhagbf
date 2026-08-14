import { useState } from 'react';
import { useForm } from '@tanstack/react-form';
import { Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FieldError, FormError, FormHint } from './form-fields';

export type InventoryCopy = {
  id: number;
  stars: number;
  quantity: number;
  transcendenceLevel: number;
  notes: string;
  plusMarks: number;
  isFavorite: boolean;
  awakeningType?: string;
  awakeningLevel?: number;
  skillLevel?: number;
  axSkills?: string;
  subAuraRelevance?: boolean;
};

export type InventoryCopyEditorValues = {
  quantity: number;
  transcendenceLevel: number;
  notes: string;
  plusMarks: number;
  skillLevel: number;
  axSkills: string;
  isFavorite: boolean;
  subAuraRelevance: boolean;
};

type InventoryCopyEditorProps = {
  kind: 'weapon' | 'summon';
  entityName: string;
  copy: InventoryCopy;
  fieldScope?: string;
  onSave: (values: InventoryCopyEditorValues) => Promise<InventoryCopy>;
  onRemove: () => Promise<void>;
};

function valuesFromCopy(copy: InventoryCopy): InventoryCopyEditorValues {
  return {
    quantity: copy.quantity,
    transcendenceLevel: copy.transcendenceLevel,
    notes: copy.notes ?? '',
    plusMarks: copy.plusMarks ?? 0,
    skillLevel: copy.skillLevel ?? 1,
    axSkills: copy.axSkills ?? '',
    isFavorite: copy.isFavorite ?? false,
    subAuraRelevance: copy.subAuraRelevance ?? false
  };
}

function numberValue(value: string) {
  return value === '' ? 0 : Number(value);
}

export function InventoryCopyEditor({ kind, entityName, copy, fieldScope, onSave, onRemove }: InventoryCopyEditorProps) {
  const [removing, setRemoving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: valuesFromCopy(copy),
    onSubmit: async ({ value }) => {
      setServerError(null);
      try {
        const saved = await onSave(value);
        form.reset(valuesFromCopy(saved));
      } catch (error) {
        setServerError(error instanceof Error ? error.message : 'Copy update failed.');
      }
    }
  });
  const fieldPrefix = `${kind}-copy-${copy.id}${fieldScope ? `-${fieldScope}` : ''}`;

  const removeCopy = async () => {
    setServerError(null);
    setRemoving(true);
    try {
      await onRemove();
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Copy removal failed.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="space-y-4 border-t border-border p-4" data-copy-editor={fieldPrefix}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="app-eyebrow">Owned copy</p>
          <h3 className="mt-1 text-base font-semibold">{entityName} · {copy.stars}★</h3>
          <p className="mt-1 text-xs text-muted-foreground">Update private copy state without changing registry metadata.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {copy.awakeningType && <span className="badge badge-ghost">{copy.awakeningType} {copy.awakeningLevel ?? 0}</span>}
          <span className="badge badge-outline">Copy ID {copy.id}</span>
        </div>
      </div>

      {serverError && <FormError id={`${fieldPrefix}-server-error`}>{serverError}</FormError>}

      <form onSubmit={(event) => { event.preventDefault(); event.stopPropagation(); void form.handleSubmit(); }} className="space-y-4" aria-describedby={serverError ? `${fieldPrefix}-server-error` : undefined}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <form.Field name="quantity" validators={{ onChange: ({ value }) => Number.isInteger(value) && value >= 1 ? undefined : 'Quantity must be at least 1. Use Remove copy to clear this state.' }}>
            {(field) => <div><label htmlFor={`${fieldPrefix}-quantity`} className="label text-xs font-semibold">Quantity</label><Input id={`${fieldPrefix}-quantity`} type="number" min="1" value={field.state.value} onChange={(event) => field.handleChange(numberValue(event.target.value))} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby={`${fieldPrefix}-quantity-hint ${fieldPrefix}-quantity-error`} /><FormHint id={`${fieldPrefix}-quantity-hint`}>Copies at this star level.</FormHint><FieldError id={`${fieldPrefix}-quantity-error`} errors={field.state.meta.errors} /></div>}
          </form.Field>
          <form.Field name="transcendenceLevel" validators={{ onChange: ({ value }) => Number.isInteger(value) && value >= 0 && value <= 5 ? undefined : 'Transcendence must be an integer from 0 to 5.' }}>
            {(field) => <div><label htmlFor={`${fieldPrefix}-transcendence`} className="label text-xs font-semibold">Transcendence</label><Input id={`${fieldPrefix}-transcendence`} type="number" min="0" max="5" value={field.state.value} onChange={(event) => field.handleChange(numberValue(event.target.value))} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby={`${fieldPrefix}-transcendence-error`} /><FieldError id={`${fieldPrefix}-transcendence-error`} errors={field.state.meta.errors} /></div>}
          </form.Field>
          <form.Field name="plusMarks" validators={{ onChange: ({ value }) => Number.isInteger(value) && value >= 0 ? undefined : 'Plus marks must be a non-negative integer.' }}>
            {(field) => <div><label htmlFor={`${fieldPrefix}-plus-marks`} className="label text-xs font-semibold">Plus marks</label><Input id={`${fieldPrefix}-plus-marks`} type="number" min="0" value={field.state.value} onChange={(event) => field.handleChange(numberValue(event.target.value))} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby={`${fieldPrefix}-plus-marks-error`} /><FieldError id={`${fieldPrefix}-plus-marks-error`} errors={field.state.meta.errors} /></div>}
          </form.Field>
          {kind === 'weapon' && <form.Field name="skillLevel" validators={{ onChange: ({ value }) => Number.isInteger(value) && value >= 1 && value <= 20 ? undefined : 'Skill level must be an integer from 1 to 20.' }}>
            {(field) => <div><label htmlFor={`${fieldPrefix}-skill-level`} className="label text-xs font-semibold">Skill level</label><Input id={`${fieldPrefix}-skill-level`} type="number" min="1" max="20" value={field.state.value} onChange={(event) => field.handleChange(numberValue(event.target.value))} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby={`${fieldPrefix}-skill-level-error`} /><FieldError id={`${fieldPrefix}-skill-level-error`} errors={field.state.meta.errors} /></div>}
          </form.Field>}
        </div>

        {kind === 'weapon' && <form.Field name="axSkills" validators={{ onChange: ({ value }) => value.length <= 2000 ? undefined : 'AX skills must be 2000 characters or fewer.' }}>
          {(field) => <div><label htmlFor={`${fieldPrefix}-ax-skills`} className="label text-xs font-semibold">AX skills</label><Input id={`${fieldPrefix}-ax-skills`} value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} maxLength={2000} aria-invalid={field.state.meta.errors.length > 0} aria-describedby={`${fieldPrefix}-ax-skills-hint ${fieldPrefix}-ax-skills-error`} /><FormHint id={`${fieldPrefix}-ax-skills-hint`}>{field.state.value.length}/2000</FormHint><FieldError id={`${fieldPrefix}-ax-skills-error`} errors={field.state.meta.errors} /></div>}
        </form.Field>}

        <form.Field name="notes" validators={{ onChange: ({ value }) => value.length <= 2000 ? undefined : 'Notes must be 2000 characters or fewer.' }}>
          {(field) => <div><label htmlFor={`${fieldPrefix}-notes`} className="label text-xs font-semibold">Private notes</label><Textarea id={`${fieldPrefix}-notes`} value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} maxLength={2000} rows={3} aria-invalid={field.state.meta.errors.length > 0} aria-describedby={`${fieldPrefix}-notes-hint ${fieldPrefix}-notes-error`} /><FormHint id={`${fieldPrefix}-notes-hint`}>{field.state.value.length}/2000</FormHint><FieldError id={`${fieldPrefix}-notes-error`} errors={field.state.meta.errors} /></div>}
        </form.Field>

        <div className="flex flex-wrap items-center gap-5">
          <form.Field name="isFavorite">{(field) => <label htmlFor={`${fieldPrefix}-favorite`} className="flex min-h-10 items-center gap-2 text-sm font-medium"><Checkbox id={`${fieldPrefix}-favorite`} checked={field.state.value} onCheckedChange={(checked) => field.handleChange(checked === true)} />Favorite</label>}</form.Field>
          {kind === 'summon' && <form.Field name="subAuraRelevance">{(field) => <label htmlFor={`${fieldPrefix}-sub-aura`} className="flex min-h-10 items-center gap-2 text-sm font-medium"><Checkbox id={`${fieldPrefix}-sub-aura`} checked={field.state.value} onCheckedChange={(checked) => field.handleChange(checked === true)} />Sub-aura relevant</label>}</form.Field>}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <form.Subscribe selector={(state) => ({ canSubmit: state.canSubmit, isSubmitting: state.isSubmitting })}>
            {({ canSubmit, isSubmitting }) => <Button type="submit" disabled={!canSubmit || isSubmitting || removing}><Save aria-hidden="true" />{isSubmitting ? 'Saving…' : 'Save copy state'}</Button>}
          </form.Subscribe>
          <Button type="button" variant="destructive" onClick={() => { if (window.confirm(`Remove the ${copy.stars}★ ${entityName} copy state?`)) void removeCopy(); }} disabled={removing}>
            <Trash2 aria-hidden="true" />{removing ? 'Removing…' : 'Remove copy'}
          </Button>
        </div>
      </form>
    </div>
  );
}
