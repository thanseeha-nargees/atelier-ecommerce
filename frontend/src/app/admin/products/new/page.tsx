import type { Metadata } from "next";
import { AdminNewProductForm } from "@/components/admin/AdminNewProductForm";

export const metadata: Metadata = {
  title: "Add Product — ATELIER Admin",
  description: "Create a new product in the ATELIER catalog.",
};

export default function AdminNewProductPage() {
  return <AdminNewProductForm />;
}
