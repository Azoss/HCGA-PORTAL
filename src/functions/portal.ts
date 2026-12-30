import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ROLES, UNITS } from "@/lib/domain";
import {
  countUnread,
  deleteAnnouncement,
  getSettings,
  listActiveCategories,
  listAnnouncements,
  listNotifications,
  listServices,
  markAllRead,
  resetPin,
  saveAccount,
  saveAnnouncement,
  saveCategory,
  saveService,
} from "@/server/portal.server";
import { listOwnRequests } from "@/server/requests.server";
import { adminAccess, portalAccess } from "./middleware";

const text = (label: string, max: number) =>
  z.string().trim().min(1, `Enter ${label}.`).max(max);
const id = z.number().int().positive();
const newOrExisting = id.nullable();

export const getHome = createServerFn({ method: "GET" })
  .middleware([portalAccess])
  .handler(async ({ context }) => {
    const [services, categories, announcements, requests] = await Promise.all([
      listServices(),
      listActiveCategories(),
      listAnnouncements(true),
      listOwnRequests(context.viewer, 50),
    ]);
    return { announcements, categories, requests, services };
  });

export const getCategories = createServerFn({ method: "GET" })
  .middleware([portalAccess])
  .handler(() => listActiveCategories());

export const getServices = createServerFn({ method: "GET" })
  .middleware([portalAccess])
  .handler(() => listServices());

export const getUnread = createServerFn({ method: "GET" })
  .middleware([portalAccess])
  .handler(({ context }) => countUnread(context.viewer));

export const getNotifications = createServerFn({ method: "GET" })
  .middleware([portalAccess])
  .handler(({ context }) => listNotifications(context.viewer));

export const markAllReadFn = createServerFn({ method: "POST" })
  .middleware([portalAccess])
  .handler(async ({ context }) => {
    await markAllRead(context.viewer);
  });

export const getSettingsFn = createServerFn({ method: "GET" })
  .middleware([adminAccess])
  .handler(() => getSettings());

export const saveServiceFn = createServerFn({ method: "POST" })
  .middleware([adminAccess])
  .validator(
    z.object({
      contactName: z.string().trim().max(80),
      contactPhone: z.string().trim().max(30),
      description: text("a description", 120),
      disruption: z.string().trim().max(200),
      id,
      name: text("a name", 40),
      position: z.number().int().min(1).max(99),
      // Only web links: a javascript: address here would run in every employee's browser.
      url: z.union([
        z.literal(""),
        z.url({
          error: "Enter a full address that starts with https://",
          protocol: /^https?$/u,
        }),
      ]),
      visible: z.boolean(),
    })
  )
  .handler(async ({ data }) => {
    await saveService(data);
  });

export const saveCategoryFn = createServerFn({ method: "POST" })
  .middleware([adminAccess])
  .validator(
    z.object({
      active: z.boolean(),
      defaultPicId: newOrExisting,
      directToPic: z.boolean(),
      id: newOrExisting,
      name: text("a name", 60),
      targetDays: z
        .number("Enter a target between 1 and 90 days.")
        .int()
        .min(1, "Enter a target between 1 and 90 days.")
        .max(90, "Enter a target between 1 and 90 days."),
      unit: z.enum(UNITS),
    })
  )
  .handler(({ data }) => saveCategory(data));

export const saveAnnouncementFn = createServerFn({ method: "POST" })
  .middleware([adminAccess])
  .validator(
    z
      .object({
        body: text("a message", 1000),
        endsAt: z.number("Choose an end date.").int(),
        id: newOrExisting,
        startsAt: z.number("Choose a start date.").int(),
        title: text("a title", 100),
      })
      .refine((data) => data.endsAt > data.startsAt, {
        error: "The end date must be on or after the start date.",
      })
  )
  .handler(async ({ data }) => {
    await saveAnnouncement(data);
  });

export const deleteAnnouncementFn = createServerFn({ method: "POST" })
  .middleware([adminAccess])
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    await deleteAnnouncement(data.id);
  });

export const saveAccountFn = createServerFn({ method: "POST" })
  .middleware([adminAccess])
  .validator(
    z.object({
      active: z.boolean(),
      department: text("a department", 60),
      id: newOrExisting,
      name: text("a name", 80),
      nrp: text("an NRP", 30),
      phone: z.string().trim().max(30),
      role: z.enum(ROLES),
      units: z.array(z.enum(UNITS)),
    })
  )
  .handler(({ context, data }) => saveAccount(context.viewer, data));

export const resetPinFn = createServerFn({ method: "POST" })
  .middleware([adminAccess])
  .validator(z.object({ id }))
  .handler(({ data }) => resetPin(data.id));
