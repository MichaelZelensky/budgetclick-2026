import type { Entity } from "@/types/data/Entity";

export type TransactionDirection = "in" | "out";

export type TransactionAttachment = {
  id: string;
  isDeleted?: true;
};

export type GeoLocation = {
  lat: number;
  lng: number;
};

export type Transaction = Entity & {
  direction: TransactionDirection;
  amount: number;
  accountId: string;
  categoryId?: string;
  contractorId?: string;
  description: string;
  comment?: string;
  datetime: string;
  attachments: TransactionAttachment[];
  isActual: boolean;
  recurrenceId?: string;
  geoLocation?: GeoLocation;
};