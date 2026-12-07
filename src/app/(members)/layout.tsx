import { requireMember } from "@/lib/auth";

export default async function MembersLayout({ children }: { children: React.ReactNode }) {
  await requireMember();
  return children;
}
