import { isCareSource } from '@/domain/catalogue/careRules';
import type { CareRule } from '@/domain/catalogue/referenceTables';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { mulchRuleText } from '@/features/catalogue/utils/careTiming';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { sourceLink, subduedText } from '@/shared/ui/classNames';

/**
 * The mulch rules of a crop, one under the other: whether to mulch, laid as what and when, then
 * what the rule says and where it comes from. Nothing is drawn without rules.
 * See docs/activities.md, "Advice on mulching".
 */
export function MulchRuleList({ rules }: { rules: readonly CareRule[] }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  if (!rules.length) return null;
  return (
    <ul className="space-y-1.5">
      {rules.map((rule) => {
        const notes = display.field('care_rules', { id: rule.id }, 'notes', rule.notes);
        const condition = display.field('care_rules', { id: rule.id }, 'condition_notes', rule.condition_notes);
        return (
          <li key={rule.id} className="space-y-0.5 break-words">
            <p>{mulchRuleText(rule, t, locale)}</p>
            {notes && <p className={subduedText}>{notes}</p>}
            {condition && <p className={subduedText}>{condition}</p>}
            {isCareSource(rule.source_url) && (
              <a href={rule.source_url} target="_blank" rel="noopener noreferrer" className={sourceLink}>
                {t('catalogue.careSourceLink')}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
