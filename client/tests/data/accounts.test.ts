import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
import CreateAccount from "@/gui/views/accounts/CreateAccount.vue";
import EditAccount from "@/gui/views/accounts/EditAccount.vue";
import { saveReferenceData } from "@/data-flow";
import { initializeState, getState } from "@/state/state";
import { ReferenceDataKey } from "@/types/AppState";
import validateAccount from "@/validators/default/Account.js";
import { createTransaction } from "@/transaction";
import { getCurrentBalance, rebuildBalances } from "@/balance";
import { rebuildStatistics } from "@/stats";

vi.mock("@/state/loading", () => ({
  setLoadingOn: vi.fn(() => "loading-id"),
  setLoadingOff: vi.fn(),
  withLoading: vi.fn(async (action: () => Promise<unknown>) => action()),
}));

vi.mock("@/data-flow", () => ({
  saveReferenceData: vi.fn(),
}));

vi.mock("@/transaction", () => ({
  createTransaction: vi.fn(),
}));

vi.mock("@/balance", () => ({
  getCurrentBalance: vi.fn(),
  rebuildBalances: vi.fn(),
}));

vi.mock("@/stats", () => ({
  rebuildStatistics: vi.fn(),
}));

vi.mock("@/state/loading", () => ({
  setLoadingOn: vi.fn(() => "loading-id"),
  setLoadingOff: vi.fn(),
  withLoading: vi.fn(async (action: () => Promise<unknown>) => action()),
}));

const createTestRouter = () => createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: "/accounts",
      component: { template: "<div>Accounts</div>" },
    },
    {
      path: "/accounts/:id",
      component: { template: "<div>Account</div>" },
    },
    {
      path: "/accounts/:id/edit",
      component: EditAccount,
    },
  ],
});

const createInputStub = () => ({
  props: ["modelValue", "type", "error"],
  emits: ["update:modelValue"],
  template: `
    <div>
      <input
        :value="modelValue"
        @input="$emit('update:modelValue', type === 'number' ? Number($event.target.value) : $event.target.value)"
      />
      <p v-if="error" class="error">{{ error }}</p>
    </div>
  `,
});

const createGlobalStubs = () => ({
  LiteInputField: createInputStub(),
  LiteButton: {
    emits: ["click"],
    template: `
      <button @click="$emit('click')">
        <slot />
      </button>
    `,
  },
  ButtonGroup: {
    template: "<div><slot /></div>",
  },
});

const mountCreateAccount = async () => {
  const router = createTestRouter();

  await router.push("/accounts");
  await router.isReady();

  return mount(CreateAccount, {
    global: {
      plugins: [router],
      stubs: createGlobalStubs(),
    },
  });
};

const mountEditAccount = async (id: string) => {
  const router = createTestRouter();

  await router.push(`/accounts/${id}/edit`);
  await router.isReady();

  return mount(EditAccount, {
    global: {
      plugins: [router],
      stubs: createGlobalStubs(),
    },
  });
};

describe("accounts CRUD", () => {
  beforeEach(() => {
    initializeState();

    getState().settings = {
      schemaVersion: 1,
      storage: "-",
      clientId: "client-123",
    };

    getState().manifest = {
      schemaVersion: 1,
      version: 1,
      createdAt: "2026-08-23T00:00:00.000Z",
      updatedAt: "2026-08-23T00:00:00.000Z",
      updatedBy: "client-123",
      references: {
        accounts: {
          objectKey: "accounts",
          version: 1,
        },
        categories: {
          objectKey: "categories",
          version: 1,
        },
        contractors: {
          objectKey: "contractors",
          version: 1,
        },
      },
    };

    getState().referenceData.accounts = {
      metadata: {
        schemaVersion: 1,
        version: 1,
        createdAt: "2026-08-23T00:00:00.000Z",
        updatedAt: "2026-08-23T00:00:00.000Z",
        updatedBy: "client-123",
      },
      accounts: [],
    };

    vi.clearAllMocks();
    vi.mocked(getCurrentBalance).mockResolvedValue(1000);
    vi.mocked(createTransaction).mockResolvedValue();
    vi.mocked(rebuildBalances).mockResolvedValue();
    vi.mocked(rebuildStatistics).mockResolvedValue();
  });

  it("creates valid account data", async () => {
    const wrapper = await mountCreateAccount();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("Cash");
    await inputs[1].setValue("Cash account");
    await inputs[2].setValue("USD");
    await inputs[4].setValue("8");
    await inputs[5].setValue("1000");

    await wrapper.find("button").trigger("click");

    expect(saveReferenceData).toHaveBeenCalledOnce();

    const call = vi.mocked(saveReferenceData).mock.calls[0][0];

    expect(call.key).toBe(ReferenceDataKey.Accounts);
    expect(call.data.accounts).toHaveLength(1);

    const account = call.data.accounts[0];

    expect(validateAccount(account)).toBe(true);

    expect(account).toMatchObject({
      name: "Cash",
      description: "Cash account",
      currency: "USD",
      decimals: 8,
      defaultCurrency: true,
      currentBalance: 1000,
      isDeleted: false,
    });

    expect(account.id).toEqual(expect.any(String));
    expect(account.createdAt).toEqual(expect.any(String));
    expect(account.updatedAt).toEqual(expect.any(String));
  });

  it("creates an account with 2 decimals by default", async () => {
    const wrapper = await mountCreateAccount();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("Cash");
    await inputs[2].setValue("USD");

    await wrapper.find("button").trigger("click");

    expect(saveReferenceData).toHaveBeenCalledOnce();

    const call = vi.mocked(saveReferenceData).mock.calls[0][0];

    expect(call.data.accounts[0].decimals).toBe(2);
  });

  it("trims account name and currency on create", async () => {
    const wrapper = await mountCreateAccount();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("  Cash  ");
    await inputs[2].setValue("  usd  ");

    await wrapper.find("button").trigger("click");

    expect(saveReferenceData).toHaveBeenCalledOnce();

    const account = vi.mocked(saveReferenceData).mock.calls[0][0].data.accounts[0];

    expect(account.name).toBe("Cash");
    expect(account.currency).toBe("usd");
    expect(validateAccount(account)).toBe(true);
  });

  it("moves the default currency to a new account when selected", async () => {
    getState().referenceData.accounts!.accounts = [{
      id: "account-123",
      name: "Cash",
      description: "",
      currency: "USD",
      decimals: 2,
      currentBalance: 0,
      defaultCurrency: true,
      createdAt: "2026-08-23T00:00:00.000Z",
      updatedAt: "2026-08-23T00:00:00.000Z",
      isDeleted: false,
    }];

    const wrapper = await mountCreateAccount();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("Bank");
    await inputs[2].setValue("EUR");
    await inputs[3].setValue(true);
    await wrapper.find("button").trigger("click");

    const accounts = vi.mocked(saveReferenceData).mock.calls[0][0].data.accounts;

    expect(accounts.map(x => x.defaultCurrency)).toEqual([undefined, true]);
  });

  it("does not show required errors before the first save attempt", async () => {
    const wrapper = await mountCreateAccount();

    expect(wrapper.find(".error").exists()).toBe(false);
  });

  it("does not create an account without name and currency", async () => {
    const wrapper = await mountCreateAccount();

    await wrapper.find("button").trigger("click");

    expect(wrapper.findAll(".error").map(x => x.text())).toEqual([
      "Name is required",
      "Currency is required",
    ]);
    expect(saveReferenceData).not.toHaveBeenCalled();
  });

  it("does not create an account with whitespace-only name and currency", async () => {
    const wrapper = await mountCreateAccount();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("   ");
    await inputs[2].setValue("   ");

    await wrapper.find("button").trigger("click");

    expect(wrapper.findAll(".error").map(x => x.text())).toEqual([
      "Name is required",
      "Currency is required",
    ]);
    expect(saveReferenceData).not.toHaveBeenCalled();
  });

  it("clears the required error once the field is filled in", async () => {
    const wrapper = await mountCreateAccount();

    await wrapper.find("button").trigger("click");

    expect(wrapper.findAll(".error")).toHaveLength(2);

    await wrapper.findAll("input")[0].setValue("Cash");

    expect(wrapper.findAll(".error").map(x => x.text())).toEqual(["Currency is required"]);
  });

  it.each(["19", "-1", "1.5"])("does not create an account with invalid decimals %s", async value => {
    const wrapper = await mountCreateAccount();
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("Cash");
    await inputs[2].setValue("USD");
    await inputs[4].setValue(value);

    expect(wrapper.find(".error").text()).toBe("Decimals must be an integer between 0 and 18");

    await wrapper.find("button").trigger("click");

    expect(saveReferenceData).not.toHaveBeenCalled();
  });

  it("updates account data and corrects the current balance", async () => {
    const account = {
      id: "account-123",
      name: "Cash",
      description: "Cash account",
      currency: "USD",
      decimals: 2,
      currentBalance: 1000,
      defaultCurrency: true as const,
      createdAt: "2026-08-23T00:00:00.000Z",
      updatedAt: "2026-08-23T00:00:00.000Z",
      isDeleted: false,
    };

    getState().referenceData.accounts = {
      ...getState().referenceData.accounts!,
      accounts: [account],
    };

    vi.mocked(getCurrentBalance)
      .mockResolvedValueOnce(1000)
      .mockResolvedValueOnce(2500);

    const wrapper = await mountEditAccount(account.id);
    const inputs = wrapper.findAll("input");

    await inputs[0].setValue("Bank");
    await inputs[1].setValue("Bank account");
    await inputs[4].setValue("8");
    await inputs[5].setValue("2500");
    await inputs[6].setValue("2000");

    await wrapper.find("button").trigger("click");
    await flushPromises();

    expect(saveReferenceData).toHaveBeenCalledOnce();

    const call = vi.mocked(saveReferenceData).mock.calls[0][0];

    expect(call.key).toBe(ReferenceDataKey.Accounts);
    expect(call.data.accounts).toHaveLength(1);

    const updatedAccount = call.data.accounts[0];

    expect(validateAccount(updatedAccount)).toBe(true);

    expect(updatedAccount).toMatchObject({
      id: account.id,
      name: "Bank",
      description: "Bank account",
      currency: "USD",
      decimals: 8,
      defaultCurrency: true,
      currentBalance: 2500,
      createdAt: account.createdAt,
      isDeleted: false,
    });

    expect(updatedAccount.updatedAt).not.toBe(account.updatedAt);
    expect(rebuildStatistics).toHaveBeenCalledOnce();
    expect(rebuildBalances).toHaveBeenCalledOnce();
    expect(createTransaction).toHaveBeenCalledWith({
      direction: "out",
      amount: 500,
      accountId: account.id,
      description: "Account balance correction",
      datetime: expect.any(String),
    });
  });

  it("does not create a correction transaction when the target balance matches", async () => {
    const account = {
      id: "account-123",
      name: "Cash",
      description: "Cash account",
      currency: "USD",
      decimals: 2,
      currentBalance: 1000,
      defaultCurrency: true as const,
      createdAt: "2026-08-23T00:00:00.000Z",
      updatedAt: "2026-08-23T00:00:00.000Z",
      isDeleted: false,
    };

    getState().referenceData.accounts = {
      ...getState().referenceData.accounts!,
      accounts: [account],
    };

    const wrapper = await mountEditAccount(account.id);
    const inputs = wrapper.findAll("input");

    await inputs[6].setValue("1000");
    await wrapper.find("button").trigger("click");

    expect(createTransaction).not.toHaveBeenCalled();
    expect(rebuildStatistics).not.toHaveBeenCalled();
    expect(rebuildBalances).not.toHaveBeenCalled();
  });

  it("trims account name on update", async () => {
    const account = {
      id: "account-123",
      name: "Cash",
      description: "Cash account",
      currency: "USD",
      decimals: 2,
      currentBalance: 1000,
      defaultCurrency: true as const,
      createdAt: "2026-08-23T00:00:00.000Z",
      updatedAt: "2026-08-23T00:00:00.000Z",
      isDeleted: false,
    };

    getState().referenceData.accounts = {
      ...getState().referenceData.accounts!,
      accounts: [account],
    };

    const wrapper = await mountEditAccount(account.id);

    await wrapper.findAll("input")[0].setValue("  Bank  ");
    await wrapper.find("button").trigger("click");

    expect(saveReferenceData).toHaveBeenCalledOnce();

    const updatedAccount = vi.mocked(saveReferenceData).mock.calls[0][0].data.accounts[0];

    expect(updatedAccount.name).toBe("Bank");
    expect(validateAccount(updatedAccount)).toBe(true);
  });

  it.each(["", "   "])("does not update an account with empty name %j", async value => {
    const account = {
      id: "account-123",
      name: "Cash",
      description: "Cash account",
      currency: "USD",
      decimals: 2,
      currentBalance: 1000,
      defaultCurrency: true as const,
      createdAt: "2026-08-23T00:00:00.000Z",
      updatedAt: "2026-08-23T00:00:00.000Z",
      isDeleted: false,
    };

    getState().referenceData.accounts = {
      ...getState().referenceData.accounts!,
      accounts: [account],
    };

    const wrapper = await mountEditAccount(account.id);

    expect(wrapper.find(".error").exists()).toBe(false);

    await wrapper.findAll("input")[0].setValue(value);
    await wrapper.find("button").trigger("click");

    expect(wrapper.find(".error").text()).toBe("Name is required");
    expect(saveReferenceData).not.toHaveBeenCalled();
    expect(createTransaction).not.toHaveBeenCalled();
  });

  it.each(["19", "-1", "1.5"])("does not update an account with invalid decimals %s", async value => {
    const account = {
      id: "account-123",
      name: "Cash",
      description: "Cash account",
      currency: "USD",
      decimals: 2,
      currentBalance: 1000,
      defaultCurrency: true as const,
      createdAt: "2026-08-23T00:00:00.000Z",
      updatedAt: "2026-08-23T00:00:00.000Z",
      isDeleted: false,
    };

    getState().referenceData.accounts = {
      ...getState().referenceData.accounts!,
      accounts: [account],
    };

    const wrapper = await mountEditAccount(account.id);
    const inputs = wrapper.findAll("input");

    await inputs[4].setValue(value);

    expect(wrapper.find(".error").text()).toBe("Decimals must be an integer between 0 and 18");

    await wrapper.find("button").trigger("click");

    expect(saveReferenceData).not.toHaveBeenCalled();
  });
});