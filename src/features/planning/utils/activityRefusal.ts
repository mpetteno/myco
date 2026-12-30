/*
 * Why the server refused one of the activities sent together, with the activity's name before it.
 */

import { dataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';

/** `failure` as the refusal of the activity called `title`. */
export function activityRefusal(title: string, { kind, messageKey = 'error.unknown', values }: DataError): DataError {
  const problem = { key: messageKey, values };
  return dataError('planning.activityRefused', { kind, values: { activity: title, problem } });
}
