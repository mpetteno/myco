import { useState } from 'react';
import type { ComponentProps } from 'react';

import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { Button } from './Button';
import { fieldBox, plainInput } from './classNames';
import { Field } from './Field';
import { describedBy } from './fieldNotes';
import type { FieldNotes } from './fieldNotes';
import { useScopedId } from './FieldScope';

type DateFieldProps = Omit<ComponentProps<'input'>, 'className' | 'onChange' | 'type' | 'value'> &
  FieldNotes & {
    id: string;
    label: string;
    /** The day in force, as `YYYY-MM-DD`. The field shows it unless a day is being typed. */
    value: string;
    /** Called with each full day typed or picked. A day that is not finished is never passed on. */
    onDay: (day: string) => void;
    /** Adds a Today button beside the field, which calls it. */
    onToday?: () => void;
    /**
     * The label is read out and not written, and the box is one step lower: the field stands in a
     * row, or over what it chooses the day of.
     */
    labelHidden?: boolean;
  };

// What a date control reports for a full day. For a day being typed, or one the month does
// not have, it reports an empty text.
const FULL_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A field for a day that is always set. While a day is typed the field keeps what is typed and
 * the day in force stays; a full day is passed on at once. Left empty or unfinished, the field
 * shows the day in force again.
 */
export function DateField({
  id,
  label,
  value,
  onDay,
  onToday,
  labelHidden,
  hint,
  error,
  onBlur,
  ...props
}: DateFieldProps) {
  const { t } = useI18n();
  id = useScopedId(id);
  // What the control reports while it does not hold a full day.
  const [typed, setTyped] = useState<string>();
  // A day set from outside, by Today or by another control, replaces what was being typed.
  if (useChanged([value])) setTyped(undefined);
  return (
    <Field
      id={id}
      label={label}
      hint={hint}
      error={error}
      labelHidden={labelHidden}
      after={
        onToday && (
          <Button variant="secondary" width="auto" type="button" onClick={onToday}>
            {t('suggestions.today')}
          </Button>
        )
      }
    >
      <input
        {...props}
        {...describedBy(id, { hint, error }, props)}
        id={id}
        type="date"
        value={typed ?? value}
        className={`dark:[color-scheme:dark] ${labelHidden ? plainInput : `min-h-12 w-full px-3 ${fieldBox}`}`}
        onChange={(event) => {
          const text = event.target.value;
          if (!FULL_DAY.test(text)) {
            setTyped(text);
            return;
          }
          setTyped(undefined);
          if (text !== value) onDay(text);
        }}
        onBlur={(event) => {
          setTyped(undefined);
          onBlur?.(event);
        }}
      />
    </Field>
  );
}
