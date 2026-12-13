import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { useScopedId } from '../../shared/ui/FieldScope';

export const gardenSettingsButtonId = 'garden-settings-button';
export const gardenSettingsPanelId = 'garden-settings-panel';

export function GardenSettingsAction({
  onClick,
  open,
  disabled,
}: {
  onClick: () => void;
  open: boolean;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const id = useScopedId(gardenSettingsButtonId);
  const panelId = useScopedId(gardenSettingsPanelId);
  const label = t('workspace.settings');
  return (
    <Button
      id={id}
      variant="secondary"
      aria-label={label}
      title={label}
      aria-pressed={open}
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      <svg
        aria-hidden="true"
        className="mx-auto sm:hidden"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="3" />
        <path d="m9.5 3-.7 2.4-2 .9-2.2-1.1L2 9.5l1.9 1.8v1.4L2 14.5l2.6 4.3 2.2-1.1 2 .9.7 2.4h5l.7-2.4 2-.9 2.2 1.1 2.6-4.3-1.9-1.8v-1.4L22 9.5l-2.6-4.3-2.2 1.1-2-.9-.7-2.4Z" />
      </svg>
      <span className="hidden sm:inline">{label}</span>
    </Button>
  );
}
