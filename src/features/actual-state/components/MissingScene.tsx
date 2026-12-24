import { useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import type { ActualStateControls } from '@/features/actual-state/types/actualStatePage';
import { missingMessage } from '@/features/actual-state/utils/shownState';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { ActualStateSidebar } from './ActualStateSidebar';

type Props = { controls: ActualStateControls };

/** What Actual state shows with nothing to draw: the record being read, or why there is none. */
export function MissingScene({ controls }: Props) {
  const { t } = useI18n();
  const { props, scene } = useActualStateShown();
  const { shownState, screen, navigation } = props;
  const { bedFocus } = navigation;
  return (
    <div className="flex min-h-0 flex-1">
      {!bedFocus && <ActualStateSidebar seedbed={false} controls={controls} />}
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        {screen.loading ? (
          <StatusText>{t('workspace.readingVersion')}</StatusText>
        ) : (
          <>
            <p className="text-sm">{t(missingMessage(shownState, scene))}</p>
            {!screen.phoneLayout && !bedFocus && (
              <div className="max-w-xs">
                <Button onClick={navigation.onDrafts}>{t('draft.openList')}</Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
