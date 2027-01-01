export type ReleaseNote = {
  version: number;
  date: string;
  title: string;
  items: string[];
  updatesTerms?: boolean;
};