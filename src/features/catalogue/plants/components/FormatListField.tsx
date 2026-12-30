import { useState } from 'react';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { hasFormat, MAX_FORMATS, usedFormats, withFormatAdded } from '@/domain/catalogue/formats';
import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';
import { inTextOrder } from '@/shared/i18n/textOrder';
import { Button } from '@/shared/ui/Button';
import { dangerText } from '@/shared/ui/classNames';
import { useScopedId } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { IconButton } from '@/shared/ui/IconButton';
import { TextField } from '@/shared/ui/TextField';

type Props = {
  id: string;
  label: string;
  /** The formats listed, in the order they were added. */
  value: readonly string[];
  /** The catalogue whose formats are offered while typing. */
  catalogue: PlantCatalogue;
  /** What an empty list takes: a cultivar's, its crop's formats. */
  inherited?: readonly string[];
  disabled: boolean;
  onChange: (formats: readonly string[]) => void;
};

/**
 * The formats of a crop or a cultivar: each with a button that removes it, and a box that adds
 * one. The box offers the formats the catalogue already uses, and takes what is typed in it when
 * Enter is pressed or the box is left, so a save does not lose it.
 */
export function FormatListField({ id, label, value, catalogue, inherited = [], disabled, onChange }: Props) {
  const { t, locale } = useI18n();
  const scopedId = useScopedId(id);
  const [typed, setTyped] = useState('');
  const offered = inTextOrder(
    usedFormats(catalogue).filter((format) => !hasFormat(value, format)),
    (format) => format,
    locale,
  );
  const full = value.length >= MAX_FORMATS;
  function add() {
    if (!typed.trim()) return;
    onChange(withFormatAdded(value, typed));
    setTyped('');
  }
  return (
    <div className="space-y-2 sm:col-span-2">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            id={id}
            label={label}
            value={typed}
            list={`${scopedId}-offered`}
            maxLength={MAX_NAME_LENGTH}
            disabled={disabled || full}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={add}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              // Enter adds the format; it does not send the form.
              event.preventDefault();
              add();
            }}
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          width="auto"
          disabled={disabled || full || !typed.trim()}
          onClick={add}
        >
          {t('catalogue.addFormat')}
        </Button>
      </div>
      <datalist id={`${scopedId}-offered`}>
        {offered.map((format) => (
          <option key={format} value={format} />
        ))}
      </datalist>
      {value.length > 0 && (
        <ul aria-label={label} className="flex flex-wrap gap-2">
          {value.map((format) => (
            <li
              key={format}
              className="flex items-center gap-1 rounded-lg border border-stone-300 pl-3 text-sm dark:border-stone-700"
            >
              <span className="min-w-0 break-words">{format}</span>
              <IconButton
                label={t('catalogue.removeNamed', { name: format })}
                disabled={disabled}
                onClick={() => onChange(value.filter((item) => item !== format))}
              >
                <span className={dangerText}>×</span>
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {value.length === 0 && inherited.length > 0 && (
        <Hint>
          {t('catalogue.inherited')}: {formatList(inherited, locale)}
        </Hint>
      )}
      {full && <Hint>{t('catalogue.formatsFull', { count: MAX_FORMATS })}</Hint>}
    </div>
  );
}
