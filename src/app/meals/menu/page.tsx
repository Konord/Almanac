import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppFrame, LoadingOutline } from "@/components/ui";
import { requireHousehold } from "@/lib/household";

/**
 * The Menu tab (saved meals) is gone: there are only dishes now (Connor,
 * 2026-12-15). Old links go to Dishes.
 */
export default function MenuPage() {
  return (
    <AppFrame section="meals">
      <Suspense fallback={<LoadingOutline />}>
        <Forward />
      </Suspense>
    </AppFrame>
  );
}

async function Forward(): Promise<never> {
  await requireHousehold();
  redirect("/meals/library");
}
