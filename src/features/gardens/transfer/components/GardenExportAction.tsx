import { useGardenExport } from '@/features/gardens/transfer/hooks/useGardenExport';
import type { ExportScope } from '@/features/gardens/transfer/hooks/useGardenExport';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { StatusText } from '@/shared/ui/StatusText';

/** Downloads the garden as one file, and says which file it was or why there is none. */
export function GardenExportAction({ garden, onExport }: ExportScope) {
  const { t } = useI18n();
  const { start, pending, failure, exported } = useGardenExport({ garden, onExport });
  const photosLeftOut = exported?.photosLeftOut ?? 0;
  return (
    <>
      <Button variant="secondary" busy={pending} busyLabel={t('gardenTransfer.exporting')} onClick={start}>
        {t('gardenTransfer.export')}
      </Button>
      <StatusText>
        {exported && t('gardenTransfer.exported', { file: exported.file })}
        {photosLeftOut > 0 && ` ${t('gardenTransfer.photosLeftOut', { count: photosLeftOut })}`}
      </StatusText>
      {failure && <ErrorText role="alert">{errorText(failure, t)}</ErrorText>}
    </>
  );
}
