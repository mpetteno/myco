export const interfaceLanguages = ['system', 'en', 'it'] as const;
export type InterfaceLanguage = (typeof interfaceLanguages)[number];
export const parseInterfaceLanguage = (value: unknown): InterfaceLanguage =>
  interfaceLanguages.includes(value as InterfaceLanguage) ? (value as InterfaceLanguage) : 'system';
