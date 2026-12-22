import { useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import type { ActualStateControls } from '@/features/actual-state/types/actualStatePage';
import { useToday } from '@/shared/hooks/useToday';

import { ActualStateCanvas } from './ActualStateCanvas';
import { MissingScene } from './MissingScene';
import { SeedbedStage } from './SeedbedStage';
import { ShownBed } from './ShownBed';
import { ShownStateBody } from './ShownStateBody';

type Props = { controls: ActualStateControls };

/** The main area of Actual state: the seedbed, or the day's body with the page's bed and garden. */
export function ActualStateStage({ controls }: Props) {
  const shown = useActualStateShown();
  const today = useToday();
  const { scene, bed } = shown;
  const { shownState } = shown.props;
  if (shown.showingSeedbed) return <SeedbedStage controls={controls} />;
  // The page draws a planned sowing in its seedbed view; in the garden view it waits for the day.
  if (shown.sowingActivity) return <MissingScene controls={controls} />;
  // Today's record keeps the bed's tools through a save; any other day starts them afresh.
  const bedKey = shownState.kind === 'recorded' && shownState.date === today ? bed?.id : shown.bedKey;
  return (
    <ShownStateBody
      shownState={shownState}
      work={shown}
      scene={scene}
      bed={bed && scene && <ShownBed key={bedKey} bed={bed} scene={scene} sidebarActions={controls.note} />}
      garden={scene && !shown.props.navigation.bedFocus && <ActualStateCanvas scene={scene} controls={controls} />}
      missing={<MissingScene controls={controls} />}
    />
  );
}
