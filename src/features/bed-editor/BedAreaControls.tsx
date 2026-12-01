import {useCatalogueText} from '../catalogue-localization/CatalogueTranslationsProvider';
import {useI18n} from '../../shared/i18n/I18nProvider';
import {Button} from '../../shared/ui/Button';
import {SelectField} from '../../shared/ui/SelectField';
import type {useBedEditor} from './useBedEditor';
import {MAX_AREAS} from '../area-editor/areaPlan';

export function BedAreaControls({editor, actionsOnly = false, onCopyArea, onPasteArea}: {
    editor: ReturnType<typeof useBedEditor>;
    actionsOnly?: boolean;
    onCopyArea?: () => void;
    onPasteArea?: () => void
}) {
    const {t} = useI18n();
    const display = useCatalogueText();
    const {draft} = editor;
    return <div className="space-y-3">
        {!actionsOnly && (draft.plan.areas.length ?
            <SelectField id="planting-selected-area" label={t('editor.selectedArea')} value={draft.selectedId ?? ''}
                         onChange={(event) => draft.setSelectedId(event.target.value || null)}>
                <option value="">{t('editor.chooseArea')}</option>
                {draft.plan.areas.map((area, index) => <option key={area.id}
                                                               value={area.id}>{index + 1}. {display.area(area, t)}</option>)}
            </SelectField> : <p className="text-sm">{t('editor.emptyAreas')}</p>)}
        {actionsOnly && <>
            <details className="space-y-3">
                <summary
                    className="min-h-11 cursor-pointer py-3 text-sm font-medium">{t('editor.areaActions')}</summary>
                {draft.selected?.kind === 'rows' && 'pattern' in draft.selected && draft.selected.pattern.kind !== 'single' &&
                    <p className="text-xs text-stone-600 dark:text-stone-400">{t('editor.splitHelp')}</p>}
                <Button variant="secondary" disabled={!onCopyArea} onClick={onCopyArea}>{t('editor.copyArea')}</Button>
                <Button variant="secondary" disabled={!onPasteArea || draft.plan.areas.length >= MAX_AREAS}
                        onClick={onPasteArea}>{t('editor.pasteArea')}</Button>
                <Button variant="secondary" disabled={!draft.selected || draft.plan.areas.length >= MAX_AREAS}
                        onClick={draft.splitSelected}>{t('editor.splitArea')}</Button>
                <Button variant="danger" disabled={!draft.selected}
                        onClick={draft.removeSelected}>{t('editor.removeArea')}</Button>
            </details>
        </>}
    </div>;
}
