/*
 * The work of a composter a draft adds, changes, moves or removes: its title and the steps it
 * asks for, with the shape and sizes to build it to. See docs/saved-gardens.md, "Composters".
 */

import { composterShapeLabels, sameComposterDetails, validateComposters } from '@/domain/layout/composter';
import type { Composter, ComposterDetails } from '@/domain/layout/composter';
import type { I18n, TranslationKey } from '@/shared/i18n/i18n';
import { formatLength } from '@/shared/units/length';

import type { ActivityChange, ActivityProposal } from './activityProposals';
import { activityTitle } from './activityTitle';

/** The composter a proposal is about, by id. Only its own kind of work has one. */
export const proposalComposter = ({ type, changes }: Pick<ActivityProposal, 'type' | 'changes'>): string | undefined =>
  type === 'composter' ? changes?.[0]?.composter : undefined;

/** What is done to the composter, and its name. */
export function composterTitle(change: ActivityChange | undefined, { t }: Pick<I18n, 't'>): string {
  const before = composterOf(change?.before);
  const after = composterOf(change?.after);
  return activityTitle(t(titleKey(before, after)), (after ?? before)?.name, undefined);
}

/** The steps of a composter's change: what to build, what to alter, and whether it goes elsewhere. */
export function composterInstructions(change: ActivityChange, i18n: I18n): string[] {
  const { t } = i18n;
  const before = composterOf(change.before);
  const after = composterOf(change.after);
  if (!after) return before ? [t('work.composterRemove', { name: before.name })] : [];
  if (!before) return [t('work.composterAdd', { name: after.name, details: sizesText(after, i18n) })];
  const steps: string[] = [];
  if (before.name !== after.name) steps.push(t('work.composterRename', { before: before.name, name: after.name }));
  if (!sameComposterDetails({ ...before, name: after.name }, after))
    steps.push(
      t('work.composterResize', {
        name: after.name,
        before: sizesText(before, i18n),
        after: sizesText(after, i18n),
      }),
    );
  if (moved(before, after)) steps.push(t('work.composterMove', { name: after.name }));
  return steps;
}

function titleKey(before: Composter | undefined, after: Composter | undefined): TranslationKey {
  if (!before) return 'composter.add';
  if (!after) return 'composter.remove';
  return sameComposterDetails(before, after) ? 'composter.move' : 'composter.edit';
}

const moved = (before: Composter, after: Composter) => before.xCm !== after.xCm || before.yCm !== after.yCm;

// "Cube, 100 cm" or "Cylinder, radius 40 cm, height 90 cm".
function sizesText(composter: ComposterDetails, { t, locale }: I18n): string {
  const shape = t(composterShapeLabels[composter.shape]);
  return composter.shape === 'cube'
    ? t('work.composterCube', { shape, side: formatLength(composter.sideCm, locale) })
    : t('work.composterCylinder', {
        shape,
        radius: formatLength(composter.radiusCm, locale),
        height: formatLength(composter.heightCm, locale),
      });
}

// A change keeps what stood there before and after as the layout has it, or null.
function composterOf(value: unknown): Composter | undefined {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- checked on the same line by the rules every layout's composters follow
  const composter = value as Composter | null | undefined;
  return composter && !validateComposters([composter], []) ? composter : undefined;
}
