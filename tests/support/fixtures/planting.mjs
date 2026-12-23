export const bed = { id: 'bed-a', name: 'Kitchen bed', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 200 };

export const snapshot = {
  id: 'type-a',
  name: 'Type A',
  familyId: 'family-a',
  familyName: 'Family A',
  typeVersion: 1,
  familyVersion: 1,
  plantSpacingCm: 30,
  rowSpacingCm: 40,
};

/** What laying out the rows of an area depends on. */
export const layoutArea = (values = {}) => ({
  xCm: 0,
  yCm: 0,
  widthCm: 100,
  lengthCm: 200,
  rowDirection: 'length',
  rowCount: null,
  plantSpacingCm: 30,
  rowSpacingCm: 40,
  minimumClearanceCm: 15,
  cropName: { entity: 'crops', id: 'type-a', version: 1, name: 'Type A' },
  ...values,
});
