import { MenuView } from "@/components/MenuView";
import { getSession } from "@/lib/session";

export const metadata = { title: "Menu — Mise" };

export default async function MenuPage() {
  const user = await getSession();
  return <MenuView canManage={user?.role !== "STAFF"} />;
}
