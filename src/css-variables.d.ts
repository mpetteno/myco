/*
 * Lets a style object set a CSS custom property (`'--sheet-height': '640px'`). React's own
 * type names only the properties of the standard, so without this each such object needs a cast.
 */

import 'react';

declare module 'react' {
  interface CSSProperties {
    [property: `--${string}`]: string | number | undefined;
  }
}
