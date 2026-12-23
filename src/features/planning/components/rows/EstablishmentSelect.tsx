import type { ActivityProposal } from '@/domain/activities/activityProposals';
import { usePlannerActions } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Select } from '@/shared/ui/Select';

type Props = {
  scope: ActivityProposal;
  /** How the area is planted now. Choosing the other option switches it. */
  method: 'direct' | 'transplant';
  disabled: boolean;
};

/** Switches an area between sowing in place and transplanting. */
export function EstablishmentSelect({ scope, method, disabled }: Props) {
  const { t } = useI18n();
  const { chooseEstablishment } = usePlannerActions();
  return (
    <label className="block text-sm">
      {t('planning.plantingMethod')}
      <Select
        className="mt-1 w-full"
        value={method}
        disabled={disabled}
        onChange={() => chooseEstablishment(scope, method === 'direct' ? 'transplant' : 'direct')}
      >
        <option value="direct">{t('planning.methodDirect')}</option>
        <option value="transplant">{t('planning.methodTransplant')}</option>
      </Select>
    </label>
  );
}
