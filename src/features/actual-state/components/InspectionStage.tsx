import { useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import type { InspectionControls } from '@/features/actual-state/types/inspectionPage';
import { useToday } from '@/shared/hooks/useToday';

import { InspectedBed } from './InspectedBed';
import { InspectionBody } from './InspectionBody';
import { InspectionCanvas } from './InspectionCanvas';
import { MissingInspection } from './MissingInspection';
import { SeedbedStage } from './SeedbedStage';

type Props = { controls: InspectionControls };

/** The main area of Actual state: the seedbed, or the day's body with the page's bed and garden. */
export function InspectionStage({ controls }: Props) {
  const shown = useInspectionShown();
  const today = useToday();
  const { document, bed } = shown;
  const { inspection } = shown.props;
  if (shown.showingSeedbed) return <SeedbedStage controls={controls} />;
  // The page draws a planned sowing in its seedbed view; in the garden view it waits for the day.
  if (shown.sowingActivity) return <MissingInspection controls={controls} />;
  // Today's record keeps the bed's tools through a save; any other day starts them afresh.
  const bedKey = inspection.kind === 'recorded' && inspection.date === today ? bed?.id : shown.bedKey;
  return (
    <InspectionBody
      inspection={inspection}
      work={shown}
      document={document}
      bed={
        bed && document && <InspectedBed key={bedKey} bed={bed} document={document} sidebarActions={controls.note} />
      }
      garden={
        document && !shown.props.navigation.bedFocus && <InspectionCanvas document={document} controls={controls} />
      }
      missing={<MissingInspection controls={controls} />}
    />
  );
}
