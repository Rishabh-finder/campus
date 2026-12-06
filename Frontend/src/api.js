const origin = 'https://campus-ybe9.onrender.com';

async function request(path, { signal, body } = {}) {
  const response = await fetch(new URL(path, origin), {
    signal,
    credentials: 'omit',
    redirect: 'error',
    ...(body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || `Request failed (${response.status}).`);
  if (data === null) throw new Error('The API returned an empty or invalid response.');
  return data;
}

const eventPath = (id) => `/api/events/${encodeURIComponent(id)}`;

export const api = {
  events: (signal) => request('/api/events', { signal }),
  event: (id, signal) => request(eventPath(id), { signal }),
  attendees: (id, signal) => request(`${eventPath(id)}/registrations`, { signal }),
  registrations: (userId, signal) =>
    request(`/api/me/registrations?${new URLSearchParams({ user_id: userId })}`, { signal }),
  register: (userId, eventId) =>
    request('/api/registrations', { body: { user_id: userId, event_id: eventId } }),
};

export function eventImage(event) {
  const image = event.image_url || event.image;
  if (!image) return undefined;
  try {
    const url = new URL(image, origin);
    if (url.origin === origin) return url.href;
  } catch {
    return undefined;
  }
}
