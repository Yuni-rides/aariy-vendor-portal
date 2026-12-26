import { http } from "@/shared/api/http";
import { fileUrl } from "@/shared/lib/file-url";
import type {
  MonthSoFar,
  PayoutBlock,
  Statement,
  StatementList,
  StatementStatus,
  StatementTotals,
} from "./statements.types";

/**
 * Statement APIs (permission STATEMENTS). Only statements Aariy has issued are listed.
 *
 *   GET /seller/statements            newest month first, with what is paid
 *   GET /seller/statements/preview    this month so far
 *   GET /seller/statements/:id/pdf    link to the PDF
 */

type ApiResult<T> = { status: boolean; message: string; data?: T };

type ApiTotals = {
  year: number;
  month: number;
  grossSalesMinor: number;
  refundsMinor: number;
  commissionMinor: number;
  serviceFeeMinor: number;
  taxMinor: number;
  netPayoutMinor: number;
};

type ApiStatement = ApiTotals & {
  id: string;
  issuedAt: string;
  hasPdf: boolean;
  orderCount: number;
  payment: { status: StatementStatus; dueMinor: number; paidOn: string | null; reference: string | null };
};

type ApiList = {
  data: ApiStatement[];
  payout: { balanceMinor: number; blockedBy: PayoutBlock[] };
};

/** Money is in paisa on the API and in rupees on these screens. */
const PAISA = 100;
/** Four years of statements in one go. */
const MAX_STATEMENTS = 48;

const totalsFrom = (t: ApiTotals): StatementTotals & { month: string } => ({
  month: `${t.year}-${String(t.month).padStart(2, "0")}-01`,
  grossSales: t.grossSalesMinor / PAISA,
  refunds: t.refundsMinor / PAISA,
  commission: t.commissionMinor / PAISA,
  serviceFee: t.serviceFeeMinor / PAISA,
  tax: t.taxMinor / PAISA,
  netPayout: t.netPayoutMinor / PAISA,
});

const statementFrom = (s: ApiStatement): Statement => ({
  ...totalsFrom(s),
  id: s.id,
  orderCount: s.orderCount,
  status: s.payment.status,
  due: s.payment.dueMinor / PAISA,
  issuedAt: s.issuedAt,
  hasPdf: s.hasPdf,
  paidOn: s.payment.paidOn,
  paymentReference: s.payment.reference,
});

export const statementsApi = {
  list: async (): Promise<StatementList> => {
    const res = await http.get<ApiResult<ApiList>>("/seller/statements", {
      params: { page: 1, limit: MAX_STATEMENTS },
    });
    const body = res.data.data;
    return {
      statements: (body?.data ?? []).map(statementFrom),
      payout: {
        balance: (body?.payout.balanceMinor ?? 0) / PAISA,
        blockedBy: body?.payout.blockedBy ?? [],
      },
    };
  },

  monthSoFar: async (): Promise<MonthSoFar | null> => {
    const res = await http.get<ApiResult<ApiTotals>>("/seller/statements/preview");
    return res.data.data ? totalsFrom(res.data.data) : null;
  },

  pdfUrl: async (id: string): Promise<string | null> => {
    const res = await http.get<ApiResult<{ url: string }>>(`/seller/statements/${id}/pdf`);
    return fileUrl(res.data.data?.url);
  },
};
