import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  checked: boolean;
  /** Whether the work is a green manure cut, which is confirmed in its own words. */
  cut: boolean;
  onChange: (checked: boolean) => void;
};

/** The box that confirms the work was done. */
export function DoneConfirmation({ checked, cut, onChange }: Props) {
  const { t } = useI18n();
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input
        type="checkbox"
        required
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5"
      />
      {t(cut ? 'greenManure.confirmCut' : 'timeline.confirm')}
    </label>
  );
}
