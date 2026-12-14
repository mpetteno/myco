import { MulchCataloguePanel } from '@/features/catalogue/mulch-materials/components/MulchCataloguePanel';
import { PlantCataloguePanel } from '@/features/catalogue/plants/components/PlantCataloguePanel';
import { GroundCataloguePanel } from '@/features/catalogue/products/components/GroundCataloguePanel';
import { ReferenceCataloguePanel } from '@/features/catalogue/reference/components/ReferenceCataloguePanel';
import { SeedMixturePanel } from '@/features/catalogue/seed-mixtures/components/SeedMixturePanel';
import { CatalogueTransferPanel } from '@/features/catalogue/transfer/components/CatalogueTransferPanel';
import type { CatalogueSectionId } from '@/features/catalogue/utils/catalogueSections';

type Props = { userId: string; section: CatalogueSectionId; onImported: () => void };

/** The panel that lists and edits the entries of one catalogue section. */
export function CatalogueSectionPanel({ userId, section, onImported }: Props) {
  if (section === 'families' || section === 'plants') return <PlantCataloguePanel userId={userId} section={section} />;
  if (section === 'seed_mixtures') return <SeedMixturePanel userId={userId} />;
  if (section === 'materials') return <MulchCataloguePanel userId={userId} />;
  if (section === 'products' || section === 'product_categories')
    return <GroundCataloguePanel userId={userId} section={section} />;
  if (section === 'transfer') return <CatalogueTransferPanel onImported={onImported} />;
  return <ReferenceCataloguePanel userId={userId} section={section} />;
}
