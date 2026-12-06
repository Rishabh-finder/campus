# QuadConnect frontend

From the repository root, use Node.js 22.12+ or a supported newer release:

```sh
cd Frontend
npm ci
npm run dev
```

Open the URL printed by Vite. Run `npm run build` to produce the static site in
`dist/`, or `npm run preview` to serve that build locally.

The React app calls only https://campus-ybe9.onrender.com for its backend.
Campus Events, Organizer Studio, and Admin Reports are public views.
Enter your existing API user ID to look up your registrations or reserve a spot.
The ID is used as a registration input and kept in page memory.

The deployed API supports event browsing, registration, and per-event rosters.
The current API contract has no event creation or global users directory route.
Organizer Studio shows attendance records and registration dates without publishing
attendee emails or IDs.
