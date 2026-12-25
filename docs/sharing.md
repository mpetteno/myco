# Garden sharing

An owner shares a garden with other accounts, who then edit it too. The tables and functions are
in the [database guide](database.md#gardens).

## Using sharing

Open a garden and choose **Garden settings → Share garden**. The owner can enter another user's
email to grant editing access immediately. The account must already exist and
its email must be confirmed. Email matching ignores case and surrounding spaces.
Adding an existing editor again has no effect. The owner always retains access.
This flow sends no email and does not create pending signup invitations.

On phones, **Garden settings** is on Recap.
The owner sees editors by their current account email and can use **Remove**
to revoke access, which asks first: they lose access at once. After an editor is added or removed the list is read again,
and the editors shown stay on screen until it answers; a list that could not be
read again says so, with **Refresh access list**. Owners and editors can edit drafts, schedule and record work,
manage notes and [export the garden](saved-gardens.md#moving-a-garden) to a file. Only the owner renames the garden, changes its location (the
region sets the planting calendar for everyone in the garden), manages
membership, deletes the garden and manages
[calendar sync](activities.md#calendar-sync); an editor's Garden settings do not
offer Rename garden or Garden location.

Members see each other's account emails: the list of drafts names each draft's
creator by email, never by a name set in their profile, which anyone could make
look like someone else's.

An editor leaves a shared garden with **Garden settings → Leave garden**, after
a confirmation. The open draft is saved first, then the garden leaves their list
and the garden list opens. The drafts they made stay in the garden, listed under
**Former member**, and the owner can share it with them again. The owner has no
Leave garden: they delete the garden instead.

Recipients can open the garden picker to see gardens marked **Shared · Can edit**.
The picker shows the gardens known already and reads the list again on opening;
**Refresh gardens** reads it once more. The garden open now says **Open now**,
and choosing it only closes the picker. The initial
empty workspace also offers refresh to discover a newly shared garden.

Other people's edits load with **Reload this garden** in the picker, or when
reopening the garden. Editing is not a live
collaborative session: existing version checks reject a stale save instead of
overwriting someone else's changes. After access is revoked, an already-open
editor can retain its local drawing, but database reads and writes are denied.
The save error offers **Discard changes and reload gardens** to return to the
gardens still available to that user.

## Access implementation

`public.garden_members` stores `(garden_id, user_id)` with a unique primary key
and cascading foreign keys. Users may read only their own membership records.
There are no client mutation grants on this table. The garden read policy
allows either ownership or an existing membership, through
`private.my_garden_ids()`. Clients cannot update a garden row directly:
`save_garden_name(p_garden_id, p_expected_version, p_name)` and
`save_garden_location(p_garden_id, p_expected_version, p_location)` change the
name and the location, answer "not allowed" (42501) to anyone but the owner, and
"changed" (40001) to a stale version.

Four authenticated database functions handle access:

- `share_garden(p_garden_id, p_email)` finds a confirmed account by its whole email, ignoring case
  and surrounding spaces, and adds it as an editor. An address with no confirmed account is "gone"
  (P0002), and the owner's own is refused (22023).
- `list_garden_members(p_garden_id)` returns editor IDs and emails for the owner.
- `unshare_garden(p_garden_id, p_user_id)` removes an editor.
- `leave_garden(p_garden_id)` removes the caller's own membership. A repeated
  call, after a lost answer, finds no membership and succeeds; the owner's call
  is refused (22023).

The first three check the caller's ownership before accessing users or memberships. They
use `SECURITY DEFINER` with an empty search path and fully qualified relations
to keep the auth directory private and prevent direct client membership writes.
Sharing changes lock the garden row to serialize mutations. They do not change
the garden's saved version. Anonymous callers cannot execute these functions.

See the Supabase documentation on [database function security](https://supabase.com/docs/guides/database/functions)
and [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Verification

`npm test` applies the migrations in isolated PostgreSQL and tests owner sharing,
duplicate additions, confirmed-email lookup, editor layout changes, the owner-only
rename and location change, stale saves,
denied sharing operations, direct membership mutation, private user data,
anonymous/outsider access, and immediate revocation. Repository tests exercise the
real Supabase client with mocked HTTP. No live users or email are created.

For browser review, sign in with two existing accounts. Share from the owner,
refresh the second account's garden list, edit the shared garden, reopen it as
the owner, then remove the editor and check that their next save is rejected.
