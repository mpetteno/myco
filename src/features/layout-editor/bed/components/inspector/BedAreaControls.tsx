import { MAX_AREAS } from '@/domain/layout/areaPlan';
import type { BedPlanActions, BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedAreaTools } from '@/features/layout-editor/bed/hooks/useBedPage';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Disclosure } from '@/shared/ui/Disclosure';
import { Hint } from '@/shared/ui/Hint';

type Props = { plan: BedPlanView; act: BedPlanActions; tools: BedAreaTools };

/** What can be done to the selected area as a whole: copy, paste, split and remove. */
export function BedAreaControls({ plan, act, tools }: Props) {
  const { t } = useI18n();
  const { selected } = plan;
  const full = plan.areaPlan.areas.length >= MAX_AREAS;
  return (
    <Disclosure inline open className="space-y-3" title={t('editor.areaActions')}>
      <div className="space-y-3">
        {selected?.kind === 'rows' && selected.pattern.kind !== 'single' && <Hint>{t('editor.splitHelp')}</Hint>}
        <Button variant="secondary" disabled={!tools.copy} onClick={tools.copy}>
          {t('editor.copyArea')}
        </Button>
        <Button variant="secondary" disabled={!tools.paste || full} onClick={tools.paste}>
          {t('editor.pasteArea')}
        </Button>
        <Button variant="secondary" disabled={!selected || full} onClick={act.splitSelected}>
          {t('editor.splitArea')}
        </Button>
        <Button variant="danger" disabled={!selected} onClick={act.removeSelected}>
          {t('editor.removeArea')}
        </Button>
      </div>
    </Disclosure>
  );
}
