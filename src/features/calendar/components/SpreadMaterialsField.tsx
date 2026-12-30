import type { AmendmentToSpread, NumberedArea } from '@/domain/activities/amendments';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { fieldGroup } from '@/shared/ui/classNames';

import { AmendmentLinesField } from './AmendmentLinesField';

type Props = {
  /** Whether the work is done, so the amounts are those really spread. */
  done: boolean;
  lines: readonly AmendmentToSpread[];
  areas: readonly NumberedArea[];
  onChange: (lines: readonly AmendmentToSpread[]) => void;
};

/** The materials of a dialog that plans or records work on a bed. */
export function SpreadMaterialsField({ done, ...field }: Props) {
  const { t } = useI18n();
  return (
    <fieldset className={fieldGroup}>
      <legend className="px-1 text-sm font-semibold">{t(done ? 'amendment.spread' : 'amendment.toSpread')}</legend>
      <AmendmentLinesField {...field} />
    </fieldset>
  );
}
