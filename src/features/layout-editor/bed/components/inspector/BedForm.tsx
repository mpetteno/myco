import { useState } from 'react';
import type { FormEvent } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { Bed, BedDetails } from '@/domain/layout/bed';
import { dimensionProblem, GRID_SIZE_CM, parseDimensionCm } from '@/domain/layout/garden';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useBedRename } from '@/features/layout-editor/garden/hooks/useBedRename';
import type { BedNaming } from '@/features/layout-editor/garden/types/bedNames';
import { bedNameUnreadTexts, renameTo } from '@/features/layout-editor/garden/utils/bedNaming';
import { errorText } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { messageText } from '@/shared/i18n/i18n';
import type { Message } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useScopedId } from '@/shared/ui/FieldScope';
import { useInvalidFocus } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { followed, roundedSizes, roundedText } from '@/shared/ui/savedSizes';
import type { RoundedSizes } from '@/shared/ui/savedSizes';
import { SideField } from '@/shared/ui/SideField';
import { StatusText } from '@/shared/ui/StatusText';
import { TextField } from '@/shared/ui/TextField';

type BedFormProps = {
  bed?: Bed;
  onSave: (details: BedDetails) => Message | null;
  /** How a recorded bed is renamed, apart from its size; without it, the name is saved with the size. */
  renaming?: BedNaming;
  showHeading?: boolean;
};

// Why the last press saved nothing: the fields to correct, or the reason of the whole bed.
type Refusal = {
  readonly name?: boolean;
  readonly width?: boolean;
  readonly length?: boolean;
  readonly whole?: Message;
};

export function BedForm({ bed, onSave, renaming, showHeading = true }: BedFormProps) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const helpId = useScopedId('bed-help'),
    errorId = useScopedId('bed-error');
  const [name, setName] = useState(bed?.name ?? '');
  const [width, setWidth] = useState(bed ? String(bed.widthCm) : '');
  const [length, setLength] = useState(bed ? String(bed.lengthCm) : '');
  // The bed the fields were last brought to.
  const [shown, setShown] = useState<BedDetails | undefined>(bed);
  // Why the last save was refused, and the sides the last one rounded, worded while the form draws.
  const [refusal, setRefusal] = useState<Refusal>({});
  const [saved, setSaved] = useState<{ bed: BedDetails; rounded: RoundedSizes }>();

  const rename = useBedRename(renaming?.save);
  // Until the recorded garden is read, nobody knows whether the new name goes everywhere or stays in the draft.
  const nameUnread = renaming?.unread;

  // A bed read again or saved elsewhere replaces what the form shows, but for a field still being typed.
  const bedChanged = useChanged([bed?.name, bed?.widthCm, bed?.lengthCm]);
  if (bedChanged && bed) {
    setName(followed(name, shown?.name, bed.name));
    setWidth(followed(width, shown?.widthCm, bed.widthCm));
    setLength(followed(length, shown?.lengthCm, bed.lengthCm));
    setShown(bed);
    setRefusal({});
    // Undo or the drawing resized it since: what the form said is no longer so.
    if (saved && (saved.bed.widthCm !== bed.widthCm || saved.bed.lengthCm !== bed.lengthCm)) setSaved(undefined);
  }

  async function handleSubmit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setSaved(undefined);
    rename.clear();
    const widthCm = parseDimensionCm(width);
    const lengthCm = parseDimensionCm(length);
    const wrongName = !name.trim() || name.trim().length > MAX_NAME_LENGTH;
    if (wrongName || widthCm === null || lengthCm === null) {
      setRefusal({ name: wrongName, width: widthCm === null, length: lengthCm === null });
      refuse();
      return false;
    }
    const renamed = bed && renaming ? renameTo(bed, name) : undefined;
    const details = { name: renamed?.was ?? name.trim(), widthCm, lengthCm };
    const sameSize = widthCm === bed?.widthCm && lengthCm === bed.lengthCm;
    const problem = renamed && sameSize ? null : onSave(details);
    setRefusal(problem ? { whole: problem } : {});
    if (problem) return false;
    setShown(details);
    setSaved({ bed: details, rounded: roundedSizes({ widthCm: width, lengthCm: length }, details) });
    setName(bed ? name.trim() : '');
    setWidth(bed ? String(widthCm) : '');
    setLength(bed ? String(lengthCm) : '');
    return rename.save(renamed);
  }
  const dirty =
    name !== (bed?.name ?? '') ||
    width !== (bed ? String(bed.widthCm) : '') ||
    length !== (bed ? String(bed.lengthCm) : '');
  const leave = useFormLeave({
    dirty,
    pending: rename.pending,
    submit: handleSubmit,
    discard: () => {
      setName(bed?.name ?? '');
      setWidth(bed ? String(bed.widthCm) : '');
      setLength(bed ? String(bed.lengthCm) : '');
      setRefusal({});
    },
  });
  const { form, refuse } = useInvalidFocus(leave);

  return (
    <form ref={form} noValidate onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
      <div className="space-y-1">
        {showHeading && <h3 className="font-semibold">{bed ? t('editor.editBed') : t('editor.addABed')}</h3>}
        <Hint size="sm" className="leading-relaxed" id={helpId}>
          {bed ? t('editor.positionFixed') : ''}
          {t('editor.dimensionsSnap')}
        </Hint>
      </div>
      <TextField
        id="bed-name"
        label={t('editor.name')}
        required
        maxLength={MAX_NAME_LENGTH}
        value={name}
        disabled={!!nameUnread}
        hint={nameUnread && t(bedNameUnreadTexts[nameUnread])}
        error={refusal.name ? t('editor.bedNameInvalid') : undefined}
        onChange={(event) => {
          setName(event.target.value);
          rename.clear();
          setRefusal({ ...refusal, name: false });
        }}
        aria-describedby={errorId}
      />
      <SideField
        id="bed-width"
        side="widthCm"
        gridCm={GRID_SIZE_CM}
        value={width}
        rounded={bed ? undefined : parseDimensionCm}
        error={refusal.width ? t(dimensionProblem(width)) : undefined}
        onValue={(typed) => {
          setWidth(typed);
          setSaved(undefined);
          setRefusal({ ...refusal, width: false });
        }}
        aria-describedby={`${helpId} ${errorId}`}
      />
      <SideField
        id="bed-length"
        side="lengthCm"
        gridCm={GRID_SIZE_CM}
        value={length}
        rounded={bed ? undefined : parseDimensionCm}
        error={refusal.length ? t(dimensionProblem(length)) : undefined}
        onValue={(typed) => {
          setLength(typed);
          setSaved(undefined);
          setRefusal({ ...refusal, length: false });
        }}
        aria-describedby={`${helpId} ${errorId}`}
      />
      <div data-phone-form-actions className="space-y-2">
        <ErrorText id={errorId} role="alert">
          {refusal.whole && messageText(t, refusal.whole, display.entry)}
          {rename.failure && errorText(rename.failure, t)}
        </ErrorText>
        {rename.conflict && (
          <Button
            variant="secondary"
            onClick={() => {
              rename.clear();
              renaming?.onReload();
            }}
          >
            {t('common.reload')}
          </Button>
        )}
        <Button type="submit" busy={rename.pending} busyLabel={t('common.saving')}>
          {bed ? t('editor.saveBed') : t('editor.addBed')}
        </Button>
        <StatusText>{bed && saved && roundedText(saved.rounded, { t, locale })}</StatusText>
      </div>
    </form>
  );
}
