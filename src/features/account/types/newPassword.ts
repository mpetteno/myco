/* What a person types to change their password. */

/** The new password, and the current one, empty where it is not asked for. */
export type NewPassword = { readonly current: string; readonly next: string };
