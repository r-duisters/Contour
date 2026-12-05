import { NextRequest, NextResponse } from "next/server";
import { deps } from "@/lib/deps";
import { deleteTransaction, getTransaction, updateTransaction } from "@/data/services/transactions";
import { NotFoundError, RequestFailedError } from "@/data/errors";
import { serializeTx, TxPatch } from "../../portfolios/tx";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { store } = deps();
  try {
    return NextResponse.json({ transaction: serializeTx(await getTransaction(store, id)) });
  } catch (e) {
    if (e instanceof NotFoundError) return NextResponse.json({ error: e.message }, { status: 404 });
    throw e;
  }
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = TxPatch.safeParse(await req.json());
  if (!body.success) return NextResponse.json({ error: body.error.flatten() }, { status: 400 });
  const { store, net } = deps();
  // The service checks the row exists and converts the figures, so the two
  // failures a caller can act on are mapped here: an unknown id is a 404, and
  // no exchange rate to convert with is a 503. Anything else is a real 500.
  let updated;
  try {
    updated = await updateTransaction(store, net, id, body.data);
  } catch (e) {
    if (e instanceof NotFoundError) return NextResponse.json({ error: e.message }, { status: 404 });
    if (e instanceof RequestFailedError) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
  return NextResponse.json({ transaction: serializeTx(updated) });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { store } = deps();
  // Unlike PATCH above, this maps nothing: an unknown id throws uncaught,
  // same as the Prisma `delete` this replaces, and Next turns that into a
  // 500. PATCH gained a 404 because its service reads the row first; a
  // delete has no such read, and inventing one would change behaviour no
  // screen has asked to change.
  await deleteTransaction(store, id);
  return NextResponse.json({ ok: true });
}
