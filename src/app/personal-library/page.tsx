import { redirect } from "next/navigation";

export default function PersonalLibraryRedirectPage() {
  redirect("/settings");
}
