import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

import { useCropChoices } from '@/features/catalogue/plants/hooks/useCropChoices';
import type { CropPickerProps } from '@/features/catalogue/plants/types/cropPicker';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText } from '@/shared/ui/classNames';
import { useScopedId } from '@/shared/ui/FieldScope';
import { StatusText } from '@/shared/ui/StatusText';
import { TextField } from '@/shared/ui/TextField';
import { usePressEnd } from '@/shared/ui/usePressEnd';

/**
 * The crop field on a computer. Pressing it, an arrow key or typing opens the list under it; the
 * arrows go through the list, Enter chooses, and Escape or leaving the field closes it and brings
 * back what was planted.
 */
export function CropComboBox({ id, catalogue, shown, chosenCrop, error, onPick }: CropPickerProps) {
  const { t } = useI18n();
  const listId = useScopedId(`${id}-list`);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // What was typed since the list opened; until then the field shows the crop planted.
  const [typed, setTyped] = useState<string>();
  const [active, setActive] = useState('');
  const press = usePressEnd(open);
  const query = typed ?? '';
  const choices = useCropChoices(catalogue, open, query);
  // While something is typed Enter takes the first match, unless the arrows went elsewhere.
  const found = choices.findIndex((choice) => choice.key === active);
  const activeIndex = found < 0 && query.trim() ? Math.min(0, choices.length - 1) : found;

  function expand() {
    if (open) return;
    setOpen(true);
    setActive(chosenCrop);
    input.current?.select();
  }
  function collapse() {
    setOpen(false);
    setTyped(undefined);
  }
  function pick(key: string) {
    onPick(key);
    collapse();
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      if (!open) return expand();
      const next = activeIndex < 0 && step < 0 ? choices.length - 1 : activeIndex + step;
      const choice = choices[Math.max(0, Math.min(choices.length - 1, next))];
      if (choice) setActive(choice.key);
    } else if (open && event.key === 'Enter') {
      event.preventDefault();
      const choice = choices[activeIndex];
      if (choice) pick(choice.key);
    } else if (open && event.key === 'Escape') {
      // The panel or the sheet the field is in would take it as its own.
      event.preventDefault();
      event.stopPropagation();
      collapse();
    }
  }

  const optionId = (index: number) => `${listId}-${index}`;
  return (
    <div className="space-y-2">
      <TextField
        ref={input}
        id={id}
        label={t('planting.cropOrCultivar')}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open && choices.length ? listId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        placeholder={t('catalogue.choosePlant')}
        value={typed ?? shown}
        error={error}
        onClick={expand}
        onChange={(event) => {
          setOpen(true);
          setTyped(event.target.value);
          setActive('');
        }}
        onKeyDown={onKeyDown}
        onFocus={press.cancel}
        // The list goes once the press that left the field is over, or it would move what is pressed.
        onBlur={() => press.afterPress(collapse)}
      />
      {choices.length > 0 && (
        <ul
          ref={showInPanel}
          id={listId}
          role="listbox"
          aria-label={t('planting.cropOrCultivar')}
          className="max-h-72 overflow-y-auto rounded-lg border border-stone-300 dark:border-stone-700"
          // The field keeps the focus, and its keys, while the list is pressed or scrolled.
          onMouseDown={(event) => event.preventDefault()}
        >
          {choices.map((choice, index) => (
            <li
              key={choice.key}
              ref={index === activeIndex ? showInPanel : undefined}
              id={optionId(index)}
              role="option"
              aria-selected={index === activeIndex}
              className="flex min-h-11 cursor-pointer items-baseline justify-between gap-3 px-3 py-2.5 text-sm hover:bg-stone-100 aria-selected:bg-green-50 aria-selected:text-green-900 dark:hover:bg-stone-800 dark:aria-selected:bg-green-950 dark:aria-selected:text-green-200"
              onClick={() => pick(choice.key)}
            >
              <span className="min-w-0 break-words">{choice.label}</span>
              <span className={`shrink-0 text-xs ${mutedText}`}>{choice.family}</span>
            </li>
          ))}
        </ul>
      )}
      <StatusText>{open && query.trim() && !choices.length && t('catalogue.noMatches')}</StatusText>
    </div>
  );
}

// The list and its row in turn come into view in the panel that scrolls.
function showInPanel(element: HTMLElement | null) {
  element?.scrollIntoView?.({ block: 'nearest' });
}
