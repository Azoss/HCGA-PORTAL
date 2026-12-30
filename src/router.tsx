import { createRouter } from "@tanstack/react-router";
import { ErrorPage, NotFoundPage } from "./components/feedback";
import { routeTree } from "./routeTree.gen";

export const getRouter = () =>
  createRouter({
    defaultErrorComponent: ErrorPage,
    defaultNotFoundComponent: NotFoundPage,
    routeTree,
    scrollRestoration: true,
  });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
