import type { AdviceView } from '@/features/advice/utils/adviceViews';
import { adviceViews, adviceViewLabels } from '@/features/advice/utils/adviceViews';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

export function AdviceTabs({ view, onChange }: { view: AdviceView; onChange: (view: AdviceView) => void }) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-2 gap-2">
      {adviceViews.map((value) => (
        <Button key={value} variant="secondary" aria-pressed={view === value} onClick={() => onChange(value)}>
          {t(adviceViewLabels[value])}
        </Button>
      ))}
    </div>
  );
}
