import type { Bed } from '@/domain/layout/bed';
import { composterShapeLabels } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { ComposterCapacity } from './ComposterCapacity';
import { ComposterCoverage } from './ComposterCoverage';

export function ComposterDetails({ bin, beds }: { bin: Composter; beds: readonly Bed[] }) {
  const { t, locale } = useI18n();
  const cm = new Intl.NumberFormat(locale, { style: 'unit', unit: 'centimeter' });
  return (
    <>
      <div className="space-y-2 text-sm">
        <dl className="space-y-1">
          <div className="flex justify-between gap-2">
            <dt>{t('composter.shape')}</dt>
            <dd>{t(composterShapeLabels[bin.shape])}</dd>
          </div>
          {bin.shape === 'cube' ? (
            <div className="flex justify-between gap-2">
              <dt>{t('composter.side')}</dt>
              <dd>{cm.format(bin.sideCm)}</dd>
            </div>
          ) : (
            <>
              <div className="flex justify-between gap-2">
                <dt>{t('composter.radius')}</dt>
                <dd>{cm.format(bin.radiusCm)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>{t('composter.height')}</dt>
                <dd>{cm.format(bin.heightCm)}</dd>
              </div>
            </>
          )}
        </dl>
        <ComposterCapacity shape={bin} />
      </div>
      <ComposterCoverage key={bin.id} shape={bin} beds={beds} />
    </>
  );
}
