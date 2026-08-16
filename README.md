# FlowBoard — full-stack Kanban task manager

FlowBoard is a React + Express + MySQL task manager with persistent, server-side sessions. It includes registration/login, per-user task isolation, full task CRUD, priority filters, search, and drag-and-drop status and ordering updates.

## Project structure

```text
finalproject/
├── client/                 React 19 + Vite application
│   └── src/
│       ├── components/     Auth, Kanban, and task modal components
│       ├── api.js          Credentialed Axios client
│       └── App.jsx
└── server/
    ├── server.js           Express API and MySQL session configuration
    ├── schema.sql          Database and table definitions
    └── .env.example        Server configuration template
```

## 1. Create the MySQL database

Make sure MySQL is running, then import the schema from the project root:

```bash
mysql -u root -p < server/schema.sql
```

Enter `password` when prompted. The script creates the `task_manager`, `users`, and `tasks` tables. The `sessions` table is created automatically by `express-mysql-session` when the API starts.

If your local credentials differ, use them for the import and update the server environment variables in the next step.

## 2. Configure and run the API

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

For a real deployment, set `NODE_ENV=production`, use a long random `SESSION_SECRET`, restrict `CLIENT_ORIGIN` to the deployed frontend, and keep all secrets outside source control. The included localhost defaults are:

- API: `http://localhost:5001`
- MySQL host: `localhost`
- MySQL user: `root`
- MySQL password: `password`
- Database: `task_manager`

## 3. Run the React client

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. During development, Vite proxies `/api` to port 5001. Axios sends `withCredentials: true`, and the session cookie lasts for seven days and is refreshed while active.

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/register` | Create an account and start a session |
| `POST` | `/api/login` | Authenticate and regenerate the session ID |
| `POST` | `/api/logout` | Destroy the server session and clear the cookie |
| `GET` | `/api/check-session` | Restore the signed-in user after reload |
| `GET` | `/api/tasks` | List the signed-in user's tasks |
| `GET` | `/api/tasks/:id` | Fetch one owned task |
| `POST` | `/api/tasks` | Create a task |
| `PUT` | `/api/tasks/:id` | Update task content and priority |
| `PATCH` | `/api/tasks/:id/status` | Update a task's column and position |
| `DELETE` | `/api/tasks/:id` | Delete a task |

All task routes require a valid session and scope database operations to the authenticated user.

## Production build

```bash
cd client
npm run lint
npm run build

cd ../server
npm run check
npm start
```

Serve `client/dist` from your web server or static host. If the frontend and API use different origins, set `VITE_API_URL`, `CLIENT_ORIGIN`, HTTPS, and production cookie settings consistently.
