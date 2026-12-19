<template>
  <main>
    <h1>{{ contractor.name }}</h1>

    <p>{{ contractor.description }}</p>

    <ButtonGroup>
      <LiteButton @click="edit" variant="primary">
        Edit
      </LiteButton>
      <LiteButton @click="back">
        Back
      </LiteButton>
    </ButtonGroup>
  </main>
</template>

<script setup lang="ts">
import { useRoute, useRouter } from "vue-router";
import ButtonGroup from "@/gui/ui/ButtonGroup.vue";
import LiteButton from "@/gui/ui/LiteButton.vue";
import { getState } from "@/state/state";

const route = useRoute();
const router = useRouter();
const contractorsStorage = getState().referenceData.contractors;

if (contractorsStorage === null) {
  throw new Error("Contractors have not been initialized");
}

const contractor = contractorsStorage.contractors.find(x => x.id === route.params.id);

if (!contractor) {
  throw new Error("Contractor not found");
}

const edit = () => {
  router.push(`/contractors/${contractor.id}/edit`);
};

const back = () => {
  router.push("/contractors");
};
</script>