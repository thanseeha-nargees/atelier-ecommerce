import type { Metadata } from "next";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export const metadata: Metadata = {
  title: "Admin Dashboard — ATELIER",
  description: "ATELIER house administration dashboard.",
};

export default function AdminDashboardPage() {
  return <AdminDashboardClient />;
}
