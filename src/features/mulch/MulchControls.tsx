import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { SelectField } from '../../shared/ui/SelectField';
import { TextField } from '../../shared/ui/TextField';
import { MAX_MULCH_AREAS } from './mulchPlan';
import type { useMulchDraft } from './useMulchDraft';
import { MulchLayers } from './MulchLayers';

export function MulchControls({ draft, onFocus }: { draft: ReturnType<typeof useMulchDraft>; onFocus?: () => void }) {
  const { t } = useI18n();
  const { plan, selected } = draft;
  return <div className="space-y-4">
    <p className="text-sm text-stone-600 dark:text-stone-400">{t('legacyMulch.independent')}</p>
    {draft.loading && <p role="status" className="text-sm">{t('legacyMulch.loading')}</p>}
    {draft.error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{draft.error}</p>}
    <Button disabled={draft.loading || !draft.catalogue?.types.some((item) => item.available !== false) || plan.areas.length >= MAX_MULCH_AREAS} onClick={draft.addArea}>{t('legacyMulch.addArea')}</Button>
    {!draft.loading && !draft.catalogue?.types.some((item) => item.available !== false) && <p className="text-sm">{t('legacyMulch.noTypes')}</p>}
    {plan.areas.length > 0 && <SelectField id="mulch-area" label={t('legacyMulch.selectedArea')} value={draft.selectedId ?? ''} onChange={(event) => { draft.setSelectedId(event.target.value); draft.setPreview(null); }}>
      <option value="">{t('legacyMulch.chooseArea')}</option>{plan.areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
    </SelectField>}
    {selected && <>
      {onFocus && <Button variant="secondary" onClick={onFocus}>{t('legacyMulch.openArea')}</Button>}
      <TextField id="mulch-area-name" label={t('legacyMulch.areaName')} required maxLength={100} value={selected.name} onChange={(event) => draft.updateArea(selected.id, { name: event.target.value })} />
      <p className="text-xs text-stone-600 dark:text-stone-400">{t('legacyMulch.previewHelp', { width: selected.widthCm, length: selected.lengthCm })}</p>
      <MulchLayers draft={draft} />
      <Button variant="danger" onClick={draft.removeArea}>{t('legacyMulch.removeArea')}</Button>
    </>}
    <Button variant="secondary" disabled={draft.loading} onClick={draft.retry}>{t('legacyMulch.refresh')}</Button>
    <p className="text-xs text-stone-600 dark:text-stone-400">{t('legacyMulch.planHelp')}</p>
  </div>;
}
