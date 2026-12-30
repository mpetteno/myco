import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  garden: SavedGarden;
  onBed: (id: string) => void;
  /** Opens a composter; the button is where the focus goes back to. */
  onComposter: (id: string, button: HTMLElement) => void;
};

export function PhoneRecapPlaces({ garden, onBed, onComposter }: Props) {
  const { t, locale } = useI18n();
  const bedsByName = [...garden.beds].sort((a, b) => a.name.localeCompare(b.name, locale, { numeric: true }));
  const compostersByName = [...(garden.composters ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name, locale, { numeric: true }),
  );
  return (
    <>
      {garden.beds.length > 0 && (
        <section className="space-y-2" aria-label={t('editor.beds')}>
          <h2 className="font-semibold">{t('editor.beds')}</h2>
          <ul className="space-y-2">
            {bedsByName.map((item) => (
              <li key={item.id}>
                <Button variant="secondary" onClick={() => onBed(item.id)}>
                  {item.name}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {compostersByName.length > 0 && (
        <section className="space-y-2" aria-label={t('notes.composters')}>
          <h2 className="font-semibold">{t('notes.composters')}</h2>
          <ul className="space-y-2">
            {compostersByName.map((composter) => (
              <li key={composter.id}>
                <Button variant="secondary" onClick={(event) => onComposter(composter.id, event.currentTarget)}>
                  {composter.name}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
