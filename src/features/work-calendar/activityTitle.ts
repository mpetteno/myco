import type { Translator } from '../../shared/i18n/i18n';
import type { SeedbedPlanLine } from '../seedbed/recordedSeedbed';
import type { ActivityType, GardenTask } from './workModel';

export function isPreparationActivity(type: ActivityType) {
  return type === 'layout' || type === 'prepare_ground';
}

export function activityTitles(
  name: string,
  crop: string | undefined,
  area: string | undefined,
  legacyScope: string | undefined,
  omitArea: boolean,
) {
  const format = (scope?: string) => [name, crop, scope].filter(Boolean).join(' · ').slice(0, 120);
  return {
    title: format(omitArea ? undefined : area),
    legacyTitle: legacyScope ? format(legacyScope) : undefined,
    legacyAreaTitle: omitArea && area ? format(area) : undefined,
  };
}

export function restoreActivityTitle(stored: string, titles: ReturnType<typeof activityTitles>) {
  return stored === titles.legacyTitle || stored === titles.legacyAreaTitle ? titles.title : stored;
}

export function calendarActivityTitle(
  task: GardenTask | undefined,
  stored: string,
  t: Translator,
  plantName: (plant: SeedbedPlanLine['plant']) => string,
) {
  if (!task?.bedId || !stored.includes(' · ')) return stored;
  const area = task.areaNumber ? t('editor.areaNumber', { number: task.areaNumber }) : undefined;
  const scope = task.bedName ? [task.bedName, area].filter(Boolean).join(' · ') : undefined;
  const name = task.greenManureCut
    ? t('greenManure.cut')
    : task.greenManureSowing
      ? t('greenManure.sow')
      : t(`timeline.${task.activityType}`);
  const crop =
    task.activityType === 'transplant' && task.seedbedPlan?.length === 1 ? task.seedbedPlan[0].plant : undefined;
  for (const label of crop ? [plantName(crop), crop.name, undefined] : [undefined]) {
    const title = restoreActivityTitle(
      stored,
      activityTitles(name, label, area, scope, isPreparationActivity(task.activityType)),
    );
    if (title !== stored) return title;
  }
  return stored;
}
