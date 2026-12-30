import { isCareSource } from '@/domain/catalogue/careRules';
import type { CareRule } from '@/domain/catalogue/referenceTables';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { careSummary } from '@/features/catalogue/plants/utils/blockSummaries';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import type { ReaderWords } from '@/features/catalogue/plants/utils/cropValues';
import { careRuleName, careRuleValues } from '@/features/catalogue/plants/utils/cropValues';
import { useProductCatalogue } from '@/features/catalogue/products/hooks/useProductCatalogue';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { faintText, sourceLink } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { Hint } from '@/shared/ui/Hint';
import { ValueList } from '@/shared/ui/ValueList';

import { CropEditorSection } from './CropEditorSection';

type Props = {
  /** The care rules of the entry: its own and those it inherits. */
  rows: readonly EditorRow[];
  /** Every care rule of the catalogue, which names a rule that another replaces. */
  rules: readonly CareRule[];
};

/** The care a family, a crop or a cultivar asks for after planting, as text: the rules that apply to it, each with its source. */
export function CareRulesReading({ rows, rules }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { catalogue: products } = useProductCatalogue();
  const words: ReaderWords = { t, display, locale };
  const applied = rows.filter((row) => row.values.applies !== 'false');
  return (
    <CropEditorSection id="crop-care-rules-heading" title={t('catalogue.careRules')} summary={careSummary(rows, t)}>
      {applied.map((row) => (
        <Disclosure
          key={row.key}
          title={
            <>
              {careRuleName(row, rules, words)}
              {row.inherited && <span className={`font-normal ${faintText}`}> {t('catalogue.inherited')}</span>}
            </>
          }
        >
          <ValueList values={careRuleValues(row, products?.categories ?? [], words)} />
          {isCareSource(row.values.source_url) && (
            <a href={row.values.source_url} target="_blank" rel="noopener noreferrer" className={sourceLink}>
              {t('catalogue.careSourceLink')}
            </a>
          )}
        </Disclosure>
      ))}
      {!applied.length && <Hint size="sm">{t('catalogue.nothingRecorded')}</Hint>}
    </CropEditorSection>
  );
}
