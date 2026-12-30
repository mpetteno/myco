/*
 * Every colour written as a number: the wood, moss, oyster and mushroom-cap colours of
 * the drawings, and the panel colour the browser is told. Other colours are Tailwind
 * classes. tests/architecture/styling.test.mjs refuses a hex colour anywhere else.
 */

export const canvasPalettes = {
  light: {
    panel: '#fffcf6',
    garden: { spring: '#d6bc94', summer: '#e4d1ac', autumn: '#bf9f7c', winter: '#a48c70' },
    gardenGrid: 'rgba(64,44,28,0.2)',
    gardenBorder: '#6b5138',
    bed: '#9d704d',
    bedBorder: '#644631',
    soil: '#d7b58d',
    soilGrid: 'rgba(64,44,28,0.32)',
    composter: '#486a87',
    composterBorder: '#27445e',
    selected: '#f3ddb1',
    handle: '#fffcf6',
    label: '#fffcf6',
    labelText: '#28221c',
    name: '#fffcf6',
    nameOutline: '#38271c',
    borderGuide: '#38616d',
    neighbourGuide: '#7d5427',
    alignment: '#86536d',
    warning: '#923f32',
    areaBoundary: '#554637',
    sownSurface: '#a16207',
    greenManureSurface: '#15803d',
    sownOutline: '#365314',
    chosenPlantHalo: '#fff',
    chosenPlant: '#166534',
    plants: ['#365039', '#38616d', '#80552c', '#864f47', '#735570', '#516b45'],
    mixedPlants: ['#1f4633', '#214951', '#60394f', '#51416b', '#414b24', '#30475f', '#6b3d35', '#474337'],
  },
  dark: {
    panel: '#28221c',
    garden: { spring: '#4b3a2c', summer: '#584534', autumn: '#3a2d23', winter: '#2d2520' },
    gardenGrid: 'rgba(238,228,213,0.14)',
    gardenBorder: '#a58a68',
    bed: '#765338',
    bedBorder: '#b78d62',
    soil: '#60452f',
    soilGrid: 'rgba(238,228,213,0.28)',
    composter: '#476984',
    composterBorder: '#98b9d1',
    selected: '#f3ddb1',
    handle: '#eee4d5',
    label: '#28221c',
    labelText: '#eee4d5',
    name: '#fffcf6',
    nameOutline: '#38271c',
    borderGuide: '#9ec5c7',
    neighbourGuide: '#e1bd76',
    alignment: '#d7a5bd',
    warning: '#e7aa96',
    areaBoundary: '#d4c0a1',
    sownSurface: '#facc15',
    greenManureSurface: '#4ade80',
    sownOutline: '#d9f99d',
    chosenPlantHalo: '#111827',
    chosenPlant: '#86efac',
    plants: ['#b3cda3', '#9ec5c7', '#e1bd76', '#e7aa96', '#d7a5bd', '#cbd6af'],
    mixedPlants: ['#b4cba5', '#9ec3bc', '#d3acb6', '#bcb0d0', '#d5cf9d', '#acbcd0', '#d7b5a0', '#c8c4b3'],
  },
};

/** The drawing colours of one theme. */
export type CanvasPalette = (typeof canvasPalettes)[keyof typeof canvasPalettes];

/** Mulch materials as they look on the ground, the same in both themes. */
export const mulchColors = {
  straw: '#dabc68',
  hay: '#b9b36c',
  leaves: '#643e1f',
  bark: '#6f4030',
  cardboard: '#cda983',
  compost: '#46352b',
  grass: '#7f984c',
  greenManure: '#5d7f42',
  living: '#568656',
  fabric: '#2f4d3a',
};

/** The other mulch materials, told apart from one another. */
export const otherMulchColors = ['#d6b66c', '#9f8158', '#c29267', '#758b59', '#b7a079', '#b68e56'];

/** The half-clear white between the cells of the seedbed grid. */
export const seedbedGridLine = '#ffffff80';

export const canvasPalette = (dark: boolean): CanvasPalette => canvasPalettes[dark ? 'dark' : 'light'];
