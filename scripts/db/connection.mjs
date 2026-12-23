/*
 * How the migration runner reaches the database of an address.
 */

/** What `pg` connects with. */
export const connectionOptions = (url) => ({ connectionString: url });
