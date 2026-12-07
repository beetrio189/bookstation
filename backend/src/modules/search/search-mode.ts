const TRIGRAM_MIN_LENGTH = 3;

export const isPrefixSearch = (q: string) =>
  Array.from(q).length < TRIGRAM_MIN_LENGTH;
