import { useState } from 'react';
import { useForm } from '@tanstack/react-form';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FieldError, FormError, FormHint } from './form-fields';

export type CharacterOwnership = {
  id: number;
  name: string;
  isOwned: boolean;
  notes: string;
  level: number;
  awakeningType: string;
  awakeningLevel: number;
  empNotes: string;
  ringEarringNotes: string;
  roleTags: string;
  isFavorite: boolean;
};

export type CharacterOwnershipEditorValues = Omit<CharacterOwnership, 'id' | 'name'>;

type CharacterOwnershipEditorProps = {
  character: CharacterOwnership;
  onSave: (values: CharacterOwnershipEditorValues) => Promise<CharacterOwnership>;
  onCancel: () => void;
};

function valuesFromCharacter(character: CharacterOwnership): CharacterOwnershipEditorValues {
  return {
    isOwned: character.isOwned,
    notes: character.notes ?? '',
    level: character.level,
    awakeningType: character.awakeningType ?? '',
    awakeningLevel: character.awakeningLevel,
    empNotes: character.empNotes ?? '',
    ringEarringNotes: character.ringEarringNotes ?? '',
    roleTags: character.roleTags ?? '',
    isFavorite: character.isFavorite
  };
}

function numberValue(value: string) {
  return value === '' ? 0 : Number(value);
}

export function CharacterOwnershipEditor({ character, onSave, onCancel }: CharacterOwnershipEditorProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const fieldPrefix = `character-${character.id}`;
  const form = useForm({
    defaultValues: valuesFromCharacter(character),
    onSubmit: async ({ value }) => {
      setServerError(null);
      try {
        const saved = await onSave(value);
        form.reset(valuesFromCharacter(saved));
        onCancel();
      } catch (error) {
        setServerError(error instanceof Error ? error.message : 'Character update failed.');
      }
    }
  });

  return <form onSubmit={(event) => { event.preventDefault(); event.stopPropagation(); void form.handleSubmit(); }} className="space-y-5" aria-describedby={serverError ? `${fieldPrefix}-server-error` : undefined}>
    {serverError && <FormError id={`${fieldPrefix}-server-error`}>{serverError}</FormError>}

    <div className="grid gap-4 sm:grid-cols-2">
      <form.Field name="isOwned">
        {(field) => <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3" htmlFor={`${fieldPrefix}-owned`}><Checkbox id={`${fieldPrefix}-owned`} checked={field.state.value} onCheckedChange={(checked) => field.handleChange(checked === true)} /><span className="text-sm font-medium">Owned</span></label>}
      </form.Field>
      <form.Field name="isFavorite">
        {(field) => <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border px-3" htmlFor={`${fieldPrefix}-favorite`}><Checkbox id={`${fieldPrefix}-favorite`} checked={field.state.value} onCheckedChange={(checked) => field.handleChange(checked === true)} /><span className="text-sm font-medium">Favorite</span></label>}
      </form.Field>
    </div>

    <div className="grid gap-4 sm:grid-cols-2">
      <form.Field name="level" validators={{ onChange: ({ value }) => Number.isInteger(value) && value >= 0 ? undefined : 'Level must be a whole number of at least 0.' }}>
        {(field) => <div><Label htmlFor={`${fieldPrefix}-level`}>Level</Label><Input id={`${fieldPrefix}-level`} type="number" min="0" value={field.state.value} onChange={(event) => field.handleChange(numberValue(event.target.value))} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby={`${fieldPrefix}-level-hint ${fieldPrefix}-level-error`} /><FormHint id={`${fieldPrefix}-level-hint`}>Keep progression separate from registry metadata.</FormHint><FieldError id={`${fieldPrefix}-level-error`} errors={field.state.meta.errors} /></div>}
      </form.Field>
      <form.Field name="awakeningLevel" validators={{ onChange: ({ value }) => Number.isInteger(value) && value >= 0 ? undefined : 'Awakening level must be a whole number of at least 0.' }}>
        {(field) => <div><Label htmlFor={`${fieldPrefix}-awakening-level`}>Awakening level</Label><Input id={`${fieldPrefix}-awakening-level`} type="number" min="0" value={field.state.value} onChange={(event) => field.handleChange(numberValue(event.target.value))} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby={`${fieldPrefix}-awakening-level-error`} /><FieldError id={`${fieldPrefix}-awakening-level-error`} errors={field.state.meta.errors} /></div>}
      </form.Field>
    </div>

    <form.Field name="awakeningType">
      {(field) => <div><Label htmlFor={`${fieldPrefix}-awakening-type`}>Awakening type</Label><Input id={`${fieldPrefix}-awakening-type`} value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} placeholder="e.g. Perpetuity" /></div>}
    </form.Field>
    <form.Field name="roleTags">
      {(field) => <div><Label htmlFor={`${fieldPrefix}-role-tags`}>Role tags</Label><Input id={`${fieldPrefix}-role-tags`} value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} placeholder="e.g. attacker, buffer" /></div>}
    </form.Field>
    <form.Field name="notes">
      {(field) => <div><Label htmlFor={`${fieldPrefix}-notes`}>Account notes</Label><Textarea id={`${fieldPrefix}-notes`} value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} /></div>}
    </form.Field>
    <div className="grid gap-4 sm:grid-cols-2">
      <form.Field name="empNotes">
        {(field) => <div><Label htmlFor={`${fieldPrefix}-emp-notes`}>EMP notes</Label><Textarea id={`${fieldPrefix}-emp-notes`} value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} /></div>}
      </form.Field>
      <form.Field name="ringEarringNotes">
        {(field) => <div><Label htmlFor={`${fieldPrefix}-ring-earring-notes`}>Ring / earring notes</Label><Textarea id={`${fieldPrefix}-ring-earring-notes`} value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} /></div>}
      </form.Field>
    </div>

    <div className="flex justify-end gap-2 border-t border-border pt-4">
      <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      <form.Subscribe selector={(state) => ({ canSubmit: state.canSubmit, isSubmitting: state.isSubmitting })}>
        {({ canSubmit, isSubmitting }) => <Button type="submit" disabled={!canSubmit || isSubmitting}>{isSubmitting ? 'Saving…' : 'Save changes'}</Button>}
      </form.Subscribe>
    </div>
  </form>;
}
