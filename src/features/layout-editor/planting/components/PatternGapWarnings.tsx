import { cropEntryName } from '@/domain/layout/cropSnapshot';
import type { PatternWarning } from '@/domain/layout/planPreviewRows';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ErrorText } from '@/shared/ui/ErrorText';

// The message that names each kind of gap that is narrower than recommended.
const GAP_LABELS = {
  'row-spacing': 'editor.rowGap',
  'transition-spacing': 'editor.cropGap',
  'plant-spacing': 'editor.plantGap',
} as const satisfies Record<PatternWarning['kind'], TranslationKey>;

type Props = { pattern: RowPattern; warnings: readonly PatternWarning[] };

/**
 * The gaps of a mixed pattern that are narrower than recommended, each once. Where whole rows
 * alternate, a row gap is the one between rows of the same crop, and names that crop.
 */
export function PatternGapWarnings({ pattern, warnings }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const components = patternComponents(pattern);
  const label = (warning: PatternWarning) => {
    const ownRows = pattern.kind === 'alternating' && warning.kind === 'row-spacing';
    const crop = ownRows ? components.find(({ id }) => id === warning.componentIds[0])?.crop : undefined;
    return crop ? t('editor.cropRowGap', { crop: display.entry(cropEntryName(crop)) }) : t(GAP_LABELS[warning.kind]);
  };
  const texts = warnings.map((warning) =>
    t('editor.gapWarning', { kind: label(warning), actual: warning.actualCm, recommended: warning.recommendedCm }),
  );
  return [...new Set(texts)].map((text) => (
    <ErrorText key={text} role="status">
      {text}
    </ErrorText>
  ));
}
