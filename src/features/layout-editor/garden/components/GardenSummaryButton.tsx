import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { useScopedId } from '@/shared/ui/FieldScope';

export const GARDEN_SUMMARY_BUTTON_ID = 'garden-summary-button';

export function GardenSummaryButton({
  bedSelected,
  open,
  onToggle,
  disabled,
}: {
  bedSelected: boolean;
  open: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const id = useScopedId(GARDEN_SUMMARY_BUTTON_ID);
  const panelId = useScopedId('bed-inspector');
  const label = t(bedSelected ? 'editor.bedSummary' : 'editor.summary');
  return (
    <Button
      id={id}
      variant="secondary"
      disabled={disabled}
      aria-label={label}
      aria-pressed={open}
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      onClick={onToggle}
    >
      {bedSelected ? (
        <>
          <svg
            aria-hidden="true"
            className="mx-auto min-[380px]:hidden"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 4v16h16M8 16v-3m5 3V8m5 8v-6" />
          </svg>
          <span className="hidden min-[380px]:inline">{label}</span>
        </>
      ) : (
        label
      )}
    </Button>
  );
}
