import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { importData } from "@/import";
import { withLoading } from "@/state/loading";
import type { ExportData } from "@/types/ExportData";

const sampleDataFile = "sample-data-export.zip";
const millisecondsPerDay = 86400000;

const prepareSampleData = (data: ExportData) => {
  const offset = Math.floor((Date.now() - Date.parse(data.exportedAt)) / millisecondsPerDay) * millisecondsPerDay;

  return {
    ...data,
    transactions: data.transactions.map(x => ({
      ...x,
      datetime: new Date(Date.parse(x.datetime) + offset).toISOString(),
    })),
  };
};

export const importSampleData = () => withLoading(async () => {
  const response = await fetch(`${import.meta.env.BASE_URL}${sampleDataFile}`);
  if (!response.ok) {
    throw new Error("Failed to load sample data");
  }

  const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const dataFile = files["data.json"];
  if (!dataFile) {
    throw new Error("Import file does not contain data.json");
  }

  files["data.json"] = strToU8(JSON.stringify(prepareSampleData(JSON.parse(strFromU8(dataFile)) as ExportData)));
  await importData(new File([zipSync(files)], sampleDataFile, { type: "application/zip" }));
});