import type { ExportData } from "@/types/ExportData";

export const migrateExportData = (data: ExportData): ExportData => ({
  ...data,
  recurrences: data.recurrences ?? [],
});