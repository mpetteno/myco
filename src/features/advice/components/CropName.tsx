import type { PlantingSuggestion } from '@/domain/advice/suggestionEngine';
import { useAdviceText } from '@/features/advice/hooks/useAdviceText';

export function CropName({ candidate }: { candidate: PlantingSuggestion }) {
  const { name } = useAdviceText();
  return name(candidate);
}
