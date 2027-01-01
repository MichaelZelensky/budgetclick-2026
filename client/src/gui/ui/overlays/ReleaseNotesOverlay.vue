<template>
  <Modal
    v-if="openedReleaseNotes.length > 0"
    title="What's new"
    :primary-button-label="isTermsRequired ? 'Accept' : 'Mark as read'"
    secondary-button-label="Later"
    @ok="acceptReleaseNotes"
    @cancel="postponeReleaseNotes"
    @close="postponeReleaseNotes"
  >
    <div class="tw-my-3 tw-max-h-[60dvh] tw-overflow-y-auto">
      <section v-for="x in openedReleaseNotes" :key="x.version" class="tw-mb-3">
        <div class="tw-font-semibold">{{ x.title }}</div>
        <div class="tw-text-xs tw-opacity-75">{{ x.date }}</div>
        <ul class="tw-list-disc tw-pl-5">
          <li v-for="item in x.items" :key="item">{{ item }}</li>
        </ul>
      </section>
    </div>
    <p v-if="isTermsRequired" class="tw-my-3 tw-text-sm">
      By clicking Accept you agree to the <a :href="termsUrl" target="_blank" rel="noopener noreferrer">Terms of Use</a> and confirm you have read the <a :href="privacyUrl" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
    </p>
  </Modal>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Modal from "@/gui/ui/Modal.vue";
import { acceptReleaseNotes, getOpenedReleaseNotes, hasTermsToAccept, postponeReleaseNotes } from "@/state/release-notes";
import { siteLink } from "@/utils/link";

const termsUrl = siteLink("/terms", "release_notes_terms");
const privacyUrl = siteLink("/privacy", "release_notes_privacy");
const openedReleaseNotes = getOpenedReleaseNotes();
const isTermsRequired = computed(hasTermsToAccept);
</script>