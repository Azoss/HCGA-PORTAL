import handler from "@tanstack/react-start/server-entry";
import { runHousekeeping } from "./server/requests.server";

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin");
    if (
      request.method !== "GET" &&
      origin &&
      origin !== new URL(request.url).origin
    ) {
      return new Response("Cross-site request refused", { status: 403 });
    }
    const response = await handler.fetch(request);
    const secured = new Response(response.body, response);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      secured.headers.set(name, value);
    }
    return secured;
  },
  async scheduled(controller) {
    await runHousekeeping(controller.scheduledTime);
  },
} satisfies ExportedHandler<Env>;
