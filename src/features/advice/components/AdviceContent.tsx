import type { ReactNode } from 'react';

import type { SuggestionResult, PlantingSuggestion } from '@/domain/advice/suggestionEngine';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';

import { AdviceReasons } from './AdviceReasons';
import { CropCare } from './CropCare';
import { CropChoices } from './CropChoices';
import { CropName } from './CropName';
import type { WindowContext } from './CropWindows';
import { CropWindows } from './CropWindows';
import { isGroundNotice, GroundRotationHistory } from './GroundRotationHistory';

export function AdviceContent({
  result,
  windowContext,
  area,
  mixed,
  apply,
  disabled,
  onEditMulch,
  children,
}: {
  result: SuggestionResult;
  windowContext: WindowContext;
  area?: PlanArea;
  mixed?: boolean;
  apply?: (suggestion: PlantingSuggestion) => void;
  disabled?: boolean;
  onEditMulch?: () => void;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const context = { ...windowContext, broadcast: area?.kind === 'broadcast' };
  return (
    <>
      <AdviceReasons
        items={result.notices.filter(
          (reason) =>
            !isGroundNotice(reason) &&
            reason.code !== 'suggestions.regionMissing' &&
            reason.code !== 'suggestions.calendarMissing',
        )}
      />
      {result.current && (
        <Disclosure
          title={t('planning.draftCrop')}
          description={
            <span data-draft-crop>
              <CropName candidate={result.current} />
            </span>
          }
        >
          <CropWindows candidate={result.current} {...context} />
          <AdviceReasons items={result.current.reasons} />
        </Disclosure>
      )}
      <GroundRotationHistory
        notices={result.notices}
        cover={result.cover}
        onEditMulch={area ? onEditMulch : undefined}
      />
      <CropCare care={result.care} />
      {area && (
        <CropChoices candidates={result.candidates} mixed={mixed} disabled={disabled} apply={apply} {...context} />
      )}
      {children}
    </>
  );
}
