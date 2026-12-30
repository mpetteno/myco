import { useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import type { ActualStateControls } from '@/features/actual-state/types/actualStatePage';
import { missingMessage } from '@/features/actual-state/utils/shownState';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { ActualStateSidebar } from './ActualStateSidebar';

type Props = { controls: ActualStateControls };

/**
 * What Actual state shows with nothing to draw: the record being read, that it could not be
 * read, or why there is none.
 */
export function MissingScene({ controls }: Props) {
  const { t } = useI18n();
  const { props } = useActualStateShown();
  const { screen, navigation } = props;
  return (
    <div className="flex min-h-0 flex-1">
      {!navigation.bedFocus && <ActualStateSidebar seedbed={false} controls={controls} />}
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        {screen.loading ? <StatusText>{t('workspace.readingVersion')}</StatusText> : <NothingDrawn />}
      </div>
    </div>
  );
}

// Why nothing is drawn once the day was read: its record could not be read, with the way to
// read it again, or there is none, with the way to the drafts.
function NothingDrawn() {
  const { t } = useI18n();
  const { props, scene } = useActualStateShown();
  const { shownState, screen, navigation, records } = props;
  if (records.onReadDayAgain)
    return (
      <>
        <StatusText alert>{t('workspace.stateUnread')}</StatusText>
        <div className="max-w-xs">
          <Button disabled={screen.busy} onClick={records.onReadDayAgain}>
            {t('common.reload')}
          </Button>
        </div>
      </>
    );
  return (
    <>
      <p className="text-sm">{t(missingMessage(shownState, scene))}</p>
      {!screen.phoneLayout && !navigation.bedFocus && (
        <div className="max-w-xs">
          <Button onClick={navigation.onDrafts}>{t('draft.openList')}</Button>
        </div>
      )}
    </>
  );
}
