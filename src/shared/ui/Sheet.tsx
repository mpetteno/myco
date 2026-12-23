import { useContext, useEffect, useEffectEvent, useId, useRef } from 'react';
import type { ComponentProps, CSSProperties, ReactNode } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useSheetDialog } from '@/shared/hooks/useSheetDialog';
import { useVisualViewport } from '@/shared/hooks/useVisualViewport';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useBackStep } from '@/shared/navigation/AddressProvider';
import { backLevels } from '@/shared/navigation/backSteps';
import { usePageBackRegistry } from '@/shared/navigation/pageBackContext';
import { PageBackScope } from '@/shared/navigation/PageBackScope';
import { ScreenNavigationScope } from '@/shared/navigation/ScreenNavigationScope';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';
import { SheetMenuScope } from '@/shared/navigation/SheetMenuScope';
import { useGuardedClose } from '@/shared/navigation/workspaceNavigationContext';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';

import { BackButton } from './BackButton';
import { PageHeader } from './PageHeader';
import { PageTitle } from './PageTitle';
import { SheetHeader } from './SheetHeader';
import { UndoToast } from './UndoToast';

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /**
   * Whether Escape, a press outside, the close button and the back arrow close it. They do unless
   * this is false. With a form with changes inside, they ask to save, discard or stay first.
   */
  dismissible?: boolean;
  /** On a phone the sheet fills the screen as a page, with a back arrow and the workspace menu. */
  full?: boolean;
  /** The label of that back arrow. Close unless given. */
  backLabel?: string;
  /**
   * The page shown, for a sheet with several. When it changes, the sheet scrolls to its top and
   * the focus moves to its title.
   */
  page?: string;
  /** The id of the element that gets the focus when the sheet closes. Without it, the element that had it before. */
  returnFocusId?: string;
} & DialogAttributes;

// The dialog's own attributes that a caller may set. A question sets both: see ConfirmSheet.
type DialogAttributes = Pick<ComponentProps<'dialog'>, 'role' | 'aria-describedby'>;

/**
 * A dialog over the screen: a panel, or on a phone a page when `full`. Controls above its content
 * go in a `SheetTools` placed first inside it.
 */
export function Sheet({
  title,
  onClose,
  children,
  dismissible = true,
  full: fullOnPhone = false,
  backLabel,
  page,
  returnFocusId,
  role,
  'aria-describedby': describedBy,
}: Props) {
  const { t } = useI18n();
  const titleId = useId();
  const viewport = useVisualViewport();
  const phoneLayout = usePhoneLayout();
  const full = phoneLayout && fullOnPhone;
  const parentScreen = useContext(ScreenNavigationScope);
  const renderMenu = useContext(SheetMenuScope);
  const scope = full
    ? {
        canLeave: dismissible && parentScreen?.canLeave !== false,
        leave: () => {
          onClose();
          parentScreen?.leave();
        },
      }
    : parentScreen;
  const { back, register } = usePageBackRegistry();
  const { dialog, heading, content } = useSheetDialog(page, returnFocusId);
  // Every way of closing the sheet but a button of its own content goes through `close`.
  const { close, guarded } = useGuardedClose(dialog, onClose);
  const ownArrow = { onClick: close, disabled: !dismissible };
  useBackStep(backLevels.window, ownArrow);
  useBackStep(backLevels.window, back);
  // Escape, or Android's Back, which Chrome gives to an open dialog and not to the history: on a
  // phone it does what the arrow does, from a detail inside the sheet too.
  const detail = phoneLayout ? back : undefined;
  const dismissal = detail ?? ownArrow;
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
  const pageBack = back ?? { label: backLabel ?? t('common.close'), ...ownArrow };
  const viewportStyle: CSSProperties = {
    '--sheet-height': `${viewport.heightPx}px`,
    '--sheet-top': `${viewport.topPx}px`,
  };

  return (
    <ScreenNavigationScope value={scope}>
      <dialog
        ref={dialog}
        role={role}
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        style={viewportStyle}
        data-phone-overlay={overlayKind(phoneLayout, full)}
        onCancel={(event) => {
          // React also passes on the Escape of a sheet opened from inside this one, which is not for it.
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          if (!dismissal.disabled) dismissal.onClick();
        }}
        // Chromium closes the dialog on a second Escape even when the first was cancelled. A sheet
        // that may not be dismissed, that must ask about a form first or that shows a detail, opens again; any other
        // is closed as the screen asks. The event comes a task later, so a dialog opened again
        // meanwhile (React's development double effects close and reopen it) is left as it is.
        onClose={(event) => {
          const element = event.currentTarget;
          if (element.open) return;
          if (!dismissible || detail || guarded()) element.showModal();
          if (!dismissal.disabled) dismissal.onClick();
        }}
        className={`fixed top-(--sheet-top) left-0 m-0 h-(--sheet-height) max-h-none w-full max-w-none overflow-hidden border-0 p-0 text-stone-900 dark:text-stone-100 ${groundClass(full)}`}
      >
        <div
          className={`flex h-full items-end justify-center ${phoneLayout ? '' : 'sm:items-center sm:p-4'}`}
          onPointerDown={(event) => {
            pressedBackdrop.current = event.target === event.currentTarget;
          }}
          onClick={(event) => {
            if (dismissible && event.target === event.currentTarget && pressedBackdrop.current) close();
          }}
        >
          <section
            className={`flex w-full min-w-0 flex-col overflow-hidden bg-white dark:bg-stone-900 ${frameClass(phoneLayout, full)}`}
          >
            {full ? (
              <PageHeader
                back={<BackButton {...pageBack} />}
                actions={
                  <>
                    <ThemeToggle />
                    {renderMenu?.({ disabled: !scope?.canLeave })}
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
                phoneLayout={phoneLayout}
                question={role === 'alertdialog'}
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
                <div className={full ? 'phone-content' : 'contents'}>{children}</div>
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
function overlayKind(phoneLayout: boolean, full: boolean): 'full' | 'compact' | undefined {
  if (!phoneLayout) return undefined;
  return full ? 'full' : 'compact';
}

// A page has the page's own colour behind it: an iPhone shows it under its clock and around its keyboard.
function groundClass(full: boolean): string {
  return full
    ? 'bg-white backdrop:bg-white dark:bg-stone-900 dark:backdrop:bg-stone-900'
    : 'bg-transparent backdrop:bg-stone-950/50';
}

function frameClass(phoneLayout: boolean, full: boolean): string {
  // The page's header is sticky, though nothing scrolls under it: an iPhone takes the colour under its
  // clock from such an element, and without one keeps the grey of the menu the page was opened from.
  if (full)
    return 'h-full [&>header]:sticky [&>header]:top-0 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]';
  return `max-h-[95%] rounded-t-2xl border border-stone-200 shadow-xl dark:border-stone-800 ${phoneLayout ? 'max-w-lg' : 'sm:max-w-md sm:rounded-2xl'}`;
}
