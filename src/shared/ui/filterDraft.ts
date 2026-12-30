/*
 * The draft of a phone's filter sheet, one rule for the work calendar, the notes and Actual
 * state: the sheet starts on the filters applied, its changes wait in a draft, and the list
 * follows only once it is applied. With no sheet open, a change applies at once.
 */

/** The filters a list applies and, while the phone's sheet is open, the sheet's draft of them. */
export type FilterDraft<F> = {
  readonly applied: F;
  readonly draft?: F;
};

/** What happens to the filters: the sheet started, a filter changed, Clear, the sheet closed or applied. */
export type FilterDraftEvent<F> =
  | { readonly type: 'started' }
  | { readonly type: 'changed'; readonly change: Partial<F> }
  | { readonly type: 'cleared'; readonly empty: F }
  | { readonly type: 'closed' }
  | { readonly type: 'applied' };

/** The filters after `event`. A sheet applied unchanged keeps the very filters applied. */
export function filterDraft<F>(state: FilterDraft<F>, event: FilterDraftEvent<F>): FilterDraft<F> {
  switch (event.type) {
    case 'started':
      return { applied: state.applied, draft: state.applied };
    case 'changed':
      return state.draft
        ? { applied: state.applied, draft: { ...state.draft, ...event.change } }
        : { applied: { ...state.applied, ...event.change } };
    case 'cleared':
      return { applied: state.applied, draft: event.empty };
    case 'closed':
      return { applied: state.applied };
    case 'applied':
      return state.draft ? { applied: state.draft } : state;
  }
}

/** What the filter fields show: the draft while the sheet is open. */
export const shownFilters = <F>(state: FilterDraft<F>): F => state.draft ?? state.applied;
