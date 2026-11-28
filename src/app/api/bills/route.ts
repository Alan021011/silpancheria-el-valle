import { body, fail, ok } from "@/lib/api/respond";
import { staffUpdate } from "@/lib/api/staff";
import { requireOrderAccess, requireRole, requireSessionAccess } from "@/lib/auth/actor";
import { payBill, type BillTarget, type PaymentInput } from "@/lib/state/billing";
import { DomainError, type Bill } from "@/lib/state/model";

/** Records how an account was paid. No money moves through the app. */
export async function POST(req: Request) {
  try {
    const { target, payments } = await body<{ target: BillTarget; payments: PaymentInput[] }>(req);
    if (target?.kind !== "mesa" && target?.kind !== "llevar") throw new DomainError("Cuenta inválida");
    let bill: Bill | undefined;
    await staffUpdate(req, (s, actor, now) => {
      requireRole(actor, "admin", "waiter");
      if (target.kind === "mesa") requireSessionAccess(s, actor, target.session_id);
      else requireOrderAccess(s, actor, target.order_id);
      const r = payBill(s, target, payments ?? [], actor.id, now);
      bill = r.bill;
      return { state: r.state, action: "cobro", target: r.bill.id };
    });
    return ok(bill, 201);
  } catch (e) {
    return fail(e);
  }
}
