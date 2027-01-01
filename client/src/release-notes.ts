import type { ReleaseNote } from "@/types/ReleaseNote";

export const releaseNotes: ReleaseNote[] = [
  {
    version: 1,
    date: "2027-01-01",
    title: "New features",
    items: [
      "Usage tracking: Count installations and app starts without collecting financial data",
      "Manual save mode: Collect changes and upload them together, with reminders and automatic saving",
      "Transaction location: Optionally save where a transaction was created",
      "Quick photo records: Take a photo from the spreadsheet to create a record instantly",
    ],
  },
  {
    version: 2,
    date: "2027-01-01",
    title: "Updated terms",
    items: [
      "Usage tracking: Your IP address, a random client ID and a unique cryptographic stamp of your storage are used only to see whether the app is actually being used. None of your data is included",
      "Your storage: If you share your bucket address or passphrase, you do so at your own risk. Anyone with the address may be able to overwrite or delete your data, and with the passphrase they can also read and change it. You are responsible for whom you share them with, and for any resulting access or loss",
    ],
    updatesTerms: true,
  },
];

export const releaseNotesVersion = Math.max(...releaseNotes.map(x => x.version));