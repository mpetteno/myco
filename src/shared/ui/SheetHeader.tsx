import type { Ref } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { PageBackAction } from '@/shared/navigation/pageBackContext';

import { BackButton } from './BackButton';
import { IconButton } from './IconButton';

type Props = {
  title: string;
  titleId: string;
  headingRef: Ref<HTMLHeadingElement>;
  /** The page's own back action, shown before the title. */
  back: PageBackAction | undefined;
  dismissible: boolean;
  onClose: () => void;
  /** The title is a question, which a phone shows whole: it names what is asked about. */
  question?: boolean;
};

/** The header of a sheet that does not fill the screen: back, title and a close button. */
export function SheetHeader({ title, titleId, headingRef, back, dismissible, onClose, question = false }: Props) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
  return (
    <header
      data-dialog-header
      data-phone-top-row={phoneLayout || undefined}
      className={`${phoneLayout ? 'phone-top-row grid-cols-[44px_minmax(0,1fr)_44px]' : 'min-h-18 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] gap-3 px-4 py-2'} grid shrink-0 items-center border-b border-stone-200 dark:border-stone-800`}
    >
      <div className="col-start-1 row-start-1 shrink-0">{back ? <BackButton {...back} /> : null}</div>
      <h2
        ref={headingRef}
        id={titleId}
        tabIndex={-1}
        title={title}
        className={`col-start-2 row-start-1 min-w-0 flex-1 text-center leading-6 font-semibold text-stone-900 focus:outline-none dark:text-stone-100 ${phoneLayout && !question ? 'truncate text-lg' : 'text-base break-words'}`}
      >
        {title}
      </h2>
      <div className="col-start-3 row-start-1 shrink-0">
        <IconButton label={t('common.close')} disabled={!dismissible} onClick={onClose}>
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
        </IconButton>
      </div>
    </header>
  );
}
