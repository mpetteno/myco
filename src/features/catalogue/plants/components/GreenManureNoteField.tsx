import { useId } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { Hint } from '@/shared/ui/Hint';

type Props = { checked: boolean; disabled: boolean; onChange: (checked: boolean) => void };

/** The tick of a family whose green manure advice notes before a crop of the same family, with what it does. */
export function GreenManureNoteField({ checked, disabled, onChange }: Props) {
  const { t } = useI18n();
  const hintId = useId();
  return (
    <div>
      <CheckboxField
        label={t('catalogue.greenManureNote')}
        checked={checked}
        disabled={disabled}
        aria-describedby={hintId}
        onChange={(event) => onChange(event.target.checked)}
      />
      <Hint id={hintId}>{t('catalogue.greenManureNoteHint')}</Hint>
    </div>
  );
}
