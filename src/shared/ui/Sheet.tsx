import { useContext, useEffect, useEffectEvent, useId, useRef } from 'react';
import type { CSSProperties, ReactNode, Ref } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useSheetDialog } from '@/shared/hooks/useSheetDialog';
import type { SheetFocus } from '@/shared/hooks/useSheetDialog';
import { useVisualViewport } from '@/shared/hooks/useVisualViewport';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackRegistry } from '@/shared/navigation/pageBackContext';
import { PageBackScope } from '@/shared/navigation/PageBackScope';
import { ScreenNavigationScope } from '@/shared/navigation/ScreenNavigationScope';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';
import { SheetMenuScope } from '@/shared/navigation/SheetMenuScope';
import type { SheetPanel } from '@/shared/navigation/SheetMenuScope';
import { useGuardedClose } from '@/shared/navigation/workspaceNavigationContext';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';

import { BackButton } from './BackButton';
import { PageHeader } from './PageHeader';
import { PageTitle } from './PageTitle';
import { SheetHeader } from './SheetHeader';
import { UndoToast } from './UndoToast';

/** How a sheet shows on a phone. */
export type SheetPhone = {
  /** The sheet fills the screen and gets a page header with a back arrow. */
  full?: boolean;
  /** The label of that back arrow. Close unless given. */
  backLabel?: string;
  /** Called in place of `onClose` when a full sheet is left for another screen. */
  onNavigateAway?: () => void;
  /** Which entry of the menu this sheet is, so that the menu marks it as the current one. */
  currentPanel?: SheetPanel;
};

/** The part of a sheet that scrolls. */
export type SheetBody = {
  ref?: Ref<HTMLDivElement>;
  /** Controls shown above the content. */
  tools?: ReactNode;
};

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /**
   * Whether Escape, a press outside, the close button and the back arrow close it. They do unless
   * this is false. With a form with changes inside, they ask to save, discard or stay first.
   */
  dismissible?: boolean;
  focus?: SheetFocus;
  phone?: SheetPhone;
  body?: SheetBody;
  /**
   * The id of the text that says what the sheet asks. With it the sheet is an alert dialog
   * described by that text: see ConfirmSheet.
   */
  question?: string;
};

export function Sheet({
  title,
  onClose,
  children,
  dismissible = true,
  focus,
  phone: phoneOptions = {},
  body = {},
  question,
}: Props) {
  const { t } = useI18n();
  const titleId = useId();
  const viewport = useVisualViewport();
  const phone = usePhoneLayout();
  const full = phone && !!phoneOptions.full;
  const parentScreen = useContext(ScreenNavigationScope);
  const renderMenu = useContext(SheetMenuScope);
  const scope = full
    ? {
        canLeave: dismissible && parentScreen?.canLeave !== false,
        leave: () => {
          (phoneOptions.onNavigateAway ?? onClose)();
          parentScreen?.leave();
        },
      }
    : parentScreen;
  const { back, register } = usePageBackRegistry();
  const { dialog, heading, content } = useSheetDialog(body.ref, focus);
  // Every way of closing the sheet but a button of its own content goes through `close`.
  const { close, guarded } = useGuardedClose(dialog, onClose);
  // A drag that starts in the panel and ends outside it sends its click to the backdrop, so the
  // sheet closes only on a press that also started there.
  const pressedBackdrop = useRef(false);
  const screenShown = useContext(ScreenShownScope);
  // The screen the sheet is on was left (by Back, or after the leave prompt): the sheet goes with it,
  // or its modal dialog would stay open inside the hidden screen and hold the page.
  const closeWithScreen = useEffectEvent(onClose);
  useEffect(() => {
    if (!screenShown) closeWithScreen();
  }, [screenShown]);
  // A sheet shown as a page closes with Back, unless a detail inside it has taken Back over.
  const pageBack = back ?? {
    label: phoneOptions.backLabel ?? t('editor.close'),
    onClick: close,
    disabled: !dismissible,
  };
  const viewportStyle: CSSProperties = {
    '--sheet-height': `${viewport.heightPx}px`,
    '--sheet-top': `${viewport.topPx}px`,
  };

  return (
    <ScreenNavigationScope value={scope}>
      <dialog
        ref={dialog}
        role={question ? 'alertdialog' : undefined}
        aria-labelledby={titleId}
        aria-describedby={question}
        style={viewportStyle}
        data-phone-overlay={overlayKind(phone, full)}
        onCancel={(event) => {
          event.preventDefault();
          if (dismissible) close();
        }}
        // Chromium closes the dialog on a second Escape even when the first was cancelled. A sheet
        // that may not be dismissed, or that must ask about a form first, opens again; any other
        // is closed as the screen asks. The event comes a task later, so a dialog opened again
        // meanwhile (React's development double effects close and reopen it) is left as it is.
        onClose={(event) => {
          const element = event.currentTarget;
          if (element.open) return;
          if (!dismissible || guarded()) element.showModal();
          if (dismissible) close();
        }}
        className="fixed top-[var(--sheet-top)] left-0 m-0 h-[var(--sheet-height)] max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-stone-900 backdrop:bg-stone-950/50 dark:text-stone-100"
      >
        <div
          className={`flex h-full items-end justify-center ${phone ? '' : 'sm:items-center sm:p-4'}`}
          onPointerDown={(event) => {
            pressedBackdrop.current = event.target === event.currentTarget;
          }}
          onClick={(event) => {
            if (dismissible && event.target === event.currentTarget && pressedBackdrop.current) close();
          }}
        >
          <section
            className={`flex w-full min-w-0 flex-col overflow-hidden bg-white dark:bg-stone-900 ${frameClass(phone, full)}`}
          >
            {full ? (
              <PageHeader
                back={<BackButton {...pageBack} />}
                actions={
                  <>
                    <ThemeToggle />
                    {renderMenu?.({ currentPanel: phoneOptions.currentPanel, disabled: !scope?.canLeave })}
                  </>
                }
              >
                <PageTitle as="h2" id={titleId} ref={heading} title={title} />
              </PageHeader>
            ) : (
              <SheetHeader
                title={title}
                titleId={titleId}
                headingRef={heading}
                back={back}
                dismissible={dismissible}
                onClose={close}
                phone={phone}
              />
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
                  {body.tools && <div className="mb-4 flex flex-wrap items-center gap-2">{body.tools}</div>}
                  {children}
                </div>
              </PageBackScope>
            </div>
          </section>
        </div>
        <UndoToast />
      </dialog>
    </ScreenNavigationScope>
  );
}

// How the sheet covers a phone screen: all of it, or a panel from the bottom.
function overlayKind(phone: boolean, full: boolean): 'full' | 'compact' | undefined {
  if (!phone) return undefined;
  return full ? 'full' : 'compact';
}

function frameClass(phone: boolean, full: boolean): string {
  if (full)
    return 'h-full pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]';
  return `max-h-[95%] rounded-t-2xl border border-stone-200 shadow-xl dark:border-stone-800 ${phone ? 'max-w-lg' : 'sm:max-w-md sm:rounded-2xl'}`;
}
