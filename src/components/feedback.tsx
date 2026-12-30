import type { ErrorComponentProps } from "@tanstack/react-router";
import { Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";

export function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="page">
      <EmptyState
        action={<Button onClick={() => router.invalidate()}>Try again</Button>}
        text={error instanceof Error ? error.message : "Please try again."}
        title="This page didn't load"
      />
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="page">
      <EmptyState
        action={
          <Link className="text-link" to="/">
            Back to home
          </Link>
        }
        text="It may have moved, or your role doesn't have access to it."
        title="Page not found"
      />
    </div>
  );
}

export function FormError({ message }: { message: string }) {
  return message ? (
    <p className="form-error" role="alert">
      {message}
    </p>
  ) : null;
}

/** Runs a server call from a form: tracks progress and shows what went wrong. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (work: () => Promise<unknown>) => {
    if (busy) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message !== "Failed to fetch"
          ? cause.message
          : "No connection. Check your signal and try again."
      );
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, submit };
}
