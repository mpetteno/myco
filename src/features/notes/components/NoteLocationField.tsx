import { noteTargetKey, noteTargetKindLabels } from '@/domain/notes/notes';
import type { NoteTarget } from '@/domain/notes/notes';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

export function NoteLocationField({
  id,
  targets,
  value,
  disabled,
  allowAll,
  onChange,
}: {
  id: string;
  targets: readonly NoteTarget[];
  value?: NoteTarget;
  disabled?: boolean;
  allowAll?: boolean;
  onChange: (value?: NoteTarget) => void;
}) {
  const { t } = useI18n();
  const key = value ? noteTargetKey(value) : '';
  const current = targets.find((target) => noteTargetKey(target) === key);
  const removed = value && !current ? value : undefined;
  const bed = bedOf(current, targets);
  const seedbed = current?.kind === 'seedbed' || current?.kind === 'seedbed_crop';
  const parent = bed ?? (seedbed ? targets.find((target) => target.kind === 'seedbed') : undefined);
  const children = childrenOf(bed, seedbed, targets);
  const composters = targets.filter(
    (target): target is NoteTarget & { id: string; label: string } => target.kind === 'composter',
  );
  const beds = targets.filter((target): target is NoteTarget & { id: string; label: string } => target.kind === 'bed');

  function select(key: string) {
    onChange(
      targets.find((target) => noteTargetKey(target) === key) ??
        (removed && noteTargetKey(removed) === key ? removed : undefined),
    );
  }

  return (
    <div className="space-y-3">
      <SelectField
        id={id}
        label={t('notes.target')}
        disabled={disabled}
        value={parent ? noteTargetKey(parent) : key}
        onChange={(event) => select(event.target.value)}
      >
        {allowAll && <option value="">{t('notes.allTargets')}</option>}
        {targets
          .filter((target) => !('id' in target))
          .map((target) => (
            <option key={target.kind} value={target.kind}>
              {t(noteTargetKindLabels[target.kind])}
            </option>
          ))}
        {!!beds.length && (
          <optgroup label={t('notes.beds')}>
            {beds.map((target) => (
              <option key={target.id} value={noteTargetKey(target)}>
                {target.label}
              </option>
            ))}
          </optgroup>
        )}
        {!!composters.length && (
          <optgroup label={t('notes.composters')}>
            {composters.map((target) => (
              <option key={target.id} value={noteTargetKey(target)}>
                {target.label}
              </option>
            ))}
          </optgroup>
        )}
        {removed && 'label' in removed && (
          <option value={key}>
            {removed.label} ({t('notes.removed')})
          </option>
        )}
      </SelectField>
      {parent && !!children.length && (
        <div className="border-s-2 border-stone-200 ps-3 dark:border-stone-700">
          <SelectField
            id={`${id}-within`}
            label={t(bed ? 'notes.area' : 'notes.seedbed_crop')}
            disabled={disabled}
            value={key}
            onChange={(event) => select(event.target.value)}
          >
            <option value={noteTargetKey(parent)}>{t(bed ? 'notes.entireBed' : 'notes.entireSeedbed')}</option>
            {children.map(
              (child) =>
                'label' in child && (
                  <option key={noteTargetKey(child)} value={noteTargetKey(child)}>
                    {('name' in child && child.name) || child.label}
                  </option>
                ),
            )}
          </SelectField>
        </div>
      )}
    </div>
  );
}

// The bed of the chosen place: the bed itself, or the bed of the chosen area.
function bedOf(current: NoteTarget | undefined, targets: readonly NoteTarget[]): NoteTarget | undefined {
  if (current?.kind === 'area') return targets.find((target) => target.kind === 'bed' && target.id === current.bedId);
  return current?.kind === 'bed' ? current : undefined;
}

// The places within the chosen bed or the seedbed, offered in a second field.
function childrenOf(bed: NoteTarget | undefined, seedbed: boolean, targets: readonly NoteTarget[]): NoteTarget[] {
  if (bed && 'id' in bed) return targets.filter((target) => target.kind === 'area' && target.bedId === bed.id);
  return seedbed ? targets.filter((target) => target.kind === 'seedbed_crop') : [];
}
