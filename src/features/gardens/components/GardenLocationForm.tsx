import { useState } from 'react';
import type { FormEvent } from 'react';

import { validGardenLocation } from '@/domain/gardens/gardenLocation';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';

import { GardenLocationFields } from './GardenLocationFields';

type Props = {
  initial?: GardenLocation;
  pending?: boolean;
  /** Whether leaving with a changed location asks first: in a sheet it does, in the side panel it does not. */
  guarded?: boolean;
  /** Saves the location and answers whether it was saved. */
  onSave: (location: GardenLocation) => Promise<boolean>;
};

export function GardenLocationForm({ initial, pending = false, guarded = false, onSave }: Props) {
  const { t } = useI18n();
  const [location, setLocation] = useState(initial);
  // How often the form was discarded. The location fields keep their own text, so they start again with it.
  const [discards, setDiscards] = useState(0);
  const form = useFormLeave({ dirty: guarded && !samePlace(location, initial), pending, submit, discard });

  function discard() {
    setLocation(initial);
    setDiscards((count) => count + 1);
  }

  async function submit(event?: FormEvent<HTMLFormElement>): Promise<boolean> {
    event?.preventDefault();
    return validGardenLocation(location) ? onSave(location) : false;
  }

  return (
    <form ref={form} className="space-y-3" onSubmit={submit}>
      <GardenLocationFields key={discards} value={location} onChange={setLocation} showTitle={false} />
      <div data-phone-form-actions>
        <Button type="submit" disabled={!validGardenLocation(location)}>
          {t('location.save')}
        </Button>
      </div>
    </form>
  );
}

function samePlace(one: GardenLocation | undefined, other: GardenLocation | undefined): boolean {
  return one?.regionCode === other?.regionCode && (one?.city ?? '') === (other?.city ?? '');
}
