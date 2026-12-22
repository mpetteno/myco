import type { DraftPickerActions, DraftPickerView } from '@/features/drafts/types/draftPicker';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { SelectField } from '@/shared/ui/SelectField';
import { formatInstantDay } from '@/shared/units/days';

type Props = { view: DraftPickerView; busy: boolean; actions: DraftPickerActions };

export function DraftChooser({ view, busy, actions }: Props) {
  const { t, locale } = useI18n();
  const userId = useSignedInUser().id;
  const { closed, author, options, chosen, authorLabel } = view;
  const { onChoose, onSetClosed } = actions;
  return (
    <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
      <SelectField
        id="garden-draft-author"
        label={t('workspace.createdBy')}
        disabled={busy}
        value={author}
        onChange={(event) => view.chooseAuthor(event.target.value)}
      >
        <option value={userId}>{t('workspace.you')}</option>
        <option value="all">{t('workspace.allCreators')}</option>
        {[...view.creators.entries()]
          .filter(([id]) => id !== userId)
          .sort(([, first], [, second]) => first.localeCompare(second, locale))
          .map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
      </SelectField>
      {view.shown.some((draft) => draft.creatorLabelMissing) && (
        <p className={`text-sm ${subduedText}`}>{t('workspace.creatorLabelsMissing')}</p>
      )}
      {options.length ? (
        <SelectField
          id="garden-draft-choice"
          label={t('workspace.draft')}
          disabled={busy}
          value={chosen?.id ?? ''}
          onChange={(event) => view.choose(event.target.value)}
        >
          <option value="" disabled>
            {t('workspace.chooseDraft')}
          </option>
          {options.map((draft) => (
            <option key={draft.id} value={draft.id}>
              {draft.title} · {authorLabel(draft)} · {formatInstantDay(draft.createdAt, locale)}
            </option>
          ))}
        </SelectField>
      ) : (
        <p className="text-sm">{t('workspace.noMatchingDrafts')}</p>
      )}
      {chosen && (
        <p className={`text-sm break-words ${subduedText}`}>
          {t('workspace.createdByName', {
            name: authorLabel(chosen),
            date: formatInstantDay(chosen.createdAt, locale),
          })}
        </p>
      )}
      {closed ? (
        <Button
          type="button"
          disabled={busy || !chosen}
          onClick={() => {
            if (chosen) onSetClosed(chosen, false);
          }}
        >
          {t('workspace.reopenDraft')}
        </Button>
      ) : (
        <Button
          type="button"
          disabled={busy || !chosen}
          onClick={() => {
            if (chosen) onChoose(chosen.id);
          }}
        >
          {t('workspace.returnDraft')}
        </Button>
      )}
    </div>
  );
}
