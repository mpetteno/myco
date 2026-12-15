/*
 * The app mounts every screen inside its shell (src/app/shell/WorkspaceShell.tsx),
 * which gives the menu its Help and Account screens. A UI test that mounts a
 * screen creates its root through this, so the screen sees what it sees in the app.
 */

export function shellRoot({ createRoot, createElement, WorkspaceShell }) {
  return (container) => {
    const root = createRoot(container);
    return {
      render: (element) => root.render(createElement(WorkspaceShell, null, element)),
      unmount: () => root.unmount(),
    };
  };
}
