import { ensureDefaultCurrency, ensureLastUsed, findDefaultCurrency } from "@/utils/account";
import type { ExportData } from "@/types/ExportData";

export const migrateExportData = (data: ExportData): ExportData => ({
  ...data,
  accounts: ensureLastUsed(ensureDefaultCurrency(data.accounts, findDefaultCurrency(data.accounts))),
});