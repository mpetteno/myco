export { TestGardenPage as GardenPage } from './garden-page';
export { GardenGrid } from '@/features/layout-editor/drawing/components/GardenGrid';
export { BedResizeHandles } from '@/features/layout-editor/drawing/components/BedResizeHandles';
export { AreaCanvasInfo } from '@/features/layout-editor/planting/components/AreaCanvasInfo';

export { BedForm } from '@/features/layout-editor/bed/components/inspector/BedForm';
export { BedShape } from '@/features/layout-editor/drawing/components/BedShape';
export { PlantEntryForm } from '@/features/catalogue/plants/components/PlantEntryForm';

export { WorkspaceNavigationProvider } from '@/shared/navigation/WorkspaceNavigationProvider';
export { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

export { useBedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
export { useBedSuggestions } from '@/features/advice/hooks/useBedSuggestions';

export { I18nProvider } from '@/shared/i18n/I18nProvider';
export { DeleteGardenDialog } from '@/features/gardens/components/DeleteGardenDialog';
export { dataError } from '@/shared/errors/dataError';
export { GardenSharingPanel } from '@/features/gardens/components/GardenSharingPanel';

export { GardenWorkspacePage } from '@/features/garden-workspace/components/GardenWorkspacePage';
export { latestRecorded } from '@/domain/records/records';
export { dayInMonth, addDays } from '@/shared/units/days';

export { AppShell } from '@/app/shell/AppShell';
export { AppProviders } from '@/app/shell/AppProviders';
export { AuthServiceProvider } from '@/features/account/components/AuthServiceProvider';
export { supabaseAuth } from '@/features/account/api/authRepository';
export { SessionProvider } from '@/shared/account/SessionProvider';
