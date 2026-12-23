import type { Bed } from '@/domain/layout/bed';
import { composterShapeLabels } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatLength } from '@/shared/units/length';

import { ComposterCapacity } from './ComposterCapacity';
import { ComposterCoverage } from './ComposterCoverage';

export function ComposterDetailsPanel({ composter, beds }: { composter: Composter; beds: readonly Bed[] }) {
  const { t, locale } = useI18n();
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
              <dd>{formatLength(composter.sideCm, locale)}</dd>
            </div>
          ) : (
            <>
              <div className="flex justify-between gap-2">
                <dt>{t('composter.radius')}</dt>
                <dd>{formatLength(composter.radiusCm, locale)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>{t('composter.height')}</dt>
                <dd>{formatLength(composter.heightCm, locale)}</dd>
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
