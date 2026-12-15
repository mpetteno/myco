import { useState } from 'react';
import type { FormEvent } from 'react';

import { targetKey } from '@/domain/catalogue/catalogue';
import type { CompanionRule, CompanionTarget, RuleDetails, Catalogue } from '@/domain/catalogue/catalogue';
import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useEntrySave } from '@/features/catalogue/plants/hooks/useEntrySave';
import { companionTargets, initialFirstTarget, ruleHeading } from '@/features/catalogue/plants/utils/companionTargets';
import type { CompanionChoice } from '@/features/catalogue/plants/utils/companionTargets';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

// The option groups, in the order the lists show them.
const targetGroups = [
  ['family', 'translation.families'],
  ['plant', 'catalogue.crops'],
  ['cultivar', 'translation.cultivars'],
] as const satisfies readonly (readonly [CompanionTarget['kind'], TranslationKey])[];

type CompanionRuleFormProps = {
  catalogue: Pick<Catalogue, 'families' | 'plants' | 'cultivars'>;
  fixedTarget?: CompanionTarget;
  current?: CompanionRule;
  onSave: (details: RuleDetails) => Promise<void>;
  cancelLabel?: string;
  onCancel: () => void;
  readOnly?: boolean;
};

export function CompanionRuleForm({
  catalogue,
  fixedTarget,
  current,
  onSave,
  onCancel,
  cancelLabel,
  readOnly = false,
}: CompanionRuleFormProps) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [first, setFirst] = useState(() => initialFirstTarget(current, fixedTarget));
  const [second, setSecond] = useState(current ? targetKey(current.second) : '');
  const [relationship, setRelationship] = useState<CompanionRule['relationship']>(current?.relationship ?? 'companion');
  const [notes, setNotes] = useState(current?.notes ?? '');
  const [originalFields, setOriginalFields] = useState(() => JSON.stringify([first, second, relationship, notes]));
  const save = useEntrySave();
  const { pending } = save;
  const targets = companionTargets(catalogue, display, t('catalogue.label.family'));
  const options = <TargetOptions targets={targets} />;
  const formRef = useFormLeave({
    dirty: !readOnly && JSON.stringify([first, second, relationship, notes]) !== originalFields,
    pending,
    submit,
    discard: onCancel,
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.busy() || readOnly) return;
    const a = targets.find((item) => targetKey(item.value) === first)?.value;
    const b = targets.find((item) => targetKey(item.value) === second)?.value;
    if (!a || !b) {
      save.fail(t('translation.bothTargets'));
      return;
    }
    return save.run(async () => {
      await onSave({ first: a, second: b, relationship, notes });
      setOriginalFields(JSON.stringify([first, second, relationship, notes]));
    });
  }
  return (
    <form ref={formRef} onSubmit={submit} className="space-y-4">
      <CatalogueBack onBack={onCancel} disabled={pending} label={cancelLabel} />
      <h3 className="font-semibold">{t(ruleHeading(current, readOnly))}</h3>
      <SelectField
        id="companion-first"
        label={t('translation.target')}
        value={first}
        required
        disabled={pending || readOnly || !!fixedTarget}
        onChange={(event) => setFirst(event.target.value)}
      >
        {options}
      </SelectField>
      <SelectField
        id="companion-second"
        label={t('catalogue.companionTarget')}
        value={second}
        required
        disabled={pending || readOnly}
        onChange={(event) => setSecond(event.target.value)}
      >
        {options}
      </SelectField>
      <SelectField
        id="companion-relationship"
        label={t('translation.rule')}
        value={relationship}
        disabled={pending || readOnly}
        onChange={(event) => setRelationship(event.target.value as CompanionRule['relationship'])}
      >
        <option value="companion">{t('catalogue.companionSuggestion')}</option>
        <option value="caution">{t('translation.caution')}</option>
      </SelectField>
      <CatalogueLanguageField
        entity={'companion_rules'}
        current={current}
        field="notes"
        label={t('translation.reason')}
        sourceValue={notes}
        disabled={pending}
        readOnly={readOnly}
      >
        <TextField
          id="companion-notes"
          label={t('translation.reason')}
          maxLength={MAX_NOTES_LENGTH}
          value={
            readOnly && current
              ? display.field('companion_rules', { id: current.id, version: current.version }, 'notes', notes)
              : notes
          }
          disabled={pending || readOnly}
          onChange={(event) => setNotes(event.target.value)}
        />
      </CatalogueLanguageField>
      <Hint>{t('translation.ruleHelp')}</Hint>
      <ErrorText role="alert">{save.error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {save.message}
      </p>
      {!readOnly && (
        <div data-phone-form-actions>
          <Button type="submit" disabled={pending}>
            {pending ? t('translation.savingEntry') : t('translation.saveRule')}
          </Button>
        </div>
      )}
    </form>
  );
}

// The linkable entries, grouped as families, crops and cultivars.
function TargetOptions({ targets }: { targets: readonly CompanionChoice[] }) {
  const { t } = useI18n();
  return (
    <>
      <option value="">{t('catalogue.chooseLinkedPlant')}</option>
      {targetGroups.map(([kind, label]) => (
        <optgroup key={kind} label={t(label)}>
          {targets
            .filter((item) => item.value.kind === kind)
            .map((item) => (
              <option key={targetKey(item.value)} value={targetKey(item.value)}>
                {item.label}
              </option>
            ))}
        </optgroup>
      ))}
    </>
  );
}
