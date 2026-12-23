import { useState } from 'react';

import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import { CatalogueDescription } from '@/features/catalogue/components/CatalogueDescription';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { CatalogueRefresh } from '@/features/catalogue/components/CatalogueRefresh';
import { CatalogueRemovalDialog } from '@/features/catalogue/components/CatalogueRemovalDialog';
import { useDetailFocus } from '@/features/catalogue/hooks/useDetailFocus';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useMulchCatalogue } from '@/features/catalogue/mulch-materials/hooks/useMulchCatalogue';
import type { MulchGroup } from '@/features/catalogue/mulch-materials/types/mulchGroup';
import { mulchGroups, plantTarget, plantTargets } from '@/features/catalogue/mulch-materials/utils/mulchList';
import { PlantDetailContent } from '@/features/catalogue/plants/components/PlantDetailContent';
import type { CatalogueDetail, CatalogueListView } from '@/features/catalogue/types/catalogueView';
import { searchEntries } from '@/features/catalogue/utils/catalogueList';
import { useDetailScroll } from '@/shared/hooks/useDetailScroll';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { MulchGroupSection } from './MulchGroupSection';
import { MulchTypeDetail } from './MulchTypeDetail';

/** The mulch materials: the list by category, a material's form, or a living material's plant page. */
export function MulchCataloguePanel() {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<CatalogueListView<CatalogueDetail<MulchType>>>({ kind: 'list' });
  const [removing, setRemoving] = useState<MulchType | null>(null);
  // What the last save or removal said, worded while the panel draws.
  const [message, setMessage] = useState<TranslationKey | null>(null);
  const { data, isAdmin, error, reload, refresh } = useMulchCatalogue(() => {
    setView({ kind: 'list' });
    setRemoving(null);
    setMessage(null);
  });
  const detailScroll = useDetailScroll(view.kind === 'list' && !!data);
  const detailContainer = useDetailFocus(view.kind === 'editor' ? view.editor.key : undefined);
  function backToList() {
    detailScroll.restore();
    setView({ kind: 'list' });
  }
  function saved(entry: MulchType, readAgain: boolean) {
    setView((current) => ({
      kind: 'editor',
      editor:
        current.kind === 'editor'
          ? { ...current.editor, current: entry }
          : { current: entry, sequence: [], key: entry.id },
    }));
    setMessage(readAgain ? 'catalogue.mulchTypeSaved' : 'catalogue.savedNotReadAgain');
  }
  function edit(item: MulchType, group: MulchGroup) {
    detailScroll.remember();
    setView({
      kind: 'editor',
      editor: { current: item, sequence: group.items.map((entry) => entry.id), key: item.id },
    });
    setMessage(null);
  }
  function openPlant(item: MulchType, group: MulchGroup) {
    const target = plantTarget(item);
    if (!target) return;
    detailScroll.remember();
    setView({ kind: 'plant', page: { target, siblings: plantTargets(group.items) } });
  }
  if (!data) return <CatalogueLoadState loading="catalogue.loadingMulch" error={error} onRetry={reload} />;
  if (view.kind === 'plant')
    return <PlantDetailContent initial={view.page.target} siblings={view.page.siblings} onBack={backToList} />;
  if (view.kind === 'editor' && (isAdmin || view.editor.current))
    return (
      <div ref={detailContainer}>
        <MulchTypeDetail
          catalogue={data}
          detail={view.editor}
          readOnly={!isAdmin}
          onOpen={(detail) => setView({ kind: 'editor', editor: detail })}
          onCancel={backToList}
          onSaved={saved}
        />
      </div>
    );
  const name = (item: MulchType) => display.material(item, { captured: false });
  const matches = searchEntries(data.types, {
    search,
    locale,
    name,
    texts: (item) => [item.name, name(item), display.field('mulch_types', { id: item.id }, 'notes', item.notes)],
  });
  const groups = mulchGroups(data, matches, display);
  return (
    <div className="space-y-4">
      {isAdmin && removing && (
        <CatalogueRemovalDialog
          key={removing.id}
          name={name(removing)}
          onCancel={() => setRemoving(null)}
          kind="mulch_type"
          entry={removing}
          onRemoved={(said) => {
            setRemoving(null);
            setMessage(said);
          }}
        />
      )}
      <CatalogueDescription isAdmin={isAdmin} />
      <TextField
        id="mulch-catalogue-search"
        label={t('catalogue.searchMulch')}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {isAdmin && (
        <Button
          onClick={() => {
            setView({ kind: 'editor', editor: { sequence: [], key: 'new' } });
            setMessage(null);
          }}
        >
          {t('catalogue.addMulchType')}
        </Button>
      )}
      <SuccessText role="status">{message && t(message)}</SuccessText>
      {groups
        .filter((group) => group.items.length > 0 || group.living)
        .map((group) => (
          <MulchGroupSection
            key={group.id}
            group={group}
            categories={data.categories ?? []}
            isAdmin={isAdmin}
            searching={!!search.trim()}
            onEdit={edit}
            onRemove={(item) => {
              setRemoving(item);
              setMessage(null);
            }}
            onOpenPlant={openPlant}
          />
        ))}
      {!matches.length && <Hint size="sm">{search.trim() ? t('catalogue.noMulch') : t('catalogue.noMulchYet')}</Hint>}
      <CatalogueRefresh refresh={refresh} />
    </div>
  );
}
