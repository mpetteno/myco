import type { Composter } from '@/domain/layout/composter';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { NumberField } from '@/shared/ui/NumberField';

const sizeKeys = ['side', 'radius', 'height'] as const;
type SizeKey = (typeof sizeKeys)[number];

type Props = {
  shape: Composter['shape'];
  /** The sizes as typed. */
  sizes: Readonly<Record<SizeKey, string>>;
  /** What is wrong with a size, worded. */
  errorOf: (key: SizeKey) => string | undefined;
  onChange: (size: Partial<Record<SizeKey, string>>) => void;
};

/** The sizes of a composter: the side of a cube, or the radius and the height of a cylinder. */
export function ComposterSizeFields({ shape, sizes, errorOf, onChange }: Props) {
  const { t } = useI18n();
  if (shape === 'cube')
    return (
      <NumberField
        id="composter-side"
        label={t('composter.side')}
        value={sizes.side}
        error={errorOf('side')}
        min={GRID_SIZE_CM}
        step={GRID_SIZE_CM}
        required
        onChange={(event) => onChange({ side: event.target.value })}
      />
    );
  return (
    <>
      <NumberField
        id="composter-radius"
        label={t('composter.radius')}
        value={sizes.radius}
        error={errorOf('radius')}
        min={GRID_SIZE_CM / 2}
        step={GRID_SIZE_CM / 2}
        required
        onChange={(event) => onChange({ radius: event.target.value })}
      />
      <NumberField
        id="composter-height"
        label={t('composter.height')}
        value={sizes.height}
        error={errorOf('height')}
        min={1}
        step={1}
        required
        onChange={(event) => onChange({ height: event.target.value })}
      />
    </>
  );
}
