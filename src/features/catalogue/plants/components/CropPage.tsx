import { useState } from 'react';

import { useCropChoices } from '@/features/catalogue/plants/hooks/useCropChoices';
import type { CropPickerProps } from '@/features/catalogue/plants/types/cropPicker';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ListRow } from '@/shared/ui/ListRow';
import { Sheet } from '@/shared/ui/Sheet';
import { StatusText } from '@/shared/ui/StatusText';
import { TextField } from '@/shared/ui/TextField';

/**
 * The crop field on a phone. Pressing it opens a page with the search and the list, which fills the
 * screen: the keyboard comes only once the search is pressed.
 */
export function CropPage({ id, catalogue, shown, chosen, chosenCrop, error, onPick }: CropPickerProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const choices = useCropChoices(catalogue, open, query);
  // Before a search the list has no cultivars, so the planted one is marked by its crop.
  const current = query.trim() ? chosen : chosenCrop;
  function close() {
    setOpen(false);
    setQuery('');
  }
  return (
    <>
      <TextField
        id={id}
        label={t('planting.cropOrCultivar')}
        role="combobox"
        aria-haspopup="dialog"
        aria-expanded={open}
        readOnly
        placeholder={t('catalogue.choosePlant')}
        value={shown}
        error={error}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (!['Enter', ' ', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          setOpen(true);
        }}
      />
      {open && (
        <Sheet full title={t('planting.cropOrCultivar')} onClose={close}>
          <div className="space-y-4">
            <TextField
              id={`${id}-search`}
              label={t('planting.searchCropsCultivars')}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              // The page is inside the form of the area: Enter only puts the keyboard away.
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                event.currentTarget.blur();
              }}
            />
            <StatusText>{query.trim() && !choices.length && t('catalogue.noMatches')}</StatusText>
            <ul className="space-y-2">
              {choices.map((choice) => (
                <li key={choice.key}>
                  <ListRow
                    title={choice.label}
                    detail={choice.family}
                    aria-current={choice.key === current || undefined}
                    onClick={() => {
                      onPick(choice.key);
                      close();
                    }}
                  />
                </li>
              ))}
            </ul>
          </div>
        </Sheet>
      )}
    </>
  );
}
