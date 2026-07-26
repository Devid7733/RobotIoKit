import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { toClientErrorMessage } from "@/lib/apiError";
import { getHybridProductRecommendations } from "@/services/productService";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0"
};

export async function GET(request, { params }) {
  try {
    const { productId } = await params;
    const session = await auth();
    const { searchParams } = new URL(request.url);
    const products = await getHybridProductRecommendations({
      productId,
      userId: session?.user?.role === "CUSTOMER" ? session.user.id : null,
      limit: searchParams.get("limit")
    });

    return NextResponse.json(
      {
        ok: true,
        data: products
      },
      {
        headers: PRIVATE_NO_STORE_HEADERS
      }
    );
  } catch (error) {
    const status = error?.status || 500;

    return NextResponse.json(
      {
        ok: false,
        message: toClientErrorMessage(error, "Unable to load recommendations.")
      },
      {
        status,
        headers: PRIVATE_NO_STORE_HEADERS
      }
    );
  }
}
