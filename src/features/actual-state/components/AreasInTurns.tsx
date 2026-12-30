import type { Bed } from '@/domain/layout/bed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText } from '@/shared/ui/classNames';

type Props = { bed: Bed };

/**
 * The areas of a bed as it is drawn that the garden's drafts plant in turns, each with how many:
 * what the summary of a recorded bed says of them. Nothing for a bed without any.
 */
export function AreasInTurns({ bed }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const areas = (bed.areaPlan?.areas ?? []).flatMap((area, index) =>
    area.kind === 'rows' && area.succession ? [{ area, index, turns: area.succession.turns }] : [],
  );
  if (!areas.length) return null;
  return (
    <section aria-label={t('editor.successionTurns')} className="space-y-2">
      <h3 className="font-semibold">{t('editor.successionTurns')}</h3>
      <ul className="space-y-2">
        {areas.map(({ area, index, turns }) => (
          <li key={area.id}>
            <span className="block min-w-0 font-medium break-words">
              {t('editor.areaNumber', { number: index + 1 })} · {display.area(area, t)}
            </span>
            <span className={`block text-xs ${mutedText}`}>{t('editor.inTurnsCount', { turns })}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
