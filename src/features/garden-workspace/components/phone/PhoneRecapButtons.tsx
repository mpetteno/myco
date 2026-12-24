import type { PhonePlace, PhoneStatus } from '@/features/garden-workspace/types/phoneWorkspace';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { GardenWorkspaceView } from '@/shared/navigation/address';
import { Button } from '@/shared/ui/Button';

type Props = {
  place: PhonePlace;
  status: PhoneStatus;
  onMap: (view: GardenWorkspaceView) => void;
  onDrafts: () => void;
  onSettings: () => void;
  onRefresh: () => void;
};

/** The buttons under the recap: the map, the seedbed, the drafts, the settings and Refresh. */
export function PhoneRecapButtons({ place, status, onMap, onDrafts, onSettings, onRefresh }: Props) {
  const { t } = useI18n();
  const { recapLoading, workLoaded, workError, refreshing } = status;
  return (
    <div className="grid gap-2 min-[380px]:grid-cols-2">
      {(place.recordedDate || (workLoaded && !workError && !recapLoading)) && (
        <Button variant="secondary" onClick={() => onMap('layout')}>
          {t('phone.viewMap')}
        </Button>
      )}
      <Button variant="secondary" onClick={() => onMap('seedbed')}>
        {t('seedbed.title')}
      </Button>
      <Button variant="secondary" onClick={onDrafts}>
        {t('draft.list')}
      </Button>
      <Button variant="secondary" aria-haspopup="dialog" onClick={onSettings}>
        {t('workspace.settings')}
      </Button>
      <Button variant="secondary" disabled={refreshing} onClick={onRefresh}>
        {t('phone.refresh')}
      </Button>
    </div>
  );
}
