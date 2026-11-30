export const RATING_QUEUE = 'rating';

export enum RatingJob {
  RECALCULATE_SCORES = 'recalculate-rating-scores',
}

export interface RatingProgress {
  m: number;
  c: number;
  oldM: number;
  oldC: number;
  lastId: string;
  updated: number;
}
