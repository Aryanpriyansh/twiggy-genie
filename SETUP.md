# Run Twiggy Genie on Windows

This folder contains the app source, challenge dataset, dependency manifests, setup notes, and runner. Generated evaluation reports and build output are intentionally left out.

## First-time setup

1. Install Node.js 20 or newer and MongoDB Community Server.
2. Start the MongoDB Windows service. In an Administrator PowerShell window, run:

   ```powershell
   Get-Service MongoDB
   Start-Service MongoDB
   ```

3. Get a Gemini API key and put it in `server/.env` on the `GEMINI_API_KEY=` line. If `server/.env` does not exist, run `RUN-TWIGGY.bat` once; it creates the file and a random local `JWT_SECRET`, then stops so you can add the key. Keep `.env` private.
4. Run `RUN-TWIGGY.bat` again. It installs missing npm dependencies, seeds the supplied 120 restaurants and 3,000 dishes into MongoDB, then starts the API and web app.
5. Open [http://localhost:5173/genie](http://localhost:5173/genie). Sign up or choose **Eval demo** to start.

Press **Ctrl+C** in the runner window to stop the API and web app.

## Settings

- `server/.env`: MongoDB connection, JWT secret, Gemini API key, and optional production CORS origins. See `server/.env.example`.
- `client/.env`: set `VITE_API_BASE_URL` if the API is not at `http://localhost:3001`. See `client/.env.example`.
- Production `CORS_ORIGINS` is a comma-separated list of exact trusted origins, such as `https://genie.example.com`.

## Manual commands

From the project folder, run these in separate terminals after MongoDB and `server/.env` are ready:

```powershell
cd server
npm install
npm run seed
npm start
```

```powershell
cd client
npm install
npm run dev
```

## Verification

```powershell
cd server
npm test
```

The current suite has 20 tests, including MongoDB-backed integration checks. Run `npm run evaluate -- --count 25` from `server` to generate a new sample-intent report locally.
