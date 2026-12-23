/*
 * Reads what the database sent, checked. A row arrives as loose JSON: a column the select list
 * forgot is undefined, and a value can have another shape than the code expects. Each reader
 * here returns the value in its type or fails with a DataError whose message names the column,
 * so a wrong row stops where it is read instead of becoming the text 'undefined' on a screen.
 * The failure has no message key: a screen shows its general text.
 */

import { DataError } from '@/shared/errors/dataError';

/** A row as it arrives: nothing is known about a column until a reader has checked it. */
export type DatabaseRow = Readonly<Record<string, unknown>>;

/** An answer that is one row. */
export function rowOf(value: unknown): DatabaseRow {
  if (isRow(value)) return value;
  throw unreadable(`A row was expected, not ${described(value)}.`);
}

/** An answer that is a list of rows; no answer is no rows. */
export function rowsOf(value: unknown): DatabaseRow[] {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) throw unreadable(`A list of rows was expected, not ${described(value)}.`);
  return value.map(rowOf);
}

/** A column that always holds text. */
export function text(row: DatabaseRow, column: string): string {
  const value = row[column];
  if (typeof value === 'string') return value;
  throw wrongColumn(column, 'text', value);
}

/** A text column that may be empty: null, or not read at all, is undefined. */
export function optionalText(row: DatabaseRow, column: string): string | undefined {
  const value = row[column];
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string') return value;
  throw wrongColumn(column, 'text or nothing', value);
}

/** A column that always holds a whole number. */
export function integer(row: DatabaseRow, column: string): number {
  const value = row[column];
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  throw wrongColumn(column, 'a whole number', value);
}

/** A whole-number column that may be empty: null, or not read at all, is undefined. */
export function optionalInteger(row: DatabaseRow, column: string): number | undefined {
  return row[column] === null || row[column] === undefined ? undefined : integer(row, column);
}

/** A column that always holds a number, whole or not. */
export function number(row: DatabaseRow, column: string): number {
  const value = row[column];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  throw wrongColumn(column, 'a number', value);
}

/** A column that always holds yes or no. */
export function boolean(row: DatabaseRow, column: string): boolean {
  const value = row[column];
  if (typeof value === 'boolean') return value;
  throw wrongColumn(column, 'yes or no', value);
}

/**
 * A column that may hold null: null when it does, else what `read` reads in it. A column the
 * select list forgot is not null and fails as `read` fails.
 */
export function nullable<Value>(
  row: DatabaseRow,
  column: string,
  read: (row: DatabaseRow, column: string) => Value,
): Value | null {
  return row[column] === null ? null : read(row, column);
}

/** A column whose value `guard` accepts: one of a few words, or JSON of a known shape. */
export function checked<Value>(row: DatabaseRow, column: string, guard: (value: unknown) => value is Value): Value {
  const value = row[column];
  if (guard(value)) return value;
  throw wrongColumn(column, 'a value its check accepts', value);
}

/** The check of a column that holds a list of texts, for `checked`. */
export function isTextList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/** The check of a column that holds one of a few values, for `checked`. */
export function oneOf<Value>(values: readonly Value[]): (value: unknown) => value is Value {
  return (value): value is Value => values.some((item) => item === value);
}

function isRow(value: unknown): value is DatabaseRow {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function wrongColumn(column: string, expected: string, value: unknown): DataError {
  return unreadable(`Column ${column}: expected ${expected}, got ${described(value)}.`);
}

function unreadable(message: string): DataError {
  return new DataError('unknown', { message });
}

// What kind of value arrived, without the value: a row can hold a person's own words.
function described(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'nothing';
  if (Array.isArray(value)) return 'a list';
  return typeof value === 'object' ? 'an object' : `a ${typeof value}`;
}
