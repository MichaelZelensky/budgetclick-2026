<template>
  <main>
    <h1>Help</h1>

    <ul>
      <li v-for="section in sections" :key="section.id">
        <a :href="`#${section.id}`" @click.prevent="scrollTo(section.id)">{{ section.title }}</a>
      </li>
    </ul>

    <h2 id="storage-modes" class="tw-mt-8">Bucket or this device only</h2>

    <p>
      You choose where your data is kept at the start of setup.
    </p>

    <ul class="tw-list-disc tw-pl-5 tw-mb-4">
      <li>
        <strong>My own bucket</strong> — encrypted data is stored in your
        S3-compatible bucket and can be synchronized between devices.
      </li>
      <li>
        <strong>This device only</strong> — no bucket or Client ID to set up.
        Data stays in this browser and is not synchronized.
      </li>
    </ul>

    <InlineAlert variant="warning">
      <p>
        In device-only mode, this browser holds the only copy of your data.
        Clearing browser or site data, removing the browser profile, or losing
        the device deletes it. <a href="#import-export" @click.prevent="scrollTo('import-export')">Export</a>
        backups regularly and keep them somewhere else.
      </p>
    </InlineAlert>

    <p>
      Data on the device is not protected by your passphrase. Protect the device
      with a screen lock and disk encryption.
    </p>

    <h3>Moving from this device to a bucket</h3>

    <p>
      There is no switch in Settings. Move your data by exporting and importing
      it:
    </p>

    <ol class="tw-list-decimal tw-pl-5">
      <li>
        In your current installation, open <router-link to="/settings">Settings</router-link>,
        choose <strong>Export</strong>, and include attachments.
      </li>
      <li>
        <a href="#storage" @click.prevent="scrollTo('storage')">Create a bucket</a>.
      </li>
      <li>
        Open BudgetClick in another browser, browser profile, or device. Choose
        <strong>My own bucket</strong> and complete setup. The account you create
        during setup is replaced by the import.
      </li>
      <li>
        In the new installation, open Settings, choose <strong>Import</strong>,
        and select the exported file.
      </li>
      <li>Check your data before you delete the old installation.</li>
    </ol>

    <p>
      If you can only use the same browser, clear BudgetClick's site data before
      the new setup. This deletes the device-only data, so first make sure that
      the export file is saved outside the browser and opens correctly.
    </p>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="client-id" class="tw-mt-8">Client ID</h2>

    <p>
      Your Client ID identifies this application installation for
      synchronization and conflict detection. In device-only mode it is
      generated automatically and you do not need it.
    </p>

    <p>It is not a password and does not protect your financial data.</p>

    <p>
      Memorize or write down your Client ID. If you reinstall BudgetClick, enter
      the same Client ID in <router-link to="/settings">Settings</router-link> to restore this client identity.
    </p>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="storage" class="tw-mt-8">Storage</h2>

    <p>This section applies when you use your own bucket.</p>

    <p>
      <a
        class="btn btn-small"
        href="/storage-setup-walkthrough/"
        target="_blank"
        rel="noopener noreferrer"
      >
        ▶ Watch Interactive Storage Setup Walkthrough
      </a>
    </p>

    <h3>1. Create a bucket</h3>

    <p>
      Create a dedicated bucket for BudgetClick. Do not use a bucket containing
      other personal or important data. BudgetClick's storage path acts as an
      access capability.
    </p>

    <p>
      On AWS, use the CloudFormation template
      <a
        href="https://github.com/MichaelZelensky/budgetclick-2026/blob/main/server/s3/cloudformation.yml"
        target="_blank"
        rel="noopener noreferrer"
        ><code>cloudformation.yml</code></a
      >. Download it, open <strong>CloudFormation</strong> in the AWS console,
      choose
      <strong>Create stack → With new resources → Upload a template file</strong>,
      enter a unique bucket name, and submit. When the stack is created, copy
      <code>StoragePath</code> from its <strong>Outputs</strong> tab.
    </p>

    <p>
      The template creates a public bucket with the required policy and CORS
      configuration. The bucket is public by design. Everything in it is
      encrypted, so the worst an outsider can do is delete or overwrite
      objects, not read them.
    </p>

    <ul class="tw-list-disc tw-pl-5">
      <li>
        <strong>Public access:</strong> if the stack fails or the bucket stays
        private, open <strong>S3 → Block Public Access settings for this
        account</strong> and turn off <strong>Block public policy</strong>. The
        account-level setting overrides the bucket settings.
      </li>
      <li>
        <strong>Bucket name:</strong> it must be globally unique across all AWS
        accounts. If the name is taken, the stack is rolled back; create it
        again with a different name.
      </li>
    </ul>

    <p>
      For other S3-compatible providers, create an equivalent bucket using the
      template as a reference for the required policy and CORS settings.
    </p>

    <h3>2. Enter the storage path</h3>

    <p>
      Enter the HTTPS URL of your bucket during setup, on the storage step. For example:
    </p>

    <pre><code>https://your-bucket.s3.us-east-1.amazonaws.com/</code></pre>

    <p>
      The complete storage path is sensitive. Anyone who obtains it can access
      the bucket according to its public policy.
    </p>

    <InlineAlert variant="warning">
      <p>
        Each storage object, including monthly transaction chunks and
        attachments, must not exceed 5 MB. Large attachments or months with many
        transactions may need to be reduced or split. This limit also applies in
        device-only mode.
      </p>
    </InlineAlert>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="encryption-passphrase" class="tw-mt-8">Encryption passphrase</h2>

    <p>
      BudgetClick encrypts all user data before it is written to storage. Your
      encryption passphrase is used to derive the encryption key.
    </p>

    <InlineAlert>
      <p>
        The passphrase is never persisted or uploaded to storage. BudgetClick
        cannot recover it for you.
      </p>
    </InlineAlert>

    <p>
      Use the same passphrase on every BudgetClick client that accesses the same
      storage. If the passphrase is lost and no recovery information is
      available, the encrypted data cannot be recovered.
    </p>

    <p>
      Keep the storage path and passphrase secret. The storage path provides
      access to the storage, while the passphrase protects the encrypted
      application data.
    </p>

    <h3>Recovery information</h3>

    <p>
      When initializing new storage, BudgetClick recommends printing or securely
      saving:
    </p>

    <ul class="tw-list-disc tw-pl-5">
      <li>Storage path</li>
      <li>Passphrase</li>
      <li>Salt</li>
      <li>Encryption key</li>
    </ul>

    <p>
      The salt is not secret and is stored in the storage. The encryption key is
      sensitive and should be protected like the passphrase.
    </p>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="offline-use" class="tw-mt-8">Offline use</h2>

    <p>
      BudgetClick is a Progressive Web App (PWA). Installing it allows the
      application to keep its application files available when the network is
      unavailable. Your local data is stored in the browser on the device.
    </p>

    <h3>Install on a desktop</h3>

    <p>
      Open BudgetClick in a supported browser such as Chrome or Edge. Look for
      the install icon in the browser address bar, or open the browser menu and
      choose the option to install BudgetClick.
    </p>

    <p>
      After installation, launch BudgetClick from the installed application
      instead of the normal browser tab.
    </p>

    <h3>Install on Android</h3>

    <p>
      Open BudgetClick in Chrome. Open the browser menu and choose
      <strong>Install app</strong> or <strong>Add to Home screen</strong>,
      depending on the browser version.
    </p>

    <h3>Install on iPhone or iPad</h3>

    <p>
      Open BudgetClick in Safari. Tap the Share button, choose
      <strong>Add to Home Screen</strong>, and confirm.
    </p>

    <p>
      Open BudgetClick from the new Home Screen icon to use the installed PWA.
    </p>

    <p>
      On iPhone and iPad, the installed app can keep its data separately from
      Safari. Install first, then set up BudgetClick in the installed app.
    </p>

    <h3>Changing records offline</h3>

    <p>
      With a bucket, you can create a record offline, or move one to another
      month, only if that month is saved on this device or has no records yet.
      Otherwise BudgetClick shows a warning and saves nothing. Connect to the
      storage and try again.
    </p>

    <InlineAlert class="tw-mt-4" variant="warning">
      <h2 class="tw-mt-0">Important</h2>

      <p>
        Installing the PWA does not replace your storage or backups. With a
        bucket, remote data remains there, while the application can continue
        working with locally cached data when offline. In device-only mode, the
        data exists only on the device.
      </p>

      <p>
        Keep your Client ID, storage location, encryption passphrase, and
        recovery information available. BudgetClick cannot recover them if
        they are lost.
      </p>
    </InlineAlert>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="save-mode" class="tw-mt-8">Saving changes manually</h2>

    <p>
      With a bucket, changes are uploaded to storage as you make them. To collect
      them and upload them together, open <router-link to="/settings">Settings</router-link>,
      switch on <strong>Save changes manually</strong>, and press
      <strong>Save</strong>. The setting is off by default and applies only to
      this installation.
    </p>

    <ul class="tw-list-disc tw-pl-5 tw-mb-4">
      <li>
        A notification shows that there are unsaved changes and when they will be
        saved. Press <strong>Save now</strong> to upload them immediately.
      </li>
      <li>
        After 5 minutes a dialog appears. Press <strong>Save</strong> or
        <strong>Later</strong>. If you do neither, the changes are saved
        automatically after 15 seconds.
      </li>
      <li>
        While you are offline, nothing is saved and no dialog appears. When you
        are back online, the countdown starts again.
      </li>
      <li>
        If you close the app, unsaved changes stay on this device. The countdown
        starts again when you open it.
      </li>
      <li>Switching the setting off saves the unsaved changes.</li>
    </ul>

    <InlineAlert variant="warning">
      <p>
        Until you save, your changes exist only on this device and other devices
        cannot see them. BudgetClick also does not check for their changes in the
        meantime.
      </p>
    </InlineAlert>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="multi-device-sync" class="tw-mt-8">Multiple devices and synchronization</h2>

    <p>
      You can use the same storage bucket from multiple BudgetClick installations.
      Changes made on a device are uploaded when storage is reachable (or when
      saved, if you <a href="#save-mode" @click.prevent="scrollTo('save-mode')">save changes manually</a>), and other
      devices can download remote changes during synchronization. Device-only
      mode does not synchronize.
    </p>

    <InlineAlert variant="warning">
      <p>
        Synchronization does not merge concurrent changes or download the latest
        remote data before uploading pending local changes. If two devices change
        the same data object, the later upload can replace the earlier change.
        A device reconnecting with pending changes can also publish an older
        manifest, making another device's changes unavailable to other clients
        even if the underlying objects remain in storage.
      </p>
    </InlineAlert>

    <p>
      Statistics and balances are synchronized separately from transaction
      chunks. After conflicting changes, they may no longer match the transaction
      history. Use the Rebuild button on the Statistics Widget to recalculate
      them from transaction data.
    </p>

    <p>
      To reduce conflicts, avoid editing the same storage from multiple devices
      at the same time. When switching devices, save any unsaved changes and allow
      the first device to finish synchronizing before making changes on the next one. Keep independent
      exports as backups.
    </p>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="creating-record" class="tw-mt-8">Creating a record</h2>

    <p>
      Open the <router-link to="/">Dashboard</router-link> and use the record
      creation form. The form is divided into four tabs: Main, Attachments,
      additional fields, and Comment. You can save the record from any tab.
    </p>

    <h3>Main fields</h3>

    <ul class="tw-list-disc tw-pl-5">
      <li>
        <strong>Amount</strong> — the transaction amount. Enter zero or a
        positive number. The amount cannot be negative.
      </li>
      <li>
        <strong>Account</strong> — the account associated with the transaction.
        The last used account is selected by default.
      </li>
      <li>
        <strong>Description</strong> — a short description of the transaction,
        such as "Groceries" or "Coffee".
      </li>
      <li>
        <strong>Date and time</strong> — when the transaction occurred. The
        initial value is the current local date and time.
      </li>
      <li>
        <strong>Actual</strong> — indicates whether the transaction is actual.
        It is automatically disabled for future dates, and a future-dated
        transaction cannot be marked as actual.
      </li>
      <li>
        <strong>Income</strong> — switch this on for income. Leave it off for
        expenses, which are the default.
      </li>
    </ul>

    <h3>Additional fields</h3>

    <ul class="tw-list-disc tw-pl-5">
      <li>
        <strong>Category</strong> — optionally classify the transaction using
        one of your categories.
      </li>
      <li>
        <strong>Contractor</strong> — optionally select the person, company, or
        other party associated with the transaction.
      </li>
      <li>
        <strong>Comment</strong> — optionally add additional notes.
      </li>
    </ul>

    <h3>Attachments</h3>

    <p>
      Add files such as receipts, invoices, or other supporting documents.
      Multiple attachments are supported. Each attachment must be no larger
      than 5 MB. Larger images are compressed automatically, except GIFs.
      Duplicate attachments with the same filename and file type cannot be
      added to the same new record.
    </p>

    <h3>Required fields</h3>

    <p>
      A normal transaction requires <strong>Amount</strong>,
      <strong>Description</strong>, and <strong>Date and time</strong>.
      Account selection is also necessary to save the transaction, so make sure
      an account is available.
    </p>

    <p>
      Category, Contractor, Comment, and Attachments are optional for a normal
      transaction.
    </p>

    <p>
      If the required transaction fields are incomplete and no document has
      been attached, BudgetClick asks you to complete the required fields.
    </p>

    <p>
      You can also save a document without entering a normal transaction. Add
      at least one attachment and leave both Amount and Description empty.
      When prompted to confirm, choose to save the document only. BudgetClick
      creates a record with amount <strong>0</strong>, a description based on
      the first attachment's filename (for example, <code>File: receipt.pdf</code>),
      and the current date and time.
    </p>

    <p>
      If only some of the required transaction fields are missing, the record
      cannot be saved as a normal transaction. Complete the missing fields or
      use the document-only option when both Amount and Description are empty.
    </p>

    <h3>Quick record from a photo</h3>

    <p>
      Press the <strong>Add photo</strong> button (camera with a plus) below the
      spreadsheet and take a photo. BudgetClick immediately creates an actual
      expense with amount <strong>0</strong>, the current date and time, your
      last used account, and the photo attached. The description is based on the
      filename. Select the record later to fill in the details. On a desktop
      browser, the button opens a file picker.
    </p>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="location" class="tw-mt-8">Location</h2>

    <p>
      BudgetClick can save where you were when you created a record. This is off
      by default. To turn it on, open <router-link to="/settings">Settings</router-link>,
      switch on <strong>Capture location for new transactions</strong>, and press
      <strong>Save</strong>. The setting applies only to this installation.
    </p>

    <ul class="tw-list-disc tw-pl-5 tw-mb-4">
      <li>
        The location is captured when a record is created, including a quick
        record from a photo. Your browser may ask for permission first.
      </li>
      <li>
        Saving may take a few seconds. If you deny permission, or the location
        is not available in time, the record is saved without it.
      </li>
      <li>
        To see it, select the record. The latitude and longitude appear below
        the Main tab fields.
      </li>
      <li>
        Editing a record, or moving it to another month, does not change its
        location.
      </li>
      <li>
        Turning the setting off does not remove locations that are already
        saved.
      </li>
    </ul>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="spreadsheet" class="tw-mt-8">Spreadsheet</h2>

    <p>
      The spreadsheet on the <router-link to="/">Dashboard</router-link> opens
      at today's records. Scroll up or down to see earlier or later months.
    </p>

    <h3>Jump to Date</h3>

    <p>
      Choose <strong>Jump to Date</strong>, pick a month and year, and press
      <strong>Go</strong>. Press <strong>Now</strong> to return to today. If
      there are no records for that date, the spreadsheet shows the nearest
      later record, or the last record.
    </p>

    <h3>Filter</h3>

    <p>
      Choose <strong>Filter</strong> to search by actual status, date, amount,
      description, balance, or account. Text fields match any part of the value.
    </p>

    <ul class="tw-list-disc tw-pl-5">
      <li>
        <strong>Only cached data</strong> — searches the months saved on this
        device.
      </li>
      <li>
        <strong>Load all records</strong> — first downloads any missing months.
      </li>
    </ul>

    <p>Press <strong>Clear</strong> to remove the filter.</p>

    <h3>Selected and new records</h3>

    <p>
      The <strong>Selected</strong> link below the spreadsheet scrolls to the
      selected record. The <strong>New</strong> link scrolls to the record you
      created last, until you reload the app. If the filter hides that record,
      the link also clears the filter.
    </p>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="import-export" class="tw-mt-8">Import and export</h2>

    <p>
      BudgetClick can export your data to a ZIP file and import it later. This
      allows you to create an independent backup or move your data to another
      BudgetClick installation, including
      <a href="#storage-modes" @click.prevent="scrollTo('storage-modes')">from device-only mode to a bucket</a>.
    </p>

    <h3>Export</h3>

    <p>
      Open <router-link to="/settings">Settings</router-link> and choose
      <strong>Export</strong>.
    </p>

    <p>
      You can choose whether to include attachments. Without attachments, the
      export contains your accounts, categories, contractors, currency rates,
      and transactions. When attachments are included, their files are added
      to the export as well.
    </p>

    <p>
      The exported ZIP file is not encrypted. Store it securely and do not share
      it with others. It also contains any saved record locations.
    </p>

    <h3>Import</h3>

    <p>
      Open <router-link to="/settings">Settings</router-link>, choose
      <strong>Import</strong>, and select a BudgetClick export ZIP file.
    </p>

    <InlineAlert variant="warning">
      <p>
        Import replaces the current data. Existing accounts, categories,
        contractors, rates, transactions, and related stored data are removed
        before the imported data is stored.
      </p>
    </InlineAlert>

    <p>
      Import does not restore the exported Client ID, storage path, or
      encryption passphrase. The imported data is stored using the current
      BudgetClick storage and client configuration.
    </p>

    <p>
      If the export contains attachments, they are restored together with the
      corresponding transactions. An export made without attachments cannot
      restore attachment files.
    </p>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="statistics" class="tw-mt-8">Statistics</h2>

    <p>
      Statistics are derived from transaction history and contain aggregated
      income, outcome, and balance values, including values by account.
    </p>

    <p>
      The default currency is set on an account: tick Default currency when you create or edit it. All accounts with
      that currency are marked as default. For new storage, it is the currency of the first account. It is used only
      for statistics, so after changing it, recalculate them with the Rebuild button
      <RefreshIcon class="tw-inline-block" /> on the Statistics Widget.
    </p>

    <p>
      Statistics can be rebuilt from all transaction chunks. Rebuilding
      downloads the required transaction data and recalculates the complete
      statistics object. Planned transactions dated in the past are excluded
      from the calculation.
    </p>

    <p>
      To completely rebuild statistics, use the Rebuild button
      <RefreshIcon class="tw-inline-block" /> on the Statistics Widget on the
      <router-link to="/">Dashboard</router-link>. The same button also
      rebuilds balances.
    </p>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="balances" class="tw-mt-8">Balances</h2>

    <p>
      Balances are derived from the account starting balance and transaction
      history. Each balance entry represents the account balance at the
      beginning of a month, before that month's transactions are applied.
    </p>

    <p>
      Balances can be updated when transactions are created or changed. They can
      also be completely rebuilt from all transaction chunks. During a rebuild,
      the account starting balance is used as the starting balance of the first
      transaction month, and each subsequent month's starting balance is
      calculated from the preceding month's transactions.
    </p>

    <p>
      To completely rebuild balances, use the Rebuild button
      <RefreshIcon class="tw-inline-block" /> on the Statistics Widget on the
      <router-link to="/">Dashboard</router-link>. The same button also
      rebuilds statistics.
    </p>

    <p>
      Balances are kept in each account's own currency and are not converted.
    </p>

    <p>
      The spreadsheet calculates each transaction's balance from the starting
      balance for its month and the transactions in that month up to that
      transaction.
    </p>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>

    <h2 id="currency-rates" class="tw-mt-8">Currency Rates</h2>

    <p>
      <router-link to="/rates">Currency rates</router-link> are used to calculate total statistics in the default
      currency.
    </p>

    <p>
      A rate has a From currency, a To currency, an effective Date, and a Rate.
      A rate in one direction is sufficient to calculate the reverse conversion.
    </p>

    <p>
      A rate is valid from its effective date until a newer rate for the same
      currency pair. For transactions dated before the earliest rate of a pair,
      the earliest rate is used.
    </p>

    <p>
      If there is no direct rate to the default currency, the shortest chain of
      existing rates is used. For example, VND→CHF and CHF→USD give VND→USD.
      Each step of the chain uses the rate valid on the transaction date. If no
      chain exists, a 1:1 rate is used. Before a rebuild, the currencies using a
      chain or 1:1 are listed for confirmation.
    </p>

    <p><a href="#" @click.prevent="scrollToTop">Back to top</a></p>
  </main>
</template>

<script setup lang="ts">
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import RefreshIcon from "@/gui/ui/icons/Refresh.vue";

const sections = [
  { id: "storage-modes", title: "Bucket or this device only" },
  { id: "client-id", title: "Client ID" },
  { id: "storage", title: "Storage" },
  { id: "encryption-passphrase", title: "Encryption passphrase" },
  { id: "offline-use", title: "Offline use" },
  { id: "save-mode", title: "Saving changes manually" },
  { id: "multi-device-sync", title: "Multiple devices and synchronization" },
  { id: "creating-record", title: "Creating a record" },
  { id: "location", title: "Location" },
  { id: "spreadsheet", title: "Spreadsheet" },
  { id: "import-export", title: "Import and export" },
  { id: "statistics", title: "Statistics" },
  { id: "balances", title: "Balances" },
  { id: "currency-rates", title: "Currency Rates" },
];

const scrollTo = (id: string): void => {
  document.getElementById(id)?.scrollIntoView();
};

const scrollToTop = (): void => {
  window.scrollTo({ top: 0, behavior: "smooth" });
};
</script>