import type { Profile } from './types';

/** Same limit as the `full_name` check of the database (supabase/migrations). */
export const MAX_FULL_NAME = 80;

/** Personal details the user can change themselves. */
export interface ProfileInput {
  fullName: string;
}

/** Form value (typed by the user) -> input, or the error. */
export const parseProfileForm = (f: { fullName: string }): ProfileInput | string => {
  const fullName = f.fullName.trim().replace(/\s+/g, ' ');
  if (!fullName) return 'Indiquez votre nom.';
  if (fullName.length > MAX_FULL_NAME) return `Le nom ne doit pas dépasser ${MAX_FULL_NAME} caractères.`;
  return { fullName };
};

/** Name to edit: empty while the account has none (the e-mail address is shown instead). */
export const editableName = (p: Profile) => (p.fullName === p.email ? '' : p.fullName);
