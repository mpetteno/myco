import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useFormLeave } from '../../shared/navigation/WorkspaceNavigation';
import { Button } from '../../shared/ui/Button';
import { NumberField } from '../../shared/ui/NumberField';
import { SelectField } from '../../shared/ui/SelectField';
import { TextAreaField } from '../../shared/ui/TextAreaField';
import { TextField } from '../../shared/ui/TextField';
import { Sheet } from '../../shared/ui/Sheet';
import { useGroundCatalogue } from './groundRepository';
import type { useBedEditor } from '../bed-editor/useBedEditor';
import { absoluteFootprint, doseTotal, formatAmount, groundWorkRows, productUnits, validAmount } from './groundWork';
import type { GroundWork, Product, ProductUnit } from './groundWork';
import type { BedBounds } from '../beds/bed';

type Editor = ReturnType<typeof useBedEditor>;
type Edit = { work: GroundWork; kind: GroundWork['type'] };

export function GroundWorkControls({ editor, focused = false }: { editor: Editor; focused?: boolean }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [work, setWork] = useState<GroundWork>();
  const area = focused ? editor.draft.selected : undefined;
  const rows = groundWorkRows(editor.draft.plan, area);
  const needsProducts = rows.some(row => row.type === 'apply_product');
  const catalogue = useGroundCatalogue(editor.userId, open && needsProducts);
  const products = catalogue.data?.products ?? [];
  if (!editor.suggestions.enabled || !rows.length || (focused && !area)) return null;
  const bounds = absoluteFootprint(editor.bed, area);
  function save(nextWork: GroundWork, extra?: GroundWork) {
    const next = rows.map(row => row.id === nextWork.id ? nextWork : row);
    const linked = nextWork.type === 'apply_product' ? next.find(row => row.type === 'prepare_ground' && row.preparationFor === nextWork.id) : undefined;
    const updated = linked ? next.filter(row => row.id !== linked.id) : next;
    editor.setGroundWork(area?.id, extra ? [...updated, { ...extra, id: linked?.id ?? extra.id }] : updated);
    setWork(undefined);
  }
  return <details onToggle={event => setOpen(event.currentTarget.open)} className="space-y-3 border-t border-stone-200 pt-3 dark:border-stone-700">
    <summary className="min-h-11 cursor-pointer py-3 font-semibold">{t('phase.legacyWork')}</summary>
    {catalogue.error && <p role="status">{t('ground.unavailable')} <Button type="button" variant="secondary" onClick={catalogue.retry}>{t('suggestions.retry')}</Button></p>}
    {rows.map(row => <article className="space-y-2 rounded-lg border border-stone-200 p-3 text-sm dark:border-stone-700" key={row.id}>
      <h4 className="font-medium">{row.title}</h4>
      {row.type === 'apply_product' && <p>{t('ground.total', { amount: formatAmount(doseTotal(row.dose, bounds), row.dose.unit, locale) })}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled={row.type === 'apply_product' && !catalogue.data} onClick={() => setWork(row)}>{t('catalogue.edit')}</Button>
        <Button type="button" variant="danger" onClick={() => editor.setGroundWork(area?.id, rows.filter(item => item.id !== row.id))}>{t('catalogue.remove')}</Button>
      </div>
    </article>)}
    {work && <GroundWorkForm key={work.id} edit={{ work, kind: work.type }} bounds={bounds} products={products} existing={rows} onClose={() => setWork(undefined)} onSave={save} />}
  </details>;
}

function GroundWorkForm({ edit, bounds, products, existing, onClose, onSave }: {
  edit: Edit; bounds: BedBounds; products: Product[]; existing: GroundWork[]; onClose: () => void; onSave: (work: GroundWork, extra?: GroundWork) => void;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { work } = edit;
  const application = edit.kind === 'apply_product';
  const previous = work?.type === 'apply_product' ? work : undefined;
  const parts = products.filter(product => !product.archived || product.id === previous?.productId);
  const [productId, setProduct] = useState(previous?.productId ?? (parts.length === 1 ? parts[0].id : ''));
  const selected = parts.find(product => product.id === productId);
  const [title, setTitle] = useState(work.title);
  const [notes, setNotes] = useState(work.notes);
  const [amount, setAmount] = useState(() => String(previous?.dose.amount ?? selected?.rate_amount ?? ''));
  const [unit, setUnit] = useState<ProductUnit>(previous?.dose.unit ?? selected?.rate_unit ?? 'g');
  const [basis, setBasis] = useState(previous?.dose.basis ?? (selected?.rate_amount != null ? 'area' : 'fixed'));
  const linked = work && existing.find(item => item.type === 'prepare_ground' && item.preparationFor === work.id);
  const [prep, setPrep] = useState<'none' | 'checklist' | 'separate'>(linked ? 'separate' : previous?.preparation ? 'checklist' : 'none');
  const [preparation, setPreparation] = useState(previous?.preparation ?? linked?.notes ?? '');
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState(false);
  const form = useFormLeave(dirty, false, submit, onClose);

  function chooseProduct(id: string) {
    const next = parts.find(product => product.id === id);
    setProduct(id);
    setAmount(next?.rate_amount != null ? String(next.rate_amount) : '');
    if (next?.rate_unit) { setUnit(next.rate_unit); setBasis('area'); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dose = { amount: Number(amount), unit, basis };
    const name = title.trim() || selected?.name;
    if (!name || (application && (!selected || (selected.archived && !previous) || !validAmount(dose.amount) || !validAmount(doseTotal(dose, bounds))))) {
      setError(true); return false;
    }
    const reason = work.reason;
    const common = { id: work.id, title: name, notes: notes.trim(), ...(reason && { reason }), reviewedBounds: bounds };
    if (application && selected) {
      onSave({ ...common, type: 'apply_product', productId: selected.id, dose,
        ...(prep === 'checklist' && preparation.trim() && { preparation: preparation.trim() }) },
        prep === 'separate' && preparation.trim() ? { ...common, id: crypto.randomUUID(), type: 'prepare_ground',
          title: `${t('ground.preparation')} · ${name}`.slice(0, 120), notes: preparation.trim(), preparationFor: common.id } : undefined);
    } else {
      onSave({ ...common, type: 'prepare_ground', ...(work?.type === 'prepare_ground' && work.preparationFor && { preparationFor: work.preparationFor }) });
    }
    return true;
  }
  return <Sheet title={t(application ? 'timeline.apply_product' : 'timeline.prepare_ground')} onClose={onClose}>
    <form ref={form} onSubmit={submit} className="space-y-3" onChange={() => setDirty(true)}>
      {error && <p role="alert" className="text-red-700 dark:text-red-400">{t('ground.invalid')}</p>}
      {application && <SelectField id="ground-application-product" label={t('ground.product')} required value={productId} onChange={e => chooseProduct(e.target.value)}>
        <option value="">{t('ground.none')}</option>{parts.map(product =>
          <option key={product.id} value={product.id}>{display.name('products', product)}{product.archived ? ` · ${t('ground.archived')}` : ''}</option>)}
      </SelectField>}
      <TextField id="ground-work-title" label={t('timeline.title')} value={title} maxLength={120} required={!application} onChange={e => setTitle(e.target.value)} />
      {application && <>
        <SelectField id="ground-application-basis" label={t('ground.rate')} value={basis} onChange={e => setBasis(e.target.value === 'area' ? 'area' : 'fixed')}>
          <option value="fixed">{t('ground.fixed')}</option><option value="area">{t('ground.area')}</option>
        </SelectField>
        <div className="grid grid-cols-2 gap-3">
          <NumberField id="ground-application-amount" label={t('ground.amount')} unit="" required step="any" min={Number.MIN_VALUE} value={amount} onChange={e => setAmount(e.target.value)} />
          <SelectField id="ground-application-unit" label={t('ground.unit')} value={unit} onChange={e => setUnit(e.target.value as ProductUnit)}>
            {productUnits.map(unit => <option key={unit}>{unit}</option>)}
          </SelectField>
        </div>
        {validAmount(Number(amount)) && <p>{t('ground.total', { amount: formatAmount(doseTotal({ amount: Number(amount), unit, basis }, bounds), unit, locale) })}</p>}
        <SelectField id="ground-application-prep" label={t('ground.preparation')} value={prep} onChange={e => setPrep(e.target.value as typeof prep)}>
          <option value="none">{t('ground.none')}</option><option value="checklist">{t('ground.addChecklistPrep')}</option>
          <option value="separate">{t('ground.addSeparatePrep')}</option>
        </SelectField>
        {prep !== 'none' && <TextAreaField id="ground-prep-instructions" label={t('ground.prepInstructions')} required maxLength={2000}
          value={preparation} onChange={e => setPreparation(e.target.value)} />}
      </>}
      <TextAreaField id="ground-work-notes" label={t('timeline.notes')} maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} />
      <Button type="submit">{t('catalogue.save')}</Button>
    </form>
  </Sheet>;
}
