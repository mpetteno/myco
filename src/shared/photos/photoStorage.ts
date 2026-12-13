// Translation keys for photo failures, whichever storage provider raised them.
export function photoError(problem: unknown) {
  const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : null;
  switch (code) {
    case 'photo-prepare':
      return 'notes.imagePreparationFailed';
    case 'photo-upload':
      return 'notes.uploadFailed';
    case 'P4631':
      return 'notes.imageExpired';
  }
}
