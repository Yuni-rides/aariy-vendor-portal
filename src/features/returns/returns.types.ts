/** A return case on one of the seller's sub-orders. Amounts are minor units: 500000 = PKR 5,000. */
export type ReturnStatus =
  | "REQUESTED"
  | "AWAITING_SELLER_RESPONSE"
  | "AWAITING_HUB_CHECK"
  | "AWAITING_DECISION"
  | "APPROVED_FULL"
  | "APPROVED_PARTIAL"
  | "REJECTED"
  | "REFUNDED"
  | "CLOSED"
  | "CANCELLED";

export type ReturnReason = "WRONG_SIZE" | "DAMAGED" | "NOT_AS_DESCRIBED" | "OTHER";

export type ReturnTab = "NEEDS_RESPONSE" | "OPEN" | "APPROVED" | "CLOSED";

/** One card in the list (GET /seller/returns). */
export type ReturnRow = {
  caseNumber: string;
  subOrderNumber: string;
  status: ReturnStatus;
  reason: ReturnReason | string;
  responseDueAt: string | null;
  items: { name: string; size: string | null; quantity: number }[];
};

export type ReturnItem = {
  orderLineId: string;
  name: string;
  size: string | null;
  color: string | null;
  quantity: number;
  unitPriceMinor: number;
};

export type ReturnAttachment = { fileId: string; contentType: string; url: string };

/** Who wrote a message: BUYER, SELLER_MEMBER (you) or STAFF (Aariy). */
export type ReturnMessage = {
  from: string;
  body: string | null;
  at: string;
  attachments: ReturnAttachment[];
};

/** GET /seller/returns/:caseNumber */
export type ReturnDetail = {
  caseNumber: string;
  subOrderNumber: string;
  status: ReturnStatus;
  reason: ReturnReason | string;
  details: string | null;
  requestedAt: string;
  responseDueAt: string | null;
  respondedAt: string | null;
  canRespond: boolean;
  /** Aariy's decision; null until decided. */
  decision: { note: string | null; at: string } | null;
  items: ReturnItem[];
  messages: ReturnMessage[];
};

export type ReturnMeta = { page: number; limit: number; total: number };

export type ReturnResult = { success: boolean; message: string };
