import type { ExportData } from "@/types/ExportData";
import { storageVersion } from "@/migrations/migrate";
import { exportDataMigrations } from "@/migrations/migrations";

export const migrateExportData = (data: ExportData): ExportData => {
  if (!Number.isInteger(data.formatVersion) || data.formatVersion < 1) {
    throw new Error("Invalid export format version");
  }

  if (data.formatVersion > storageVersion) {
    throw new Error("Import data requires a newer application version");
  }

  const migratedData = exportDataMigrations
    .filter(x => x.version > data.formatVersion && x.version <= storageVersion)
    .reduce((result, x) => x.migrate(result), data);
  return {
    ...migratedData,
    formatVersion: storageVersion,
  };
};