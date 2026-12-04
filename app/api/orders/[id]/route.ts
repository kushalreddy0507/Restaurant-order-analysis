import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { api } from "@/lib/api";
import { invalidateAnalytics } from "@/lib/analytics";
import { invalidateOrders } from "@/lib/order-data";

const STATUSES = [
  "PENDING",
  "PREPARING",
  "SERVED",
  "COMPLETED",
  "CANCELLED",
] as const;

const updateSchema = z.object({
  status: z.enum(STATUSES),
});

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  return api(async () => {
    await requireUser();
    const { id } = await params;
    const parsed = updateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    }

    const order = await prisma.order.update({
      where: { id },
      data: {
        status: parsed.data.status,
        completedAt:
          parsed.data.status === "COMPLETED"
            ? new Date()
            : parsed.data.status === "CANCELLED"
              ? null
              : undefined,
      },
    });

    invalidateAnalytics();
    invalidateOrders();

    return NextResponse.json({
      order: { id: order.id, status: order.status },
    });
  });
}
