/*
 * The app mounts every screen inside its shell (src/app/shell/WorkspaceShell.tsx),
 * which gives the menu its Help and Account screens, and under its account service
 * and session. A UI test that mounts a screen creates its root through this, so the
 * screen sees what it sees in the app. With `session` (a store, as
 * tests/support/session.mjs makes) the screen is shown to that signed-in user, and the
 * account service is the app's own over the test's Supabase stand-in, as src/main.tsx
 * hands it over. Without it the
 * test mounts the account service itself. Either way the screen reads under the test's
 * store of loaded data: `createRoot` is the one of tests/support/ui/dom.mjs.
 */

export function shellRoot({
  createRoot,
  createElement,
  WorkspaceShell,
  AuthServiceProvider,
  supabaseAuth,
  SessionProvider,
  session,
}) {
  const shell = (element) => createElement(WorkspaceShell, null, element);
  const signedIn = (element) =>
    createElement(
      AuthServiceProvider,
      { service: supabaseAuth },
      createElement(SessionProvider, { store: session }, shell(element)),
    );
  return (container) => {
    const root = createRoot(container);
    return {
      render: (element) => root.render(session ? signedIn(element) : shell(element)),
      unmount: () => root.unmount(),
    };
  };
}
