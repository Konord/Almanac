import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppFrame, LoadingOutline } from "@/components/ui";
import { requireHousehold } from "@/lib/household";

/**
 * Backup meals are gone: Meals is just dishes now (Connor,
 * 2026-12-15). Old links go to Dishes.
 */
export default function BackupsPage() {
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
