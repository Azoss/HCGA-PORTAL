import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { useState } from "react";
import { FormError, useSubmit } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { getViewer, signInFn } from "@/functions/auth";

const PORTAL_PATH = /^\/[a-zA-Z]/u;

export const Route = createFileRoute("/login")({
  beforeLoad: async () => {
    if (await getViewer()) {
      throw redirect({ to: "/" });
    }
  },
  component: LoginPage,
  validateSearch: (search: Record<string, unknown>): { next?: string } => {
    // Only paths inside the portal, so a crafted link can't send people elsewhere.
    const next = String(search.next ?? "");
    return PORTAL_PATH.test(next) ? { next } : {};
  },
});

function LoginPage() {
  const router = useRouter();
  const { next } = Route.useSearch();
  const [nrp, setNrp] = useState("");
  const [pin, setPin] = useState("");
  const { busy, error, submit } = useSubmit();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit(async () => {
      await signInFn({ data: { nrp, pin } });
      await router.navigate({ href: next ?? "/", replace: true });
    });
  };

  return (
    <main className="auth">
      <div className="auth-brand">
        <img alt="" height={44} src="/favicon.svg" width={44} />
        <p className="auth-title">HCGA Portal</p>
        <p>One place for every HC and GA service on site.</p>
      </div>
      <form className="auth-form" method="post" onSubmit={onSubmit}>
        <h1>Sign in</h1>
        <TextField
          autoCapitalize="none"
          autoComplete="username"
          label="NRP"
          name="nrp"
          onChange={(event) => setNrp(event.target.value)}
          required
          size="lg"
          value={nrp}
        />
        <TextField
          autoComplete="current-password"
          inputMode="numeric"
          label="PIN"
          maxLength={6}
          name="pin"
          onChange={(event) => setPin(event.target.value)}
          pattern="\d{6}"
          required
          size="lg"
          title="6 digits"
          type="password"
          value={pin}
        />
        <FormError message={error} />
        <Button loading={busy} size="lg" type="submit">
          Sign in
        </Button>
        <p className="meta">
          Forgot your PIN? Ask an HCGA administrator to reset it.
        </p>
      </form>
    </main>
  );
}
