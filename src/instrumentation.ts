import type { Instrumentation } from "next";
import { routeFromPath } from "@/lib/client-error";
import { sendErrorReport } from "@/server/error-sink";

/**
 * Server errors go to Sentry when SENTRY_DSN is set (server-only variable); without it nothing is sent.
 * Errors from screens rendering in the browser are sent by src/actions/errors.ts.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  await sendErrorReport(err, {
    routePath: context.routePath,
    routeType: context.routeType,
    // Route pattern only: ids in the path point at patients.
    path: routeFromPath(request.path),
    method: request.method,
  });
};
