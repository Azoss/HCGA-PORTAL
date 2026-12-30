import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PIN_PATTERN } from "@/lib/domain";
import { changePin, readViewer, signIn, signOut } from "@/server/auth.server";
import { publicAccess, signedIn } from "./middleware";

const pin = z.string().regex(PIN_PATTERN, "A PIN has 6 digits.");

export const getViewer = createServerFn({ method: "GET" })
  .middleware([publicAccess])
  .handler(() => readViewer());

export const signInFn = createServerFn({ method: "POST" })
  .middleware([publicAccess])
  .validator(
    z.object({
      nrp: z.string().trim().min(1, "Enter your NRP.").max(30),
      pin,
    })
  )
  .handler(({ data }) => signIn(data.nrp, data.pin));

export const signOutFn = createServerFn({ method: "POST" })
  .middleware([publicAccess])
  .handler(async () => {
    await signOut();
    throw redirect({ to: "/login" });
  });

export const changePinFn = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(z.object({ currentPin: pin, newPin: pin }))
  .handler(({ context, data }) =>
    changePin(context.viewer, data.currentPin, data.newPin)
  );
