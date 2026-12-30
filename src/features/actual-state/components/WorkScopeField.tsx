import { useId } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  /** The bed chosen, or '' for the whole garden. */
  bedId: string;
  beds: SavedGarden['beds'];
  onChoose: (bedId: string) => void;
};

/** Whether work is on the whole garden or on one of its beds. */
export function WorkScopeField({ bedId, beds, onChoose }: Props) {
  const { t } = useI18n();
  const id = useId();
  return (
    <SelectField id={id} label={t('activity.scope')} value={bedId} onChange={(event) => onChoose(event.target.value)}>
      {bedId && !beds.some((bed) => bed.id === bedId) && (
        <option value={bedId} disabled>
          {t('activity.chooseScope')}
        </option>
      )}
      <option value="">{t('activity.wholeGarden')}</option>
      {beds.map((bed) => (
        <option value={bed.id} key={bed.id}>
          {bed.name}
        </option>
      ))}
    </SelectField>
  );
}
