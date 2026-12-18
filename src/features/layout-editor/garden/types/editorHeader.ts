/*
 * What an editor screen asks of the header above it: its title and line under it, its own
 * way back and actions, and the bed and note it shows. The workspace draws the header from it.
 */

import type { ReactNode } from 'react';

import type { NoteTarget } from '@/domain/notes/noteModel';

export type EditorHeaderContext = {
  title?: string;
  subtitle?: string;
  status?: ReactNode;
  focusKey?: string;
  bedId?: string;
  noteTarget?: NoteTarget;
  disabled?: boolean;
  backLabel?: string;
  back?: () => void;
  actions?: ReactNode;
};

export type EditorHeaderRenderer = (context: EditorHeaderContext) => ReactNode;
