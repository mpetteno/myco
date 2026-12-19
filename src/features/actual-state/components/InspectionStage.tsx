import { useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import type { InspectionControls } from '@/features/actual-state/types/inspectionPage';

import { InspectedBed } from './InspectedBed';
import { InspectionBody } from './InspectionBody';
import { InspectionCanvas } from './InspectionCanvas';
import { MissingInspection } from './MissingInspection';
import { SeedbedStage } from './SeedbedStage';

type Props = { controls: InspectionControls };

/** The main area of Actual state: the seedbed, or the day's body with the page's bed and garden. */
export function InspectionStage({ controls }: Props) {
  const shown = useInspectionShown();
  const { document, bed } = shown;
  if (shown.showingSeedbed) return <SeedbedStage controls={controls} />;
  return (
    <InspectionBody
      inspection={shown.props.inspection}
      work={shown}
      document={document}
      bed={bed && document && <InspectedBed bed={bed} document={document} sidebarActions={controls.note} />}
      garden={
        document && !shown.props.navigation.bedFocus && <InspectionCanvas document={document} controls={controls} />
      }
      missing={<MissingInspection controls={controls} />}
    />
  );
}
