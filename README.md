# LuckDraw - Provably Fair Lucky Draw Platform

A MERN-stack lucky draw platform where the winner selection can be independently verified by every participant.

**Stack:** React + Tailwind (Vite) | Node.js + Express | MongoDB + Mongoose | Socket.io

## Folder structure

```
luckyDraw/
  server/
    src/
      config/        env validation, MongoDB connection
      models/        User, Campaign, Ticket, Draw (Mongoose schemas)
      utils/         provablyFair.js  <- the fair draw engine
      controllers/   (next step) request handlers
      routes/        (next step) REST endpoints
      middleware/    (next step) JWT auth, admin guard, live-room gatekeeper
      services/      (next step) purchase, analytics aggregations, draw runner
      sockets/       (next step) Socket.io live draw broadcasting
    tests/           provablyFair.test.js
  client/
    src/
      components/  pages/  context/  api/     (next steps)
```

## Setup

Prerequisites: Node.js 18+, MongoDB running locally (or a MongoDB Atlas URI).

```bash
# Backend
cd server
copy .env.example .env      # Windows (use cp on macOS/Linux), then edit values
npm install
npm test                    # runs the provably fair test suite
npm run dev                 # (available once server.js is added in the next step)

# Frontend
cd ../client
copy .env.example .env
npm install
npm run dev
```

## How the provably fair draw works

1. **Commit** - When a campaign is created, the server generates a random `serverSeed` and publishes only `serverHash = SHA256(serverSeed)`. The seed stays secret and is never returned by the API before the draw ends.
2. **Lock** - When ticket sales close, the campaign freezes `totalTickets` and a `publicEntropy` value from an external source the admin cannot control (e.g. a drand beacon round published after the commit).
3. **Draw** - Winners are computed deterministically from `HMAC-SHA256(serverSeed, ...)` with unbiased rejection sampling and a partial Fisher-Yates shuffle. Each ticket can win at most once.
4. **Reveal and verify** - After the draw, `serverSeed` is published. Anyone can check that `SHA256(serverSeed)` equals the original `serverHash` and re-run the algorithm to reproduce the exact winners.

## Build progress

- [x] Folder structure, package files, env config
- [x] Mongoose schemas: User, Campaign (prizes + fairness state), Ticket, Draw
- [x] Provably fair engine + tests
- [ ] Express app, auth (JWT), role guards
- [ ] Campaign CRUD + financial analytics aggregations
- [ ] Ticket purchase (simulated checkout) with atomic reservation
- [ ] Live draw gatekeeper + Socket.io `draw_tick` broadcasting
- [ ] React app: auth, campaign browsing, admin dashboard, live draw room, verification modal
