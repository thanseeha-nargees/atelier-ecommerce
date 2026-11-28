import type { Metadata } from "next";
import { AdminProductsClient } from "@/components/admin/AdminProductsClient";

export const metadata: Metadata = {
  title: "Manage Products — ATELIER Admin",
  description: "Manage ATELIER products, pricing, stock, and imagery.",
};

export default function AdminProductsPage() {
  return <AdminProductsClient />;
}
