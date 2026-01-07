// app/reports/page.tsx
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function ReportsIndexPage() {
  redirect("/portal");
}
