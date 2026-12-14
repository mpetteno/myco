/* The catalogue field a translation is written for. */

export type CatalogueLanguageTarget = {
  entity: string;
  current?: { id: string; version: number };
  field: string;
  label: string;
  sourceValue: string;
  disabled?: boolean;
  readOnly?: boolean;
};
