import { createFileRoute } from "@tanstack/react-router";
import { readViewer } from "@/server/auth.server";
import { readPhoto } from "@/server/requests.server";

export const Route = createFileRoute("/photos/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const viewer = await readViewer();
        const photo =
          viewer && !viewer.mustChangePin
            ? await readPhoto(viewer, params.id)
            : null;
        return photo
          ? new Response(photo.body, {
              headers: {
                "Cache-Control": "private, no-store",
                "Content-Type": photo.contentType,
              },
            })
          : new Response("Not found", { status: 404 });
      },
    },
  },
});
