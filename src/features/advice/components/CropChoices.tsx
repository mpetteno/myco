import type { IdeaGroups } from '@/domain/advice/ideaGroups';
import type { ChoosingIdeas } from '@/features/advice/types/choosingIdeas';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { IdeaGroup } from './IdeaGroup';

export function CropChoices({ groups, choosing }: { groups: IdeaGroups; choosing: ChoosingIdeas }) {
  const { t } = useI18n();
  const { recommended, toTry, fine, avoid, manure } = groups;
  const none = ![recommended, toTry, fine, avoid, manure].some((ideas) => ideas.length);
  return (
    <div className="space-y-3">
      <h4 className="font-semibold">
        {t(choosing.mixed ? 'suggestions.componentCandidates' : 'suggestions.candidates')}
      </h4>
      {none && <p>{t('suggestions.empty')}</p>}
      <IdeaGroup title={t('suggestions.recommended')} ideas={recommended} choosing={choosing} />
      <IdeaGroup title={t('suggestions.toTry')} ideas={toTry} choosing={choosing} />
      {/* Open when nothing is put forward above it. */}
      <IdeaGroup
        title={t('suggestions.fine')}
        ideas={fine}
        folded={recommended.length + toTry.length > 0}
        choosing={choosing}
      />
      <IdeaGroup title={t('suggestions.avoid')} ideas={avoid} folded choosing={choosing} />
      <IdeaGroup title={t('suggestions.greenManure')} ideas={manure} choosing={choosing} />
    </div>
  );
}
