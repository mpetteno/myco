import type { ReactNode } from 'react';

import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { SuggestionResult } from '@/domain/advice/suggestionEngine';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { useAdviceText } from '@/features/advice/hooks/useAdviceText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';

import { AdviceReasons } from './AdviceReasons';
import { CropCare } from './CropCare';
import { CropChoices } from './CropChoices';
import type { WindowContext } from './CropWindows';
import { CropWindows } from './CropWindows';
import { GroundRotationHistory } from './GroundRotationHistory';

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
  const { name } = useAdviceText();
  const context = { ...windowContext, broadcast: area?.kind === 'broadcast' };
  return (
    <>
      <AdviceReasons items={result.notices.other} />
      {result.current && (
        <Disclosure title={t('planning.draftCrop')} description={name(result.current)}>
          <CropWindows candidate={result.current} {...context} />
          <AdviceReasons items={result.current.reasons} />
        </Disclosure>
      )}
      <GroundRotationHistory
        notices={result.notices.ground}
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
