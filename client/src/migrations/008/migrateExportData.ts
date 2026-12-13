import type { ExportData } from "@/types/ExportData";

const defaultDecimals = 2;

export const migrateExportData = (data: ExportData): ExportData => ({
  ...data,
  accounts: data.accounts.map(x => ({
    ...x,
    decimals: x.decimals ?? defaultDecimals,
  })),
});