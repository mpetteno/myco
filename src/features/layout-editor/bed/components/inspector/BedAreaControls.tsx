import type { BedPlanActions, BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedAreaTools } from '@/features/layout-editor/bed/hooks/useBedPage';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Disclosure } from '@/shared/ui/Disclosure';
import { Hint } from '@/shared/ui/Hint';

type Props = { plan: BedPlanView; act: BedPlanActions; tools: BedAreaTools };

/** What can be done to the selected area as a whole: replant, copy, paste, split and remove. */
export function BedAreaControls({ plan, act, tools }: Props) {
  const { t } = useI18n();
  const { selected } = plan;
  return (
    <Disclosure inline open className="space-y-3" title={t('editor.areaActions')}>
      <div className="space-y-3">
        {selected?.kind === 'rows' && selected.pattern.kind !== 'single' && <Hint>{t('editor.splitHelp')}</Hint>}
        {tools.replant && (
          <div className="space-y-1">
            <Button variant="secondary" onClick={tools.replant}>
              {t('editor.replantArea')}
            </Button>
            <Hint>{t('editor.replantHelp')}</Hint>
          </div>
        )}
        <Button variant="secondary" disabled={!tools.copy} onClick={tools.copy}>
          {t('editor.copyArea')}
        </Button>
        <Button variant="secondary" disabled={!tools.paste} onClick={tools.paste}>
          {t('editor.pasteArea')}
        </Button>
        <Button variant="secondary" disabled={!selected} onClick={act.splitSelected}>
          {t('editor.splitArea')}
        </Button>
        <Button variant="danger" disabled={!selected} onClick={act.removeSelected}>
          {t('editor.removeArea')}
        </Button>
      </div>
    </Disclosure>
  );
}
