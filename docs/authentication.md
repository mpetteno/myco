# Email/password accounts

The app requires a Supabase account before opening the garden editor. The owner
of the project makes the accounts with a command; the app sends no email, and
offers no way to sign up unless a build turns that on. That only hides the
form: turn sign-up off in the hosted project too (see
[Supabase configuration](#supabase-configuration)). Set up the database with the
[deployment migration chain](deployment.md#migrations). Owners can also
[share gardens](sharing.md) with existing accounts by email address.

## Giving people access

Run these on the owner's computer, in the repository:

| Command | What it does |
| --- | --- |
| `npm run account -- add ann@example.com` | Makes an account and prints a temporary password. With `--admin` the person can edit the catalogue too. |
| `npm run account -- reset ann@example.com` | Prints a new temporary password for someone who forgot theirs, and ends their sessions. |
| `npm run account -- admin ann@example.com` | Lets an account edit the catalogue. With `--remove` it no longer can. |

Keep the `--` after `account`: without it npm takes the options for itself, and
the command refuses to run.

Give the password to the person yourself: it is printed once and kept nowhere.
Myco asks them for one of their own when they sign in with it. The email
address counts as confirmed, because you vouch for it, so check it: gardens are
shared by address.

Without more, a command works on the local stack. For a hosted project add
`--project <name>`: it reads the project's address and its secret key from
`.env.account.<name>.local`, and asks for a yes before it changes anything.

```sh
# .env.account.myco-prod.local
MYCO_SUPABASE_URL=https://<project ref>.supabase.co
MYCO_SUPABASE_SECRET_KEY=sb_secret_…
```

The secret key opens every garden of the project, whatever the access rules
say. Keep the file on your computer: Git ignores it, the app never reads it,
and nothing in the app can make an administrator.

After a reset, or a change of password on another device, a page left open goes
on for at most an hour, until its access token runs out.

## Using an account

- Sign in with the email and the password you were given. Supabase keeps the
  session across reloads and refreshes it through its client library.
- A temporary password must be replaced before the app opens, with one of at
  least eight characters, within a day of signing in: after that the screen asks
  to sign out and in again. Supabase can enforce additional password
  requirements configured in the project.
- For a forgotten password, ask the person who gave you access: the sign-in
  screen says so. They run the reset above.
- Open **Menu → Account** to see the current email, change the password, choose the
  [interface language](localization.md#shipped-interface-languages) or sign out
  of this device. **Change password** asks for the current one, and ends the
  sessions on your other devices.

Garden layouts save to the signed-in account. Signing out with a changed form
asks to save, discard or stay, and then waits for pending saves;
if a save fails, resolve it before signing out. Switching accounts clears editor
selection and the copied-bed buffer and loads the new account's gardens.
Token refreshes for the same user preserve the current editor.
Passwords are submitted to Supabase and are not stored by the app.

### Making an account in the app

A build with `VITE_SIGN_UP=open` offers **Create an account** under the sign-in
form. `.env.development` sets it for `npm run dev` and for the build the browser
smoke tests run on; no hosted build has it. If
email confirmation is required, the app asks to check the inbox and returns to
the sign-in form; a valid confirmation link can also restore the session
through the Supabase client. Before opening it to strangers, read
[Before sign-up is opened](follow-ups.md#before-sign-up-is-opened).

## Code

The app reaches auth only through `AuthPort` (`src/features/account/types/authPort.ts`):
sign-in, sign-up, sign-out, session observation, the interface-language
update, the choice of a password in place of a temporary one (`changePassword`)
and its change from Account (`replacePassword`). Auth does not check the current
password by itself, so `replacePassword` first signs in with it; Auth then ends
the account's other sessions when it stores the new one. A sign-out waits for a
change that is still running, so that its answer cannot sign the person in again.
Components read it with `useAuthService()` and receive Myco's `AppUser`
(`id`, `email`, `language`, `mustChangePassword`; `src/shared/account/appUser.ts`), never Supabase's user type. `supabaseAuth` in
`authRepository.ts` is the implementation and the only code that maps Supabase
accounts and their `ui_language` metadata. `src/main.tsx` hands it to
`AuthServiceProvider`; a test hands a different implementation, as
`tests/ui/account/auth-port.test.mjs` does with a fake.

The session is one store, built by `AuthServiceProvider` from the port's
session observation (`src/shared/account/sessionStore.ts`). Its value is
`'loading'`, `'failed'`, `'signed-out'` or `{ user }`. `App.tsx` chooses the
first screen from it with `useSession()`, and a screen behind the sign-in reads
the account with `useSignedInUser()` (`src/shared/account/SessionProvider.tsx`).
The user is never passed down as a prop. A UI test that mounts a screen without
the account service signs in through `tests/support/session.mjs`.
See [backend boundary](architecture.md#backend-boundary).

An account whose metadata has `must_change_password: true` sees **Choose a new
password** after sign-in instead of the app, until `changePassword` saves a new
password and clears the flag. `npm run account` sets it with every temporary
password (`scripts/accounts/account-command.mjs`), and the local seed script
when it uses the built-in default password. This is an app gate, not a server rule: it keeps
people off a known password, not a determined account holder.

## Supabase configuration

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in an ignored
`.env.development.local` file for the local stack, or `.env.remote.local` for
`myco-dev`, using `.env.example` as a template. Missing configuration displays
the account-service error screen. Restart Vite after changing environment values.

The local stack's Auth settings live in `supabase/config.jsonc`: Site URL
`http://localhost:5173`, sign-up open, email confirmation off, and Auth email
delivered to the local mail inbox at http://127.0.0.1:54324. A password has at
least 8 characters, and a new one needs a sign-in of the last 24 hours.

A hosted project keeps its settings in the Supabase dashboard:
[Hosted settings](deployment.md#hosted-settings) lists them, with sign-up off
and email confirmation on. Add the address of a phone or another computer to the
dev project's redirects only while you use it.

Sign-up requests use the start of the app on the current origin (`/`) as the
email-confirmation redirect, whatever address the person is on. Supabase must
allow that redirect. The path `/password` is kept for the link of a password
email: the app shows nothing there yet, and never writes that address. The app
sends no email of its own. Opening registration would need email delivery first:
Supabase's default SMTP service only sends to project team addresses.

The repository implements browser Auth. Android and iOS redirect handling
would be part of a future Capacitor setup.

## Validation

Run `npm test` for isolated authentication tests. The `supabaseAuth` tests use
the real Supabase client with mocked HTTP responses and in-memory storage; the
screen tests use a fake `AuthPort`. Tests cover both sign-up
confirmation modes, sign-in errors, session restoration, sign-out, late responses,
subscription cleanup and password/email input types. They send no live email.

`tests/unit/shared/account-command.test.mjs` tests the account command with a
stand-in for the project. Browser and native device visual checks are separate from the
automated auth tests.

## Official references

- [Password authentication](https://supabase.com/docs/guides/auth/passwords)
- [Auth state changes](https://supabase.com/docs/reference/javascript/auth-onauthstatechange)
- [Sign-out scope](https://supabase.com/docs/reference/javascript/auth-signout)
- [Email delivery configuration](https://supabase.com/docs/guides/auth/auth-smtp)
