/*
 * The Actual state page's model for one render: its props, its state and what it derives, and
 * its handlers. The page builds it once and hands it to its parts.
 */

import type { InspectionProps } from '@/features/actual-state/types/inspectionPage';
import { composterActions, gardenActions } from '@/features/actual-state/utils/inspectionActions';
import type { ComposterActions, GardenActions } from '@/features/actual-state/utils/inspectionActions';
import { useSettingsSave } from '@/features/layout-editor/garden/hooks/useSettingsSave';
import type { SettingsSave } from '@/features/layout-editor/garden/hooks/useSettingsSave';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { useInspectionScene } from './useInspectionScene';
import type { InspectionScene } from './useInspectionScene';

/** The page's model. */
export type InspectionView = {
  readonly props: InspectionProps;
  readonly scene: InspectionScene;
  readonly actions: GardenActions;
  readonly composterActions: ComposterActions;
  /** The save of the garden settings panel. */
  readonly settingsSave: SettingsSave;
  /** Garden settings are being saved, so the rest of the page waits. */
  readonly settingsPending: boolean;
};

/** Builds the page's model from its props. */
export function useInspectionPage(props: InspectionProps): InspectionView {
  const { t } = useI18n();
  const scene = useInspectionScene(props);
  const settingsSave = useSettingsSave({
    settings: props.navigation.settings,
    open: scene.settingsOpen,
    onClose: () => scene.panels.setPanel(undefined),
  });
  return {
    props,
    scene,
    actions: gardenActions(scene, props),
    composterActions: composterActions(scene, props.screen.garden, t),
    settingsSave,
    settingsPending: settingsSave.pending,
  };
}
