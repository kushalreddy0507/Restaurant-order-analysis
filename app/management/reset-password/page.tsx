import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/AuthForms";

export const metadata = { title: "Reset password | Mise Restaurant Studio" };
export default function ResetPasswordPage() { return <Suspense fallback={null}><ResetPasswordForm /></Suspense>; }
