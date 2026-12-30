import { redirect } from "@tanstack/react-router";
import { createMiddleware } from "@tanstack/react-start";
import { ZodError } from "zod";
import type { Role } from "@/lib/domain";
import { readViewer } from "@/server/auth.server";
import { UserError } from "@/server/errors";

/** Keeps database and code details out of messages that reach the browser. */
const safeErrors = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    try {
      return await next();
    } catch (error) {
      if (error instanceof ZodError) {
        // biome-ignore lint/style/useErrorCause: a cause could reach the browser
        throw new UserError(
          error.issues[0]?.message ?? "Check the form and try again."
        );
      }
      if (error instanceof Error && !(error instanceof UserError)) {
        console.error(error);
        // biome-ignore lint/style/useErrorCause: a cause could reach the browser
        throw new UserError("Something went wrong. Please try again.");
      }
      throw error;
    }
  }
);

export const publicAccess = safeErrors;

/** Signed in, even if the temporary PIN has not been changed yet. */
export const signedIn = createMiddleware({ type: "function" })
  .middleware([safeErrors])
  .server(async ({ next }) => {
    const viewer = await readViewer();
    if (!viewer) {
      throw redirect({ to: "/login" });
    }
    return next({ context: { viewer } });
  });

export const portalAccess = createMiddleware({ type: "function" })
  .middleware([signedIn])
  .server(({ context, next }) => {
    if (context.viewer.mustChangePin) {
      throw redirect({ to: "/change-pin" });
    }
    return next();
  });

const allow = (...roles: Role[]) =>
  createMiddleware({ type: "function" })
    .middleware([portalAccess])
    .server(({ context, next }) => {
      if (!roles.includes(context.viewer.role)) {
        throw new UserError("Your role doesn't have access to this.");
      }
      return next();
    });

export const staffAccess = allow("pic", "gl");
export const adminAccess = allow("admin");
