# WebUtilsPro Backend

The server behind the live tools of [www.webutilspro.com](https://www.webutilspro.com). Most tools of the site work in the browser and don't need it. This part does what a browser can't:

- **Webhook Inspector:** gives out temporary addresses and shows what arrives there
- **OTLP Inspector:** the same for OpenTelemetry traces, metrics and logs
- **Live connections:** new requests appear at once, and drawings on the Sketch Board reach everybody in the room
- **Contact form:** stores messages in the collection `contacts`

It is built with Express, MongoDB and Socket.io. The website itself is in [another repository](https://github.com/DHIMANvivek/webutilspro-frontend).

## Run it

You need Node.js 18 or newer and a MongoDB database.

```bash
npm install
cp .env.example .env   # then fill in MONGODB_URI and SESSION_SECRET
npm run dev
```

`.env.example` explains every setting. How the live server is set up and updated is in [DEPLOY.md](DEPLOY.md). A push to `main` goes live.

## Endpoints

| Address | What it does |
|---|---|
| `GET /api/health` | Says that the server is running |
| `GET /api/stats` | How many requests there were, and the last ten endpoints |
| `POST /api/webhooks/create` | Creates a temporary address |
| any method, `/api/webhooks/receive/:id` | Takes a request, and answers the verification codes of Slack, Meta, Dropbox and Microsoft |
| `GET`, `DELETE /api/webhooks/requests/:id` | Reads or deletes what arrived |
| `POST /api/otlp/create`, `POST /api/otlp/receive/:id/v1/traces` | The same for OpenTelemetry. `metrics` and `logs` work too |
| `GET`, `DELETE /api/otlp/captures/:id` | Reads or deletes what arrived |
| `POST /api/contact` | Stores a message with `name`, `email`, `subject` and `message` |

The code for some older features is still here, but not connected: AI answers, the shop login, the ping and the upload of pictures. The website does without them.

## What is stored, and for how long

| Data | Kept |
|---|---|
| Requests and telemetry sent to a temporary address | 3 days, and only the newest 50 of each address |
| Temporary addresses | 7 days |
| Contact messages | Until somebody deletes them |
| Statistics: endpoint, status, duration. No IP address, no browser, no body | 30 days |

MongoDB deletes the first, second and fourth by itself.

Versions before December 2026 did write IP addresses, browsers and bodies into the collection `requests`. `node src/scripts/clean-request-log.js` counts these old entries, and with `--yes` it removes the three fields.

## Limits

Each temporary address takes 100 requests per minute with up to 1 MB each. For everything else, the limit is 100 requests per minute and visitor.

Behind nginx, all visitors look like one unless nginx passes on their address:

```nginx
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

## See what it is doing

```bash
pm2 logs webutilspro-api
pm2 restart webutilspro-api
```

## License

MIT
