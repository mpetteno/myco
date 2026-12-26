import type { ListQuery } from '@/features/catalogue/hooks/catalogueBrowsingContext';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

type Props = {
  /** The id of the search field; the filter's is made from it. */
  id: string;
  searchLabel: string;
  /** What the filter is called: Family for the crops, Crop for the cultivars. */
  filterLabel: string;
  /** The first choice, which narrows nothing. */
  allLabel: string;
  /** The entries to narrow by, in the order shown. */
  choices: readonly { id: string; name: string }[];
  query: ListQuery;
  onChange: (change: Partial<ListQuery>) => void;
};

/** The search of a list and, beside it, the entry its rows must belong to: both narrow the list together. */
export function CatalogueListFilter({ id, searchLabel, filterLabel, allLabel, choices, query, onChange }: Props) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField
        id={id}
        label={searchLabel}
        type="search"
        value={query.search}
        onChange={(event) => onChange({ search: event.target.value })}
      />
      <SelectField
        id={`${id}-filter`}
        label={filterLabel}
        // An entry that is gone narrows nothing, and the field says so.
        value={choices.some((choice) => choice.id === query.parentId) ? query.parentId : ''}
        onChange={(event) => onChange({ parentId: event.target.value })}
      >
        <option value="">{allLabel}</option>
        {choices.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.name}
          </option>
        ))}
      </SelectField>
    </div>
  );
}
