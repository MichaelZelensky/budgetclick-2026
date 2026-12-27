import { beforeEach, describe, expect, it } from "vitest";
import { assertDefaultCurrency, ensureDefaultCurrency, ensureLastUsed, findDefaultCurrency, findInitialAccount, getDefaultCurrency, markLastUsed } from "@/utils/account";
import { getState, initializeState } from "@/state/state";
import type { Account } from "@/types/data/Account";

const createAccount = (id: string, currency: string, overrides: Partial<Account> = {}): Account => ({
    id,
    name: `Account ${id}`,
    description: "",
    currency,
    decimals: 2,
    currentBalance: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    isDeleted: false,
    ...overrides,
});

const flags = (accounts: Account[]) => accounts.map(x => x.defaultCurrency);

describe("account utils", () => {
    beforeEach(() => {
        initializeState();
    });

    describe("findDefaultCurrency", () => {
        it("returns the currency of the flagged account", () => {
            const accounts = [createAccount("a1", "USD"), createAccount("a2", "EUR", { defaultCurrency: true })];
            expect(findDefaultCurrency(accounts)).toBe("EUR");
        });

        it("ignores deleted accounts", () => {
            const accounts = [createAccount("a1", "USD", { defaultCurrency: true, isDeleted: true })];
            expect(findDefaultCurrency(accounts)).toBeUndefined();
        });
    });

    describe("getDefaultCurrency", () => {
        it("returns an empty string when accounts are not loaded", () => {
            expect(getDefaultCurrency()).toBe("");
        });

        it("reads the default currency from state", () => {
            getState().referenceData.accounts = {
                metadata: {
                    schemaVersion: 1,
                    version: 1,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                    updatedBy: "client-123",
                },
                accounts: [createAccount("a1", "USD", { defaultCurrency: true })],
            };
            expect(getDefaultCurrency()).toBe("USD");
        });
    });

    describe("ensureDefaultCurrency", () => {
        it("flags all accounts with the preferred currency and clears the others", () => {
            const accounts = [
                createAccount("a1", "USD", { defaultCurrency: true }),
                createAccount("a2", "EUR"),
                createAccount("a3", "EUR"),
            ];
            const result = ensureDefaultCurrency(accounts, "EUR");
            expect(flags(result)).toEqual([undefined, true, true]);
            expect(result[0]).not.toHaveProperty("defaultCurrency");
        });

        it("falls back to the first active account", () => {
            const accounts = [
                createAccount("a1", "EUR", { isDeleted: true }),
                createAccount("a2", "USD"),
                createAccount("a3", "EUR"),
            ];
            expect(flags(ensureDefaultCurrency(accounts, "GBP"))).toEqual([undefined, true, undefined]);
        });

        it("does not mutate the input", () => {
            const accounts = [createAccount("a1", "USD")];
            ensureDefaultCurrency(accounts);
            expect(accounts[0].defaultCurrency).toBeUndefined();
        });

        it("accepts an empty list", () => {
            expect(ensureDefaultCurrency([])).toEqual([]);
        });
    });

    describe("assertDefaultCurrency", () => {
        it.each([
            ["an empty list", []],
            ["only deleted accounts", [createAccount("a1", "USD", { isDeleted: true })]],
            ["all default currency accounts flagged", [
                createAccount("a1", "USD", { defaultCurrency: true }),
                createAccount("a2", "USD", { defaultCurrency: true }),
                createAccount("a3", "EUR"),
            ]],
        ])("accepts %s", (_, accounts) => {
            expect(() => assertDefaultCurrency(accounts)).not.toThrow();
        });

        it.each([
            ["no flagged account", [createAccount("a1", "USD")]],
            ["a partially flagged currency", [
                createAccount("a1", "USD", { defaultCurrency: true }),
                createAccount("a2", "USD"),
            ]],
            ["two default currencies", [
                createAccount("a1", "USD", { defaultCurrency: true }),
                createAccount("a2", "EUR", { defaultCurrency: true }),
            ]],
        ])("rejects %s", (_, accounts) => {
            expect(() => assertDefaultCurrency(accounts)).toThrow("Invalid default currency accounts");
        });
    });

    describe("findInitialAccount", () => {
        it("selects the last used account", () => {
            const accounts = [createAccount("a1", "USD"), createAccount("a2", "USD", { lastUsed: true })];
            expect(findInitialAccount(accounts)?.id).toBe("a2");
        });

        it("falls back to the first active account", () => {
            const accounts = [createAccount("a1", "USD", { isDeleted: true, lastUsed: true }), createAccount("a2", "USD")];
            expect(findInitialAccount(accounts)?.id).toBe("a2");
        });

        it("returns undefined for an empty list", () => {
            expect(findInitialAccount([])).toBeUndefined();
        });
    });

    describe("ensureLastUsed", () => {
        it("flags the first active account when none is flagged", () => {
            const accounts = [createAccount("a1", "USD", { isDeleted: true }), createAccount("a2", "USD")];
            expect(ensureLastUsed(accounts).map(x => x.lastUsed)).toEqual([undefined, true]);
        });

        it("keeps the flagged account", () => {
            const accounts = [createAccount("a1", "USD"), createAccount("a2", "USD", { lastUsed: true })];
            expect(ensureLastUsed(accounts).map(x => x.lastUsed)).toEqual([undefined, true]);
        });

        it("accepts an empty list", () => {
            expect(ensureLastUsed([])).toEqual([]);
        });
    });

    describe("markLastUsed", () => {
        it("moves the flag to the given account", () => {
            const accounts = [createAccount("a1", "USD", { lastUsed: true, defaultCurrency: true }), createAccount("a2", "USD")];
            const result = markLastUsed(accounts, "a2");
            expect(result.map(x => x.lastUsed)).toEqual([undefined, true]);
            expect(result[0]).not.toHaveProperty("lastUsed");
            expect(result[0]?.defaultCurrency).toBe(true);
            expect(accounts[0]?.lastUsed).toBe(true);
        });
    });
});