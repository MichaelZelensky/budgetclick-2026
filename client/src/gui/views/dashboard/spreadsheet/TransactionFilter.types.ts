export type FilterField = "actual" | "date" | "amount" | "description" | "account" | "balance";

export type FilterOperator = "contains" | "equals";

export type FilterCondition = {
  field: FilterField;
  operator: FilterOperator;
  value: string;
};

export type FilterScope = "cached" | "all";

export type TransactionFilter = {
  scope: FilterScope;
  conditions: FilterCondition[];
};
