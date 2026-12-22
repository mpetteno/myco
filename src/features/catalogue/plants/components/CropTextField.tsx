import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import { TextField } from '@/shared/ui/TextField';

// What every kind of crop field takes: its id, label and value, and whether it is required or off.
type CropFieldValues = { id: string; label: string; value: string; required?: boolean; disabled: boolean };

type Props = {
  field: CropFieldValues;
  /** The saved text the field translates, for the language panel beside it. */
  language: CatalogueLanguageTarget;
  /** Notes take several lines and the full width. */
  multiline: boolean;
  showPreview: boolean;
  placeholder: string;
  /** The length limit of a one-line field. */
  maxLength: number;
  onChange: (value: string) => void;
};

export function CropTextField({ field, language, multiline, showPreview, placeholder, maxLength, onChange }: Props) {
  if (multiline)
    return (
      <CatalogueLanguageField target={language} className="sm:col-span-2" showPreview={showPreview}>
        <label htmlFor={field.id} className="block space-y-2 text-sm font-medium sm:col-span-2">
          <span>{field.label}</span>
          <textarea
            {...field}
            aria-label={field.label}
            maxLength={MAX_NOTES_LENGTH}
            rows={3}
            placeholder={placeholder}
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base font-normal outline-none focus-visible:ring-2 focus-visible:ring-green-600 dark:border-stone-700 dark:bg-stone-950"
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      </CatalogueLanguageField>
    );
  return (
    <CatalogueLanguageField target={language}>
      <TextField
        {...field}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </CatalogueLanguageField>
  );
}
