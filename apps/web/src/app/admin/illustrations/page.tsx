import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAdminEnabled } from "@/lib/admin/auth";
import { IllustrationLab } from "./illustration-lab";

// The password is a runtime setting, unknown to `next build`.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Fabulo – Essais d’illustrations",
  robots: { index: false, follow: false },
};

/** Hidden: nothing links here, and it does not exist unless FABULO_ADMIN_PASSWORD is set. */
export default function IllustrationLabPage() {
  if (!isAdminEnabled()) {
    notFound();
  }

  return <IllustrationLab />;
}
