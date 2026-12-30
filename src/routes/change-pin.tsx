import {
  createFileRoute,
  Link,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import type { FormEvent } from "react";
import { useState } from "react";
import { FormError, useSubmit } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { changePinFn, getViewer } from "@/functions/auth";

export const Route = createFileRoute("/change-pin")({
  beforeLoad: async () => {
    const viewer = await getViewer();
    if (!viewer) {
      throw redirect({ to: "/login" });
    }
    return { viewer };
  },
  component: ChangePinPage,
});

const FIELDS = [
  { autoComplete: "current-password", label: "Current PIN", name: "current" },
  { autoComplete: "new-password", label: "New PIN", name: "new" },
  { autoComplete: "new-password", label: "Repeat new PIN", name: "repeat" },
] as const;

function ChangePinPage() {
  const router = useRouter();
  const { viewer } = Route.useRouteContext();
  const [pins, setPins] = useState({ current: "", new: "", repeat: "" });
  const { busy, error, setError, submit } = useSubmit();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (pins.new !== pins.repeat) {
      setError("The new PINs don't match.");
      return;
    }
    submit(async () => {
      await changePinFn({
        data: { currentPin: pins.current, newPin: pins.new },
      });
      await router.navigate({ replace: true, to: "/" });
    });
  };

  return (
    <main className="auth">
      <div className="auth-brand">
        <img alt="" height={44} src="/favicon.svg" width={44} />
        <p className="auth-title">HCGA Portal</p>
        <p>Your PIN protects your HC requests. Don't share it.</p>
      </div>
      <form className="auth-form" method="post" onSubmit={onSubmit}>
        <h1>{viewer.mustChangePin ? "Choose your own PIN" : "Change PIN"}</h1>
        {viewer.mustChangePin === true && (
          <p>Replace the temporary PIN from HCGA before you continue.</p>
        )}
        {FIELDS.map((field) => (
          <TextField
            autoComplete={field.autoComplete}
            inputMode="numeric"
            key={field.name}
            label={field.label}
            maxLength={6}
            name={field.name}
            onChange={(event) =>
              setPins({ ...pins, [field.name]: event.target.value })
            }
            pattern="\d{6}"
            required
            size="lg"
            title="6 digits"
            type="password"
            value={pins[field.name]}
          />
        ))}
        <FormError message={error} />
        <Button loading={busy} size="lg" type="submit">
          Save PIN
        </Button>
        {!viewer.mustChangePin && (
          <Link className="text-link" to="/">
            Back to home
          </Link>
        )}
      </form>
    </main>
  );
}
