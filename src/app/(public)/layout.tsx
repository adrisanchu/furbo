import Link from "next/link";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/session";

/** Pages anyone can open without an account (PRD §4 "Visitante"): the public group page. */
export default async function PublicLayout({ children }: LayoutProps<"/">) {
  const session = await getSession();
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 pt-4 pb-10">
      <header className="flex h-11 items-center justify-between">
        <Logo href={session ? "/inicio" : "/"} />
        <Button asChild variant="outline" size="lg">
          <Link href={session ? "/grupos" : "/entrar"}>{session ? "Mis grupos" : "Entrar"}</Link>
        </Button>
      </header>
      <main className="flex flex-col gap-6">{children}</main>
    </div>
  );
}
