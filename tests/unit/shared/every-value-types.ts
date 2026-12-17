/*
 * Type tests for a list of every value of a type: lines the type checker must refuse.
 * `npm run typecheck` reads this file, and fails on a `@ts-expect-error` under which nothing
 * is wrong.
 */

import { everyValue } from '@/shared/types/everyValue';

type Shape = 'cube' | 'cylinder';

/** A list of every value, in any order, is the list itself. */
export const shapes: readonly ['cylinder', 'cube'] = everyValue<Shape>()(['cylinder', 'cube']);

// A list that leaves a value out is refused.
// @ts-expect-error -- 'cylinder' is missing
export const missing = everyValue<Shape>()(['cube']);

// A list with a value the type does not have is refused.
// @ts-expect-error -- 'sphere' is not a shape
export const foreign = everyValue<Shape>()(['cube', 'cylinder', 'sphere']);
