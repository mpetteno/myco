import type { Bed } from '@/domain/layout/bed';
import { composterShapeLabels } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { ComposterCapacity } from './ComposterCapacity';
import { ComposterCoverage } from './ComposterCoverage';

export function ComposterDetailsPanel({ composter, beds }: { composter: Composter; beds: readonly Bed[] }) {
  const { t, locale } = useI18n();
  const cm = new Intl.NumberFormat(locale, { style: 'unit', unit: 'centimeter' });
  return (
    <>
      <div className="space-y-2 text-sm">
        <dl className="space-y-1">
          <div className="flex justify-between gap-2">
            <dt>{t('composter.shape')}</dt>
            <dd>{t(composterShapeLabels[composter.shape])}</dd>
          </div>
          {composter.shape === 'cube' ? (
            <div className="flex justify-between gap-2">
              <dt>{t('composter.side')}</dt>
              <dd>{cm.format(composter.sideCm)}</dd>
            </div>
          ) : (
            <>
              <div className="flex justify-between gap-2">
                <dt>{t('composter.radius')}</dt>
                <dd>{cm.format(composter.radiusCm)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>{t('composter.height')}</dt>
                <dd>{cm.format(composter.heightCm)}</dd>
              </div>
            </>
          )}
        </dl>
        <ComposterCapacity shape={composter} />
      </div>
      <ComposterCoverage key={composter.id} shape={composter} beds={beds} />
    </>
  );
}
