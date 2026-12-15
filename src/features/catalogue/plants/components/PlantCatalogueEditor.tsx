import type { Catalogue, CompanionRule, PlantDetails, PlantFamily, PlantType } from '@/domain/catalogue/catalogue';
import { saveFamily, savePlant, saveRule } from '@/features/catalogue/api/catalogueRepository';
import type { CatalogueSection, CatalogueSelection } from '@/features/catalogue/components/CatalogueEntries';

import { CompanionRuleForm } from './CompanionRuleForm';
import { PlantEntryForm } from './PlantEntryForm';

type Props = {
  section: CatalogueSection;
  data: Catalogue;
  current?: CatalogueSelection;
  onCancel: () => void;
  onSaved: (key: 'families' | 'plants' | 'rules', entry: CatalogueSelection) => void;
};

export function PlantCatalogueEditor({ section, data, current, onCancel, onSaved }: Props) {
  if (section === 'companions')
    return (
      <CompanionRuleForm
        readOnly={!data.isAdmin}
        catalogue={data}
        current={current as CompanionRule | undefined}
        onCancel={onCancel}
        onSave={async (details) => onSaved('rules', await saveRule(details, current as CompanionRule | undefined))}
      />
    );
  return (
    <PlantEntryForm
      readOnly={!data.isAdmin}
      kind={section === 'families' ? 'family' : 'plant'}
      families={data.families}
      current={current as PlantFamily | PlantType | undefined}
      onCancel={onCancel}
      onSave={async (details) =>
        section === 'families'
          ? onSaved('families', await saveFamily(details, current as PlantFamily | undefined))
          : onSaved('plants', await savePlant(details as PlantDetails, current as PlantType | undefined))
      }
    />
  );
}
