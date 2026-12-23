import type { SeedbedLine, SeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLineKey } from '@/domain/seedbed/recordedSeedbed';
import type { ActualFields } from '@/features/seedbed/types/recordedSeedbedLoad';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { keyedByText } from '@/shared/ui/listKeys';

import { SeedbedCompletionLine } from './SeedbedCompletionLine';

type Props = {
  lines: readonly SeedbedLine[];
  type: SeedbedActivityType;
  fields: readonly ActualFields[];
  onChange: (index: number, field: keyof ActualFields, value: string) => void;
  positions?: boolean;
};

export function SeedbedCompletionFields({ lines, type, fields, onChange, positions = false }: Props) {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      {!positions && (
        <p className="text-sm">
          {t(type === 'transplant' ? 'seedbed.recordTransplantHelp' : 'seedbed.recordSowingHelp')}
        </p>
      )}
      {keyedByText(lines, seedbedLineKey).map(({ key, item: line }, index) => (
        <SeedbedCompletionLine
          key={key}
          line={line}
          type={type}
          index={index}
          fields={fields[index]}
          onChange={(field, value) => onChange(index, field, value)}
          positions={positions}
        />
      ))}
    </div>
  );
}
