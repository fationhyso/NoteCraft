# Notecraft

A private, self-hosted place for notes, docs and databases. One Docker container,
your data on your own server, and no AI assistant built in.

## What's included

- **Pages and sub-pages** in a sidebar tree. Drag to reorder or nest, right-click for
  Favorites, Copy link, Duplicate, Rename, Move to, Move to Trash, Open in new tab and
  Open in side peek.
- **Teamspaces:** shared spaces in the sidebar. Everyone you add to a teamspace can read
  and edit its pages; owners manage the name, icon and members. People are added by the
  email of their account on this server. Pages move between Private and teamspaces with
  Move to or by dragging. Favourites are per person, and pages show who edited them last.
- **Images:** upload, paste or drop images into a page (`/image`), resize them by their
  edges and add captions. Page covers can be an uploaded image, a link, or a colour.
- **Block editor:** text, three heading sizes, bulleted, numbered and to-do lists,
  toggles, quotes, callouts, code, dividers, images, sub-pages and inline databases. Type `/`
  for the command menu, or use Markdown shortcuts (`#`, `-`, `1.`, `[]`, `>`, `"`,
  ` ``` `, `---`). Select text for bold, italic, underline, strikethrough, code,
  highlight and links. Drag blocks by their handle, nest with Tab.
- **Databases**, full-page or inline, with Text, Number, Select, Multi-select,
  Status, Date, Checkbox, URL, Created time and Last edited time properties, and
  Table, Board, Calendar, Timeline, Gallery and List views. Each view keeps its own
  filters, sorts, hidden properties and column widths. Rows open as pages, either in
  full or in a side peek.
- **Search (⌘K / Ctrl+K)** across titles and page text, with Title only, In (a page)
  and Type filters, results grouped by date, and a live preview.
- **Library:** Recents, Favorites, Private and Meeting notes, with a one-click
  New meeting note (stored in a "My meetings" database with an agenda template).
- **Calendar:** every dated row from every database on one month calendar.
  **Upcoming events** show in the sidebar and on Home.
- **Trash** with restore and permanent delete, page covers and icons, full-width
  pages, Markdown export per page and a JSON export of the whole workspace.
- **Accounts** with JWT authentication and bcrypt password hashing; each user sees only
  their own pages. Light and dark themes.

## Quick start with Docker

```bash
cp .env.example .env
```

For a shared or production deployment, set a stable secret in `.env`:

```bash
openssl rand -hex 32
```

Put the result in `.env` as `JWT_SECRET=...`. If it is left empty, a random secret is
generated and kept in the data volume.

```bash
docker compose up -d --build
```

Open http://localhost:8000 and create your account. After that you can set
`ALLOW_SIGNUP=false` to close registration.

Images can be up to `MAX_UPLOAD_MB` (10 by default). If a reverse proxy such as nginx sits
in front of Notecraft, raise its upload limit to match (`client_max_body_size 10m;`).

Data lives in the `studyos_data` volume (the name is kept so existing installs keep
their accounts). An existing `studyos.db` is picked up automatically.

## Local development

Backend (Python 3.11+):

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

Frontend:

```bash
cd frontend
npm ci
npm run dev
```

The dev server on http://localhost:5173 proxies `/api` to the backend on port 8000.

### Try it without a server

`NOTECRAFT_PREVIEW=1 node build-frontend.mjs` builds a version that runs entirely in
the browser on an example workspace kept in localStorage. `node serve-dist.mjs` then
serves it on http://127.0.0.1:4173.

### Tests

```bash
cd backend && pytest
```

## API

All endpoints are under `/api` and need `Authorization: Bearer <token>` except sign-up
and log-in. Interactive docs are at `/docs`.

| Method | Path | |
| --- | --- | --- |
| POST | `/auth/signup`, `/auth/login` | Create an account or log in |
| GET / PATCH | `/auth/me` | The signed-in user; change the display name |
| GET | `/pages` | Every page (without blocks) |
| GET | `/pages/search?q=&title_only=` | Search titles and text |
| POST | `/pages` | Create a page, database or row |
| GET / PATCH | `/pages/{id}` | Read or change a page |
| POST | `/pages/{id}/duplicate` | Copy a page and everything in it |
| POST | `/pages/{id}/trash`, `/pages/{id}/restore` | Move to or back from the Trash |
| DELETE | `/pages/{id}`, `/pages/trash` | Delete a trashed page, or empty the Trash |
| GET | `/pages/{id}/markdown` | Export a page as Markdown |
| GET / POST | `/teams` | Your teamspaces; create one |
| PATCH / DELETE | `/teams/{id}` | Rename or delete a teamspace (owners) |
| POST | `/teams/{id}/members` | Add someone by email (owners) |
| PATCH / DELETE | `/teams/{id}/members/{user_id}` | Change a role, remove someone, or leave |
| POST | `/uploads` | Upload an image (multipart `file`) |
| GET | `/uploads/{key}` | An uploaded image |

Uploaded images are served without the login token, because `<img>` tags cannot send it.
Each one has a long random address, so only people who have its link can open it.
