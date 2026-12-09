import "server-only";

export function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

export function unauthorized(message = "Unauthorized") {
  return Response.json({ error: "unauthorized", message }, { status: 401 });
}

export function badRequest(message: string, code = "bad_request") {
  return Response.json({ error: code, message }, { status: 400 });
}

export function notFound(message = "Not found") {
  return Response.json({ error: "not_found", message }, { status: 404 });
}

export function serverError(message = "Internal server error") {
  return Response.json({ error: "server_error", message }, { status: 500 });
}
