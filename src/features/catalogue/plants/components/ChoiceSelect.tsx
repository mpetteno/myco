import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  field: { id: string; label: string; value: string; required?: boolean; disabled: boolean };
  choices: readonly { value: string; label: string }[];
  /** The label of the empty first option; none when the field has no empty choice. */
  emptyChoice?: string;
  onChange: (value: string) => void;
};

export function ChoiceSelect({ field, choices, emptyChoice, onChange }: Props) {
  return (
    <SelectField {...field} onChange={(e) => onChange(e.target.value)}>
      {emptyChoice !== undefined && <option value="">{emptyChoice}</option>}
      {choices.map((item) => (
        <option key={item.value} value={item.value}>
          {item.label}
        </option>
      ))}
    </SelectField>
  );
}
