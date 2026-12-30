import type { ActivityProposal } from '@/domain/activities/activityProposals';
import { usePlannerActions } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

const methods = [
  ['direct', 'planning.methodDirect'],
  ['transplant', 'planning.methodTransplant'],
] as const;

type Props = {
  scope: ActivityProposal;
  /** How the area, or the crop of it that the activity plants, is planted now. Pressing the other button switches it and saves the draft. */
  method: (typeof methods)[number][0];
  disabled: boolean;
};

/** Switches an area, or one of its crops, between sowing in place and transplanting. */
export function PlantingMethodButtons({ scope, method, disabled }: Props) {
  const { t } = useI18n();
  const { chooseEstablishment } = usePlannerActions();
  const label = t('planning.plantingMethod');
  return (
    <div role="group" aria-label={label} className="space-y-1 text-sm">
      <p aria-hidden="true">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        {methods.map(([value, name]) => (
          <Button
            key={value}
            type="button"
            variant="secondary"
            aria-pressed={value === method}
            disabled={disabled}
            onClick={() => {
              if (value !== method) chooseEstablishment(scope, value);
            }}
          >
            {t(name)}
          </Button>
        ))}
      </div>
    </div>
  );
}
