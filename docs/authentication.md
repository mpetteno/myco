# Email/password accounts

The app requires a Supabase account before opening the garden editor. Sign-in,
sign-up, session restoration and sign-out are implemented. Set up the database
with the [deployment migration chain](deployment.md#migrations). Owners can also
[share gardens](sharing.md) with existing users by confirmed email address.

## Using an account

- Choose **Create an account**, enter an email and a password of at least eight
  characters, then confirm the password. Supabase can enforce additional password
  requirements configured in the project.
- If email confirmation is required, the app asks you to check your inbox and
  returns to the sign-in form. After confirming the email, sign in with the same
  email and password. A valid confirmation redirect can also restore the session
  automatically through the Supabase client.
- Existing users sign in with email and password. Supabase keeps the session
  across reloads and refreshes it through its client library.
- Open **Menu → Account** to see the current email, choose the
  [interface language](localization.md#shipped-interface-languages) or sign out
  of this device. Other device sessions stay signed in.

Garden layouts save to the signed-in account. Sign-out waits for pending saves;
if a save fails, resolve it before signing out. Switching accounts clears editor
selection and the copied-bed buffer and loads the new account's gardens.
Token refreshes for the same user preserve the current editor.
Passwords are submitted to Supabase and are not stored by the app.

## Code

The app reaches auth only through `AuthPort` (`src/features/account/types/authPort.ts`):
sign-in, sign-up, sign-out, session observation, the interface-language
update and the password change. Components read it with `useAuthService()` and receive Myco's `AppUser`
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
password and clears the flag. The local seed script sets it when it uses the
built-in default password. This is an app gate, not a server rule: it keeps
people off a known password, not a determined account holder.

## Supabase configuration

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in an ignored
`.env.development.local` file for the local stack, or `.env.remote.local` for
`myco-dev`, using `.env.example` as a template. Missing configuration displays
the account-service error screen. Restart Vite after changing environment values.

The local stack's Auth settings live in `supabase/config.jsonc`: Site URL
`http://localhost:5173`, sign-up open, email confirmation off, and Auth email
delivered to the local mail inbox at http://127.0.0.1:54324. Hosted projects
are configured in Supabase Authentication's URL Configuration:

1. In `myco-dev`, set the Site URL to `http://localhost:5173/` and add it as an
   allowed redirect.
2. Add any deliberately used phone or LAN URLs to the dev project.
3. Set the production Site URL in `myco-prod`.

Sign-up requests use the start of the app on the current origin (`/`) as the
email-confirmation redirect, whatever address the person is on. Supabase must
allow that redirect. The path `/password` is kept for the link of a password
email: the app shows nothing there yet, and never writes that address. Configure email delivery before
opening registration to other users: Supabase's default SMTP service only sends
to project team addresses. A custom SMTP provider is needed for other recipients
when confirmation emails are enabled.

The repository implements browser Auth. Android and iOS redirect handling
would be part of a future Capacitor setup.

## Validation

Run `npm test` for isolated authentication tests. The `supabaseAuth` tests use
the real Supabase client with mocked HTTP responses and in-memory storage; the
screen tests use a fake `AuthPort`. Tests cover both sign-up
confirmation modes, sign-in errors, session restoration, sign-out, late responses,
subscription cleanup and password/email input types. They send no live email.

Use a real account to verify email delivery and redirects in the configured
Supabase project. Browser and native device visual checks are separate from the
automated auth tests.

## Official references

- [Password authentication](https://supabase.com/docs/guides/auth/passwords)
- [Auth state changes](https://supabase.com/docs/reference/javascript/auth-onauthstatechange)
- [Sign-out scope](https://supabase.com/docs/reference/javascript/auth-signout)
- [Email delivery configuration](https://supabase.com/docs/guides/auth/auth-smtp)
