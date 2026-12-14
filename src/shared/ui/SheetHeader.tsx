import type { Ref } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import type { PageBackAction } from '@/shared/navigation/pageBackContext';

import { BackButton } from './BackButton';

type Props = {
  title: string;
  titleId: string;
  headingRef: Ref<HTMLHeadingElement>;
  /** The page's own back action, shown before the title. */
  back: PageBackAction | undefined;
  dismissible: boolean;
  onClose: () => void;
  phone: boolean;
};

/** The header of a sheet that does not fill the screen: back, title and a close button. */
export function SheetHeader({ title, titleId, headingRef, back, dismissible, onClose, phone }: Props) {
  const { t } = useI18n();
  return (
    <header
      data-dialog-header
      data-phone-top-row={phone || undefined}
      className={`${phone ? 'phone-top-row grid-cols-[44px_minmax(0,1fr)_44px]' : 'min-h-18 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] gap-3 px-4 py-2'} grid shrink-0 items-center border-b border-stone-200 dark:border-stone-800`}
    >
      <div className="col-start-1 row-start-1 shrink-0">{back ? <BackButton {...back} /> : null}</div>
      <h2
        ref={headingRef}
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
  );
}
