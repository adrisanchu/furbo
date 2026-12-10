"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { unsubscribeThisDevice } from "@/components/app/push-device";
import { authClient } from "@/lib/auth-client";
import { removePushSubscription } from "@/server/actions/notifications";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="outline"
      size="lg"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        // A shared phone must stop getting this player's notifications.
        const endpoint = await unsubscribeThisDevice().catch(() => null);
        if (endpoint) await removePushSubscription(endpoint).catch(() => undefined);
        await authClient.signOut();
        router.replace("/entrar");
        router.refresh();
      }}
    >
      {pending ? <Spinner /> : <LogOut aria-hidden="true" />}
      Cerrar sesión
    </Button>
  );
}
