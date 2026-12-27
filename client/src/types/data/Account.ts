import type { Entity } from "@/types/data/Entity";

export type Account = Entity & {
  /**
   * @pattern ^.+$
   */
  name: string;
  description: string;
  /**
   * @pattern ^.+$
   */
  currency: string;
  /**
   * @minimum 0
   * @maximum 18
   */
  decimals: number;
  currentBalance: number;
  defaultCurrency?: true;
  lastUsed?: true;
};