export const straw = { id: 'mulch-straw', name: 'Straw', notes: 'Dry material', version: 1 };
export const chips = { id: 'mulch-chips', name: 'Wood chips', notes: '', version: 2 };

/** An area of a plan with two layers of mulch, bottom to top. */
export const mulchArea = (values = {}) => ({
  id: 'mulch-area-a',
  name: 'Cover',
  xCm: 0,
  yCm: 0,
  widthCm: 100,
  lengthCm: 200,
  mulch: [
    { id: 'layer-a', material: { ...straw } },
    { id: 'layer-b', material: { ...chips } },
  ],
  ...values,
});
