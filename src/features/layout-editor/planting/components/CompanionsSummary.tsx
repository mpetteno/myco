import type { BedCompanions, CompanionPair } from '@/domain/advice/bedCompanions';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText, warningText } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';

// The two groups of pairs, what to keep apart first.
const groups = [
  { relationship: 'caution', title: 'editor.companionsApart', tone: warningText },
  { relationship: 'companion', title: 'editor.companionsTogether', tone: 'text-green-800 dark:text-green-400' },
] as const satisfies readonly { relationship: CompanionPair['relationship']; title: TranslationKey; tone: string }[];

/** How the crops of a bed stand together: the pairs to keep apart, those that go well, each pair once. */
export function CompanionsSummary({ companions: { pairs, unknown } }: { companions: BedCompanions }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  if (!pairs.length && !unknown) return null;
  const named = pairs
    .map(({ crops, relationship, explained }) => ({
      relationship,
      names: crops
        .map(display.crop)
        .sort((a, b) => a.localeCompare(b, locale))
        .join(' + '),
      notes: explained.map((rule) => display.field('companion_rules', rule, 'notes', rule.notes)).join(' '),
    }))
    .sort((a, b) => a.names.localeCompare(b.names, locale));
  return (
    <section aria-label={t('editor.companions')} className="space-y-3">
      <div className="space-y-1">
        <h3 className="font-semibold">{t('editor.companions')}</h3>
        <Hint>{t(pairs.length ? 'editor.companionsBasis' : 'editor.companionsNone')}</Hint>
      </div>
      {groups.map(({ relationship, title, tone }) => {
        const shown = named.filter((pair) => pair.relationship === relationship);
        return (
          shown.length > 0 && (
            <div key={relationship} className="space-y-1">
              <h4 className={`font-medium ${tone}`}>{t(title)}</h4>
              <ul className="list-disc space-y-1 pl-5">
                {shown.map(({ names, notes }) => (
                  <li key={names} className="break-words">
                    {names}
                    {notes && <span className={`block text-xs ${mutedText}`}>{notes}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )
        );
      })}
      {pairs.length > 0 && unknown && <Hint>{t('editor.unknownCompanions')}</Hint>}
    </section>
  );
}
