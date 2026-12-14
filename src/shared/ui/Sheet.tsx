import { useContext, useId, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import type { CSSProperties, ReactNode, Ref } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useVisualViewport } from '@/shared/hooks/useVisualViewport';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackRegistry } from '@/shared/navigation/pageBackContext';
import { PageBackScope } from '@/shared/navigation/PageBackScope';
import { ScreenNavigationScope } from '@/shared/navigation/ScreenNavigationScope';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';

import { BackButton } from './BackButton';
import { PageHeader } from './PageHeader';

export type SheetPanel = 'account' | 'help';

type SheetProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Whether Escape, a press outside and the close button close it. They do unless this is false. */
  dismissible?: boolean;
  /** When it changes, the sheet scrolls to its top and the focus moves to its title: a new page of the same sheet. */
  focusKey?: string;
  /** On a phone the sheet fills the screen and gets a page header with a back arrow. */
  phoneFull?: boolean;
  /** The label of that back arrow. Close unless given. */
  phoneBackLabel?: string;
  /** Controls shown above the content. */
  tools?: ReactNode;
  /** The part of the sheet that scrolls. */
  bodyRef?: Ref<HTMLDivElement>;
  /** The id of the element that gets the focus when the sheet closes. Without it, the element that had it before. */
  returnFocusId?: string;
  /** Called in place of `onClose` when a full phone sheet is left for another screen. */
  onNavigateAway?: () => void;
  /** Which entry of the menu this sheet is, so that the menu marks it as the current one. */
  currentPanel?: SheetPanel;
};

export function Sheet({
  title,
  onClose,
  children,
  dismissible = true,
  focusKey,
  phoneFull,
  phoneBackLabel,
  tools,
  bodyRef,
  returnFocusId,
  onNavigateAway,
  currentPanel,
}: SheetProps) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // Read when the sheet closes, so the focus goes where the last render asked.
  const returnTarget = useRef(returnFocusId);
  useLayoutEffect(() => {
    returnTarget.current = returnFocusId;
  });
  const titleId = useId();
  const viewport = useVisualViewport();
  const phone = usePhoneLayout();
  const full = phone && phoneFull;
  const parentScreen = useContext(ScreenNavigationScope);
  const scope = full
    ? {
        canLeave: dismissible && parentScreen?.canLeave !== false,
        leave: () => {
          (onNavigateAway ?? onClose)();
          parentScreen?.leave();
        },
      }
    : parentScreen;
  const { back, register } = usePageBackRegistry();
  useImperativeHandle(bodyRef, () => content.current!, []);
  useLayoutEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = ref.current!;
    dialog.showModal();
    heading.current?.focus();
    return () => {
      dialog.close();
      const target = returnTarget.current ? document.getElementById(returnTarget.current) : previous;
      const focus = target?.isConnected && !target.closest('[hidden],[inert]') ? target : previous;
      if (focus?.isConnected && !focus.closest('[hidden],[inert]')) focus.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    if (focusKey === undefined) return;
    if (content.current) content.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [focusKey]);

  const viewportStyle = {
    '--sheet-height': `${viewport.heightPx}px`,
    '--sheet-top': `${viewport.topPx}px`,
  } as CSSProperties;

  return (
    <ScreenNavigationScope value={scope}>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        style={viewportStyle}
        data-phone-overlay={phone ? (full ? 'full' : 'compact') : undefined}
        onCancel={(event) => {
          event.preventDefault();
          if (dismissible) onClose();
        }}
        className="fixed top-[var(--sheet-top)] left-0 m-0 h-[var(--sheet-height)] max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-stone-900 backdrop:bg-stone-950/50 dark:text-stone-100"
      >
        <div
          className={`flex h-full items-end justify-center ${phone ? '' : 'sm:items-center sm:p-4'}`}
          onClick={(event) => {
            if (dismissible && event.target === event.currentTarget) onClose();
          }}
        >
          <section
            className={`flex w-full min-w-0 flex-col overflow-hidden bg-white dark:bg-stone-900 ${
              full
                ? 'h-full pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]'
                : `max-h-[95%] rounded-t-2xl border border-stone-200 shadow-xl dark:border-stone-800 ${phone ? 'max-w-lg' : 'sm:max-w-md sm:rounded-2xl'}`
            }`}
          >
            {full ? (
              <PageHeader
                title={title}
                headingAs="h2"
                headingId={titleId}
                headingRef={heading}
                back={back ?? { label: phoneBackLabel ?? t('editor.close'), onClick: onClose, disabled: !dismissible }}
                actions={
                  <>
                    <ThemeToggle />
                    <WorkspaceNav currentPanel={currentPanel} disabled={!scope?.canLeave} />
                  </>
                }
              />
            ) : (
              <header
                data-dialog-header
                data-phone-top-row={phone || undefined}
                className={`${phone ? 'phone-top-row grid-cols-[44px_minmax(0,1fr)_44px]' : 'min-h-18 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] gap-3 px-4 py-2'} grid shrink-0 items-center border-b border-stone-200 dark:border-stone-800`}
              >
                <div className="col-start-1 row-start-1 shrink-0">{back ? <BackButton {...back} /> : null}</div>
                <h2
                  ref={heading}
                  id={titleId}
                  tabIndex={-1}
                  title={title}
                  className={`col-start-2 row-start-1 min-w-0 flex-1 text-center leading-6 font-semibold text-stone-900 focus:outline-none dark:text-stone-100 ${phone ? 'truncate text-lg' : 'text-base break-words'}`}
                >
                  {title}
                </h2>
                <button
                  type="button"
                  aria-label={t('editor.close')}
                  title={t('editor.close')}
                  disabled={!dismissible}
                  onClick={onClose}
                  className="col-start-3 row-start-1 flex h-11 w-full cursor-pointer items-center justify-center rounded-lg text-sm font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 in-data-phone-top-row:h-[44px] dark:hover:bg-stone-800"
                >
                  <svg
                    aria-hidden="true"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="m6 6 12 12M6 18 18 6" />
                  </svg>
                </button>
              </header>
            )}
            <div
              ref={content}
              data-page-scroll={full || undefined}
              className={`min-h-0 overflow-y-auto overscroll-contain ${
                full
                  ? 'phone-page-scroll flex-1'
                  : 'pt-4 pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]'
              }`}
            >
              <PageBackScope register={register}>
                <div className={full ? 'phone-content' : 'contents'}>
                  {tools && <div className="mb-4 flex flex-wrap items-center gap-2">{tools}</div>}
                  {children}
                </div>
              </PageBackScope>
            </div>
          </section>
        </div>
      </dialog>
    </ScreenNavigationScope>
  );
}
