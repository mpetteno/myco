import { faintText, mutedText } from './classNames';
import { Hint } from './Hint';
import { keyedByText } from './listKeys';

/** One value of a list, in words. */
export type LabelledValue = {
  /** Names the value. */
  readonly label: string;
  /** Empty when there is none: the value is left out. */
  readonly value: string;
  /** Where the value comes from, or what else to know of it, in a word. */
  readonly note?: string;
  /** Takes the full width: a note, or another long text. */
  readonly wide?: boolean;
};

type Props = {
  readonly values: readonly LabelledValue[];
  /** What the list says when it has no value at all. */
  readonly empty?: string;
};

/** What is recorded, as text for a person who may only read it: each value under its label, those without one left out. */
export function ValueList({ values, empty }: Props) {
  const shown = values.filter(({ value }) => value !== '');
  if (!shown.length) return empty ? <Hint size="sm">{empty}</Hint> : null;
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {keyedByText(shown, (item) => item.label).map(({ key, item: { label, value, note, wide } }) => (
        <div key={key} className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`.trimEnd()}>
          <dt className={`text-sm ${mutedText}`}>{label}</dt>
          <dd className="break-words whitespace-pre-wrap">
            {value}
            {note && <span className={faintText}> {note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
