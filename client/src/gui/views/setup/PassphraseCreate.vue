<template>
  <main>
    <SetupProgress :step="3" />

    <h2>Set passphrase</h2>

    <p class="tw-mt-4">
      Your passphrase encrypts and decrypts BudgetClick storage. It is never stored by BudgetClick.
    </p>

    <label class="tw-mt-6 tw-block">
      Passphrase
      <LiteInputField
        v-model="passphrase"
        type="password"
        autocomplete="off"
        :error="passphraseError"
      />
    </label>

    <label class="tw-mt-4 tw-block">
      Confirm passphrase
      <LiteInputField
        v-model="confirmation"
        type="password"
        autocomplete="off"
        :error="confirmationError"
      />
      <span v-if="confirmation.length > 0 && passphrase === confirmation" class="tw-text-green-600">
        ✓ Passphrases match
      </span>
    </label>

    <ButtonGroup class="tw-mt-6">
      <LiteButton @click="save" variant="primary">
        Set passphrase
      </LiteButton>

      <LiteButton @click="router.push(getSettings().clientOnly ? '/setup/before-you-start' : '/setup/storage')">
        Back
      </LiteButton>
    </ButtonGroup>

    <InlineAlert variant="info" class="tw-mt-8">
      <p>
        <template v-if="getSettings().clientOnly">
          Keep your passphrase secret and safe. If you lose it, your data may be lost.
        </template>
        <template v-else>
          Keep your storage path and passphrase secret. If you lose either of them, your data will be lost.
        </template>
      </p>
      <p>
        Any passphrase works. For a strong one, use several unrelated words. Capitals, numbers and symbols also help.
      </p>
      <div class="tw-mt-8">
        <div class="tw-flex tw-gap-2" aria-hidden="true">
          <span
            v-for="segment in 3"
            :key="segment"
            class="tw-h-2 tw-flex-1 tw-rounded-full"
            :class="segment <= strength.level ? strength.barClass : 'tw-bg-zinc-700'"
          />
        </div>
        <p class="tw-mt-2 tw-text-zinc-400">
          Passphrase strength: {{ strength.label || "n/a" }}
        </p>
      </div>
    </InlineAlert>


    <Modal
      v-if="showWarning"
      title="Remember your passphrase"
      primary-button-label="OK"
      @ok="confirmSave"
      @close="showWarning = false"
    >
      <InlineAlert variant="warning">
        <p>
          <strong>Warning:</strong> This is the point of no return. After you continue, your data will be encrypted with this passphrase. If you lose the passphrase, your data may be permanently lost.
        </p>
      </InlineAlert>
      <a href="#" @click.prevent="printRecoveryInformation">
        Print recovery sheet
      </a>
    </Modal>

    <RecoverySheet
      :storage="storage"
      :passphrase="passphrase"
      :salt="salt"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import InlineAlert from "@/gui/ui/InlineAlert.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import LiteInputField from "@/gui/ui/LiteInputField.vue";
import Modal from "@/gui/ui/Modal.vue";
import RecoverySheet from "@/gui/RecoverySheet.vue";
import SetupProgress from "@/gui/SetupProgress.vue";
import { generateSalt, encodeBytes, saveSalt } from "@/encryption/salt";
import { initializeEncryptionKey } from "@/encryption/key";
import { initializeNewManifest } from "@/manifest";
import { initializeData } from "@/repository/data";
import { ensureBalanceData } from "@/balance";
import { getSettings } from "@/state/settings";
import { getSetupState } from "@/state/setup";
import { showError } from "@/state/error";
import { setLoadingOff, setLoadingOn } from "@/state/loading";
import { saveInitialStorageObjects } from "@/setup";

const characterPools = [
  { pattern: /\p{Ll}/u, size: 26 },
  { pattern: /\p{Lu}/u, size: 26 },
  { pattern: /\p{Nd}/u, size: 10 },
  { pattern: /[^\p{Ll}\p{Lu}\p{Nd}]/u, size: 33 },
];
const router = useRouter();
const passphrase = ref("");
const confirmation = ref("");
const salt = ref("");
const storage = getSettings().storage;
const showWarning = ref(false);
const isSubmitted = ref(false);

const strength = computed(() => {
  const characters = Array.from(passphrase.value);
  const poolSize = characterPools.filter(x => x.pattern.test(passphrase.value)).reduce((total, x) => total + x.size, 0);
  const effectiveLength = Math.min(characters.length, new Set(characters).size * 2);
  const bits = effectiveLength * Math.log2(poolSize || 1);
  if (characters.length === 0) {
    return { level: 0, label: "", barClass: "" };
  }
  if (bits < 60) {
    return { level: 1, label: "Basic", barClass: "tw-bg-zinc-400" };
  }
  return bits < 80 ? { level: 2, label: "Good", barClass: "tw-bg-sky-500" } : { level: 3, label: "Strong", barClass: "tw-bg-green-600" };
});

const passphraseError = computed(() => isSubmitted.value && passphrase.value === "" ? "Passphrase is required" : undefined);

const confirmationError = computed(() => {
  if (!isSubmitted.value) {
    return undefined;
  }
  if (confirmation.value === "") {
    return "Passphrase confirmation is required";
  }
  return passphrase.value !== confirmation.value ? "Passphrases do not match" : undefined;
});

const save = () => {
  isSubmitted.value = true;
  if (passphraseError.value !== undefined || confirmationError.value !== undefined) {
    return;
  }

  salt.value = encodeBytes(generateSalt());
  showWarning.value = true;
};

const confirmSave = async () => {
  showWarning.value = false;
  const loadingId = setLoadingOn();

  try {
    const generatedSalt = Uint8Array.from(
      atob(salt.value),
      character => character.charCodeAt(0),
    );

    await initializeEncryptionKey(passphrase.value, generatedSalt);
    await saveSalt(generatedSalt);
    await initializeNewManifest(getSettings().clientId);
    await initializeData();
    await ensureBalanceData();
    await saveInitialStorageObjects();

    const setupState = getSetupState();
    setupState.storageMode = null;
    setupState.recoveryPassphrase = passphrase.value;
    setupState.recoverySalt = salt.value;

    router.push("/setup/account");
  } catch (error) {
    showError(
      error instanceof Error
        ? error.message
        : "Failed to initialize encryption",
    );
  } finally {
    setLoadingOff(loadingId);
  }
};

const printRecoveryInformation = () => {
  window.print();
};
</script>