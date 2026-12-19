/*
 * The header of the garden workspace for the screen under it: its title, the line under it, its
 * way back and its controls, worked out from the workspace's page and what the screen asks of it.
 * A screen opened from a phone's recap (a bed, a composter, the map, the seedbed) gets a plain
 * header: its title with the garden's name under it, the menu, and a way back to the recap, or to
 * the garden when another bed than the one opened is shown. components/header/PhoneWorkspaceHeader.tsx
 * and WideWorkspaceHeader.tsx place the view.
 */

import type { HeaderPage, WorkspaceHeaderView } from '@/features/garden-workspace/types/workspaceHeader';
import {
  headerBack,
  headerControls,
  headerSubtitle,
  headerTitle,
  phoneBackLabel,
} from '@/features/garden-workspace/utils/workspaceHeaderText';
import type { EditorHeaderContext } from '@/features/layout-editor/garden/types/editorHeader';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The header's view; `draftPicker` is the header above the list of drafts, where a draft's own controls have no place. */
export function useWorkspaceHeader(
  page: HeaderPage,
  context: EditorHeaderContext,
  draftPicker: boolean,
): WorkspaceHeaderView {
  const { t, locale } = useI18n();
  const { data, commands } = page;
  const shared = {
    phone: data.phone,
    bed: !!context.back,
    busy: data.busy || !!context.disabled,
    controls: headerControls(page, context, draftPicker),
    onChooseGardens: commands.chooseGardens,
  };
  const recap = data.phone && data.page === 'inspect' ? data.phoneInspection : undefined;
  if (recap) {
    // Back goes to the recap, unless the screen shows another bed than the one opened from it.
    const back = context.bedId !== recap.bedId ? context.back : undefined;
    return {
      ...shared,
      plain: true,
      correction: false,
      title: context.title ?? (data.gardenView === 'seedbed' ? t('seedbed.title') : data.gardenName),
      subtitle: context.title ? data.gardenName : undefined,
      status: undefined,
      focusKey: undefined,
      back: { label: t(back ? 'editor.backGarden' : 'phone.backToRecap'), go: back ?? commands.closePhoneInspection },
      stateBesideTitle: false,
      toolsSheet: false,
    };
  }
  const correction = !!data.correction;
  const choosingDraft = data.page === 'drafts' && !correction && (data.chooserOpen || !data.draft);
  const subtitle = headerSubtitle(data, context, choosingDraft, { t, locale });
  const subtitleParts = correction ? [subtitle, context.subtitle] : [context.subtitle, subtitle];
  return {
    ...shared,
    plain: false,
    correction,
    title: headerTitle(data, context, choosingDraft),
    subtitle: subtitleParts.filter(Boolean).join(' · ') || undefined,
    status: context.status,
    focusKey: context.focusKey,
    back: {
      label: context.backLabel ?? phoneBackLabel(data, t) ?? t('editor.backGarden'),
      go: headerBack(page, context.back),
    },
    stateBesideTitle: data.page === 'drafts' && !correction,
    toolsSheet: !draftPicker && (!correction || !!context.actions),
  };
}
