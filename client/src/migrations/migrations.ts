import { migrate as migrateV1 } from "@/migrations/001/migration";
import { migrate as migrateV2 } from "@/migrations/002/migration";
import { migrate as migrateV3 } from "@/migrations/003/migration";
import { migrate as migrateV4 } from "@/migrations/004/migration";
import { migrate as migrateV5 } from "@/migrations/005/migration";
import { migrate as migrateV6 } from "@/migrations/006/migration";
import { migrate as migrateV7Database } from "@/migrations/007/migrateDatabase";
import { migrate as migrateV7Storage } from "@/migrations/007/migrateStorage";
import { migrateExportData as migrateV7ExportData } from "@/migrations/007/migrateExportData";
import { migrate as migrateV8Database } from "@/migrations/008/migrateDatabase";
import { migrate as migrateV8Storage } from "@/migrations/008/migrateStorage";
import { migrateExportData as migrateV8ExportData } from "@/migrations/008/migrateExportData";
import { migrate as migrateV9Database } from "@/migrations/009/migrateDatabase";
import { migrate as migrateV10Database } from "@/migrations/010/migrateDatabase";
import { migrate as migrateV10Storage } from "@/migrations/010/migrateStorage";
import { migrateExportData as migrateV10ExportData } from "@/migrations/010/migrateExportData";

export const databaseMigrations = [
  { version: 1, migrate: migrateV1 },
  { version: 2, migrate: migrateV2 },
  { version: 3, migrate: migrateV3 },
  { version: 4, migrate: migrateV4 },
  { version: 5, migrate: migrateV5 },
  { version: 6, migrate: migrateV6 },
  { version: 7, migrate: migrateV7Database },
  { version: 8, migrate: migrateV8Database },
  { version: 9, migrate: migrateV9Database },
  { version: 10, migrate: migrateV10Database },
];

export const storageMigrations = [
  { version: 7, migrate: migrateV7Storage },
  { version: 8, migrate: migrateV8Storage },
  { version: 10, migrate: migrateV10Storage },
];

export const exportDataMigrations = [
  { version: 7, migrate: migrateV7ExportData },
  { version: 8, migrate: migrateV8ExportData },
  { version: 10, migrate: migrateV10ExportData },
];