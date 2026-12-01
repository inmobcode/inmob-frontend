import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PlanGate } from "@/components/billing/upgrade";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("guestReviews") };
}

export default function ReviewsLayout({ children }: { children: React.ReactNode }) {
  return <PlanGate feature="reviews">{children}</PlanGate>;
}
