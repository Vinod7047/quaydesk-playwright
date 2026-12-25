// One function for every call to the server.
export class RequestError extends Error {
  constructor(status, body) {
    super(body.message ?? 'Something went wrong. Try again.');
    this.status = status;
    this.fields = body.fields ?? {};
  }
}

export async function request(method, path, body) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new RequestError(0, { message: 'We could not reach the server. Check your connection and try again.' });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(response.status, data);
  return data;
}
