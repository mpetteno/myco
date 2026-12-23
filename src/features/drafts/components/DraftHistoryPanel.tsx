import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { useRecordedGround } from '@/features/drafts/hooks/useRecordedGround';
import type { BedHistoryScope, HistoryRefresh, LayoutsRead, LoadedRecords } from '@/features/drafts/types/historyPanel';
import { draftBedAreas } from '@/features/drafts/utils/groundSummary';
import { BedAreaScopeField } from '@/features/layout-editor/bed/components/inspector/BedAreaScopeField';
import {
  draftHistoryButtonId,
  draftHistoryPanelId,
} from '@/features/layout-editor/garden/components/DraftHistoryButton';
import type { DraftHistoryScope } from '@/features/layout-editor/garden/types/gardenEditorHost';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { SidebarSubtitle } from '@/shared/ui/SidebarSubtitle';

import { GroundHistory } from './GroundHistory';
import { HistoryLoadStatus } from './HistoryLoadStatus';
import { WorkHistory } from './WorkHistory';

type Props = {
  scope: DraftHistoryScope;
  today: string;
  /** The recorded layouts the panel reads while it is open. */
  layouts: LayoutsRead;
  work: LoadedRecords<CalendarEntry>;
  refresh: HistoryRefresh;
  onClose: () => void;
  onSelectArea?: (id: string | null) => void;
};

export function DraftHistoryPanel({ scope, today, layouts, work, refresh, onClose, onSelectArea }: Props) {
  const { t } = useI18n();
  const bedScope = historyBedScope(scope);
  const bed = bedScope?.bed;
  const parts = bedScope?.parts;
  const areaId = bedScope?.selected?.area.id;
  const history = useRecordedGround(layouts, today);
  const ground = history.ground;
  const title = bed?.name ?? t('draftHistory.garden');
  const names = new Map(ground?.latest?.scene.beds.map((item) => [item.id, item.name]));
  return (
    <EditorSidebar
      id={draftHistoryPanelId}
      title={t('draftHistory.title')}
      header={<SidebarSubtitle>{title}</SidebarSubtitle>}
      focusTarget={draftHistoryButtonId}
      onClose={onClose}
    >
      <div className="space-y-4 text-sm">
        {onSelectArea && parts && (
          <BedAreaScopeField
            id="bed-history-area"
            areas={parts.areas.map(({ area }) => area)}
            selectedId={areaId}
            onSelect={onSelectArea}
          />
        )}
        <section className="space-y-3">
          <HistoryLoadStatus
            loading={ground ? undefined : t('workspace.readingVersion')}
            retry={history.retry}
            error={history.loadFailed ? t('draftHistory.loadLayoutError') : undefined}
          />
          {ground && <GroundHistory ground={ground} bedScope={bedScope} />}
        </section>
        <WorkHistory work={work} refresh={refresh} today={today} bed={bed} areaId={areaId} names={names} />
      </div>
    </EditorSidebar>
  );
}

// The bed the panel is open for, its areas and the area chosen among them.
function historyBedScope(scope: DraftHistoryScope): BedHistoryScope | undefined {
  if (scope.kind !== 'bed') return undefined;
  const parts = draftBedAreas(scope.bed, scope.plan);
  return { bed: scope.bed, parts, selected: parts.areas.find(({ area }) => area.id === scope.areaId) };
}
