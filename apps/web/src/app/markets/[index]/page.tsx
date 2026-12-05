"use client";

import { use } from "react";
import IndexScreen from "@/ui/screens/IndexScreen";

/**
 * Routing only. The screen moved to `packages/ui/src/screens/IndexScreen.tsx`
 * when the device build gained an index page of its own — it was portable all
 * along, and being web-only was the whole reason a card on the phone drew its
 * figures and could not be opened.
 *
 * Here the slug is a path segment; in the static export it is a query
 * parameter. `indexHref` in `routing.tsx` is what keeps every link honest
 * about which.
 */
export default function Page({ params }: { params: Promise<{ index: string }> }) {
  const { index } = use(params);
  return <IndexScreen slug={index} />;
}
