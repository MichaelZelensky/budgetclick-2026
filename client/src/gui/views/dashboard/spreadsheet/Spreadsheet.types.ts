export type SpreadsheetRow = {
  id: string;
  actual: boolean;
  direction: "in" | "out";
  date: string;
  amount: string;
  account: string;
  accountId: string;
  categoryId: string;
  description: string;
  balance: string;
  balanceValue?: number | null;
  hasAttachments: boolean;
  recurrenceId?: string | null;
};