export type FilterField = "actual" | "date" | "amount" | "description" | "accountId" | "categoryId" | "hasAttachments";

export type FilterOperator = "contains" | "equals" | "from" | "to";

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