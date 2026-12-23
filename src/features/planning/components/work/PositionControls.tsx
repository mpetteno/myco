import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  /** Set when positions can be picked. */
  editing?: { onSelectAll: () => void; onClear: () => void };
  page: number;
  pages: number;
  onPage: (page: number) => void;
};

/** Select all and clear, and the paging of a long list of positions. */
export function PositionControls({ editing, page, pages, onPage }: Props) {
  const { t } = useI18n();
  if (!editing && pages <= 1) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {editing && (
        <>
          <Button type="button" variant="secondary" width="auto" onClick={editing.onSelectAll}>
            {t('planning.selectAllPositions')}
          </Button>
          <Button type="button" variant="secondary" width="auto" onClick={editing.onClear}>
            {t('planning.clearPositions')}
          </Button>
        </>
      )}
      {pages > 1 && (
        <>
          <Button type="button" variant="secondary" width="auto" disabled={!page} onClick={() => onPage(page - 1)}>
            {t('planning.previousPositions')}
          </Button>
          <span>{t('planning.positionPage', { page: page + 1, total: pages })}</span>
          <Button
            type="button"
            variant="secondary"
            width="auto"
            disabled={page + 1 === pages}
            onClick={() => onPage(page + 1)}
          >
            {t('planning.nextPositions')}
          </Button>
        </>
      )}
    </div>
  );
}
