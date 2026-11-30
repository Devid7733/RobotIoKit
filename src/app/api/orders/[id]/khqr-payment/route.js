import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { adminCustomerForbiddenResponse, isAdminSession } from "@/lib/roleAccess";
import {
  assertOrderOwnedBy,
  expireKhqrPayment,
  getKhqrPaymentOrder,
  verifyKhqrPaymentWithBakong
} from "@/modules/order/order.service";
import { getClientIp, rateLimitAll, tooManyRequestsResponse } from "@/lib/rateLimit";
import { toClientErrorMessage } from "@/lib/apiError";

export const maxDuration = 20;

export async function PATCH(request, { params }) {
  try {
    const session = await auth();

    if (isAdminSession(session)) {
      return adminCustomerForbiddenResponse();
    }

    if (!session?.user?.id) {
      return NextResponse.json({ ok: false, message: "Unauthorized." }, { status: 401 });
    }

    const allowed = await rateLimitAll([
      { key: `khqr:ip:${getClientIp(request)}`, limit: 30 },
      { key: `khqr:user:${session.user.id}`, limit: 30 }
    ]);

    if (!allowed) {
      return tooManyRequestsResponse(NextResponse);
    }

    const routeParams = await params;

    // Check ownership before anything generates or stores a QR for this order.
    await assertOrderOwnedBy(routeParams.id, session.user.id);
    const existingOrder = await getKhqrPaymentOrder(routeParams.id, { userId: session.user.id });

    if (existingOrder.payment?.status === "PAID") {
      return NextResponse.json({ ok: true, data: existingOrder });
    }

    if (existingOrder.payment?.status === "EXPIRED" || existingOrder.payment?.status === "FAILED") {
      return NextResponse.json(
        { ok: false, message: "Payment expired. Please place your order again." },
        { status: 410 }
      );
    }

    if (
      existingOrder.payment?.status === "UNPAID" &&
      existingOrder.payment?.paymentExpiresAt &&
      new Date(existingOrder.payment.paymentExpiresAt).getTime() <= Date.now()
    ) {
      await expireKhqrPayment(routeParams.id, { actorName: "System" });
      return NextResponse.json(
        { ok: false, message: "Payment expired. Please place your order again." },
        { status: 410 }
      );
    }

    const order = await verifyKhqrPaymentWithBakong(routeParams.id);

    return NextResponse.json({ ok: true, data: order });
  } catch (error) {
    const status = error?.status || 500;

    return NextResponse.json(
      {
        ok: false,
        paid: false,
        message: toClientErrorMessage(error, "Unable to verify KHQR payment.")
      },
      { status }
    );
  }
}
