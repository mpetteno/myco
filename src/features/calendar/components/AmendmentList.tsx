import type { SpreadAmendment } from '@/domain/activities/amendments';
import { amendmentPlace } from '@/features/calendar/utils/amendmentText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatMass } from '@/shared/units/mass';

type Props = {
  lines: readonly SpreadAmendment[] | null | undefined;
  /** Whether they were really spread. */
  done: boolean;
};

/** The materials to spread, or spread, with where each goes; nothing without any. */
export function AmendmentList({ lines, done }: Props) {
  const { t, locale } = useI18n();
  if (!lines?.length) return null;
  return (
    <div className="space-y-2 text-sm">
      <p className="font-medium">{t(done ? 'amendment.spread' : 'amendment.toSpread')}</p>
      <ul className="list-disc space-y-1 pl-5">
        {lines.map(({ id, name, grams, areas }) => (
          <li key={id} className="break-words">
            {formatMass(grams, locale)} {name} · {amendmentPlace(areas, t, locale)}
          </li>
        ))}
      </ul>
    </div>
  );
}
