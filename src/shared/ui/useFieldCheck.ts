/*
 * The check of a form whose fields say themselves what they take (`required`, `min`, `max`,
 * `step`). The browser still finds what is wrong; the form words it, in the app's language and at
 * each field, and sends the focus to the first. Drawn with `CheckedForm`, which stops the
 * browser's own bubble. A reason goes away as soon as its field is right.
 */

import { useState } from 'react';
import type { RefObject } from 'react';

import type { Message } from '@/shared/i18n/i18n';
import { messageText } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { FieldErrors } from './fieldErrors';
import { useInvalidFocus } from './focusFirstInvalid';
import { isFormControl } from './formControl';
import type { FormControl } from './formControl';

export type FieldCheck = {
  readonly errors: FieldErrors;
  /** Whether every field is right. When one is not, each wrong field says why and the first has the focus. */
  readonly passes: () => boolean;
  /** Drops the reasons of the fields that are right now; for the form's `onChange`. */
  readonly recheck: () => void;
};

// The smallest `min` a person is told as it is: below it the rule is "more than nothing".
const SMALLEST_NAMED_MIN = 0.01;

const limits = ['min', 'max', 'step'] as const;

// An attribute that limits the number a field takes.
type Limit = (typeof limits)[number];

/** Checks the fields of the form `ref` holds. */
export function useFieldCheck(ref: RefObject<HTMLFormElement | null>): FieldCheck {
  const { t } = useI18n();
  const [problems, setProblems] = useState<ReadonlyMap<string, Message>>(new Map());
  const { refuse } = useInvalidFocus(ref);
  function passes(): boolean {
    const found = fieldProblems(ref.current);
    setProblems(found);
    if (found.size) refuse();
    return !found.size;
  }
  function recheck() {
    if (!problems.size) return;
    const found = fieldProblems(ref.current);
    setProblems(new Map([...found].filter(([id]) => problems.has(id))));
  }
  return {
    errors: new Map([...problems].map(([id, problem]) => [id, messageText(t, problem)])),
    passes,
    recheck,
  };
}

// The fields the browser would refuse, by id, each with its reason.
function fieldProblems(form: HTMLFormElement | null): ReadonlyMap<string, Message> {
  const wrong = [...(form?.elements ?? [])]
    .filter(isFormControl)
    .filter((field) => field.willValidate && !field.validity.valid);
  return new Map(wrong.map((field) => [field.id, problemOf(field)]));
}

// Why the browser refuses a field: what cannot be read first, as it counts as empty too.
function problemOf(field: FormControl): Message {
  const { validity } = field;
  const limit = (name: Limit) => Number(field.getAttribute(name));
  if (validity.badInput) return { key: 'common.fieldNumber' };
  if (validity.valueMissing) return { key: field.tagName === 'SELECT' ? 'common.fieldChoose' : 'common.fieldRequired' };
  if (validity.rangeUnderflow) return smallest(limit('min'));
  if (validity.rangeOverflow) return { key: 'common.fieldMax', values: { max: limit('max') } };
  if (validity.stepMismatch && limit('step') !== 1) return { key: 'common.fieldStep', values: { step: limit('step') } };
  return { key: validity.stepMismatch ? 'common.fieldWhole' : 'common.fieldInvalid' };
}

function smallest(min: number): Message {
  return min > 0 && min < SMALLEST_NAMED_MIN
    ? { key: 'common.fieldPositive' }
    : { key: 'common.fieldMin', values: { min } };
}
