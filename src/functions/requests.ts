import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ACTIONS } from "@/lib/domain";
import {
  createRequest,
  getRequestDetail,
  listBoard,
  listOwnRequests,
  performAction,
} from "@/server/requests.server";
import { portalAccess, staffAccess } from "./middleware";

const number = z.string().regex(/^(?:HC|GA)-\d{5,}$/u);

export const getOwnRequests = createServerFn({ method: "GET" })
  .middleware([portalAccess])
  .handler(({ context }) => listOwnRequests(context.viewer));

export const getBoard = createServerFn({ method: "GET" })
  .middleware([staffAccess])
  .handler(({ context }) => listBoard(context.viewer));

export const getRequest = createServerFn({ method: "GET" })
  .middleware([portalAccess])
  .validator(z.object({ number: z.string().max(30) }))
  .handler(({ context, data }) =>
    getRequestDetail(context.viewer, data.number)
  );

const requestFields = z.object({
  categoryId: z.coerce.number().int().positive("Choose a category."),
  description: z
    .string()
    .trim()
    .min(10, "Describe what you need in at least 10 characters.")
    .max(2000),
  location: z.string().trim().max(120),
  submissionId: z.uuid(),
});

export const createRequestFn = createServerFn({ method: "POST" })
  .middleware([portalAccess])
  .validator((form: FormData) => {
    if (!(form instanceof FormData)) {
      throw new TypeError("Expected form data");
    }
    return {
      ...requestFields.parse({
        categoryId: form.get("categoryId"),
        description: form.get("description"),
        location: form.get("location") ?? "",
        submissionId: form.get("submissionId"),
      }),
      photos: form
        .getAll("photos")
        .filter((entry) => entry instanceof File && entry.size > 0) as File[],
    };
  })
  .handler(({ context, data }) => createRequest(context.viewer, data));

export const performActionFn = createServerFn({ method: "POST" })
  .middleware([portalAccess])
  .validator(
    z.object({
      action: z.enum(ACTIONS),
      note: z.string().trim().max(1000),
      number,
      picId: z.number().int().optional(),
      rating: z.number().int().min(1).max(5).optional(),
    })
  )
  .handler(({ context, data }) => performAction(context.viewer, data));
