import type { Metadata } from "next";
import RestaurantManagementApp from "@/components/management/RestaurantManagementApp";

export const metadata: Metadata = {
  title: "Restaurant Management | Restaurant Order Analysis",
  description: "Restaurant menu, reservations, ordering, inventory, and sales analytics.",
};

export default function ManagementPage() {
  return <RestaurantManagementApp />;
}
