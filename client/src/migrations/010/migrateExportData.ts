import { ensureDefaultCurrency, findDefaultCurrency } from "@/utils/account";
import type { ExportData } from "@/types/ExportData";

export const migrateExportData = (data: ExportData): ExportData => ({
  ...data,
  accounts: ensureDefaultCurrency(data.accounts, findDefaultCurrency(data.accounts)),
});