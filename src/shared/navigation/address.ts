/*
 * The addresses of the app and the place each one names: a garden with its page, its draft
 * or the view of its Actual state, a garden's calendar, the catalogue. `parseAddress` reads the path of an address and
 * `addressOf` writes it, and the two agree: a place written and read again is the same place.
 * A path the app does not know is "unknown", for the screen that says so. The path of the
 * password link names a place of its own, which shows nothing yet and is never written.
 * See docs/architecture.md, "Addresses".
 */

const workspacePages = ['actualState', 'drafts'] as const;
export type WorkspacePage = (typeof workspacePages)[number];

/** The views of a garden's page, in the order their buttons stand. */
export const gardenWorkspaceViews = ['layout', 'seedbed'] as const;
export type GardenWorkspaceView = (typeof gardenWorkspaceViews)[number];

const editorContexts = ['garden', 'bed'] as const;

/** What the layout editor is showing: the whole garden or one bed. */
export type EditorContext = (typeof editorContexts)[number];

/** A page of a garden. */
export type GardenPlace = {
  readonly screen: 'garden';
  readonly gardenId: string;
  readonly page: WorkspacePage;
  /** The view of Actual state. The address of a Drafts place has none: there it reads as `layout`. */
  readonly view: GardenWorkspaceView;
  /** The open draft. Without it the Drafts page shows the list of drafts. */
  readonly draftId?: string;
};

/** A place the app can go to. `start` is the plain address, which opens the garden this tab had open last. */
export type AppPlace =
  | { readonly screen: 'start' }
  | GardenPlace
  | { readonly screen: 'calendar'; readonly gardenId: string }
  | { readonly screen: 'catalogue' };

/** What an address names: a place of the app, the path of the password link, or nothing the app knows. */
export type Place = AppPlace | { readonly screen: 'password' } | { readonly screen: 'unknown' };

/** A garden's first page: its Actual state, on the layout. */
export function firstPage(gardenId: string): GardenPlace {
  return { screen: 'garden', gardenId, page: 'actualState', view: 'layout' };
}

/** The place the path of an address names. */
export function parseAddress(path: string): Place {
  const parts = pathParts(path);
  if (!parts) return { screen: 'unknown' };
  const [root, gardenId, ...rest] = parts;
  if (root === undefined) return { screen: 'start' };
  if (gardenId === undefined) return topLevelPlace(root);
  return (root === 'g' && gardenPlace(gardenId, rest)) || { screen: 'unknown' };
}

/** The path of the address that names `place`. */
export function addressOf(place: AppPlace): string {
  if (place.screen === 'start') return '/';
  if (place.screen === 'catalogue') return '/catalogue';
  const garden = `/g/${encodeURIComponent(place.gardenId)}`;
  if (place.screen === 'calendar') return `${garden}/calendar`;
  if (place.page === 'actualState') return place.view === 'seedbed' ? `${garden}/seedbed` : garden;
  return place.draftId === undefined ? `${garden}/drafts` : `${garden}/drafts/${encodeURIComponent(place.draftId)}`;
}

// The parts of a path between its slashes, each as it was before it was written into an address;
// nothing when a part is empty or cannot be read. One slash at the end is allowed.
function pathParts(path: string): readonly string[] | undefined {
  const parts = path.split('/').slice(1);
  if (parts.at(-1) === '') parts.pop();
  if (parts.includes('')) return undefined;
  try {
    return parts.map(decodeURIComponent);
  } catch {
    return undefined;
  }
}

function topLevelPlace(name: string): Place {
  if (name === 'catalogue') return { screen: 'catalogue' };
  if (name === 'password') return { screen: 'password' };
  return { screen: 'unknown' };
}

// The place under a garden's address that the parts after its id name, if they name one.
function gardenPlace(gardenId: string, rest: readonly string[]): Place | undefined {
  const [page, draftId] = rest;
  if (page === undefined) return firstPage(gardenId);
  if (draftId === undefined) return gardenPage(gardenId, page);
  if (page !== 'drafts' || rest.length > 2) return undefined;
  return { screen: 'garden', gardenId, page: 'drafts', view: 'layout', draftId };
}

function gardenPage(gardenId: string, page: string): Place | undefined {
  if (page === 'seedbed') return { screen: 'garden', gardenId, page: 'actualState', view: 'seedbed' };
  if (page === 'drafts') return { screen: 'garden', gardenId, page: 'drafts', view: 'layout' };
  if (page === 'calendar') return { screen: 'calendar', gardenId };
  return undefined;
}
