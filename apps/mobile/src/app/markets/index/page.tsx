"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import IndexScreen from "@/ui/screens/IndexScreen";

/**
 * Routing only, and the same trick the asset page uses: under
 * `output: "export"` a dynamic segment needs `generateStaticParams`, so the
 * slug travels as a query parameter here and as a path segment on the web.
 *
 * The index list *is* fixed and known at build time, so `generateStaticParams`
 * would have worked here where it cannot for assets. A query parameter is
 * still the better answer: it keeps one route rather than one per index, it
 * matches what the asset page already does, and adding an index to
 * `INDICES.stocks` then needs no second thought about rebuilding routes.
 */
function Route() {
  const query = useSearchParams();
  return <IndexScreen slug={query.get("slug") ?? ""} />;
}

export default function Page() {
  // `useSearchParams` suspends during prerender, and a static export
  // prerenders everything. Without a boundary the build fails rather than the
  // page.
  return <Suspense><Route /></Suspense>;
}
