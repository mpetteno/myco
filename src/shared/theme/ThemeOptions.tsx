import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import type { ThemeChoice } from './theme';
import { themeChoices } from './theme';
import { useThemeChoice } from './useTheme';

const choiceLabels = {
  light: 'menu.themeLight',
  dark: 'menu.themeDark',
  device: 'menu.themeDevice',
} as const satisfies Record<ThemeChoice, TranslationKey>;

/** The three themes a person may choose in the menu. The round button of the headers switches between two. */
export function ThemeOptions() {
  const { t } = useI18n();
  const { choice, chooseTheme } = useThemeChoice();
  const label = t('menu.theme');
  return (
    <div role="group" aria-label={label} className="space-y-1">
      <p aria-hidden="true" className="text-sm font-medium">
        {label}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {themeChoices.map((value) => (
          <Button key={value} variant="secondary" aria-pressed={choice === value} onClick={() => chooseTheme(value)}>
            {t(choiceLabels[value])}
          </Button>
        ))}
      </div>
    </div>
  );
}
