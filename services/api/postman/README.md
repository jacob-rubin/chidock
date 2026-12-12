# Postman collection

`chidock-api.postman_collection.json` exercises `GET /health` and the four `/v1` endpoints, including their main error cases, with a test on every request. Two environments point it at an API:

| Environment   | File                             | API                     | App Check |
| ------------- | -------------------------------- | ----------------------- | --------- |
| ChiDock local | `local.postman_environment.json` | `http://localhost:8080` | off       |
| ChiDock dev   | `dev.postman_environment.json`   | the deployed dev API    | required  |

Requests use fixed public landmarks: the Loop as the center, Navy Pier as the trip destination, and the place search `Union Station`.

## Run from the terminal

Start a local API from a fresh station snapshot, then run the collection (three terminals, from the repo root):

```sh
pnpm db:up
pnpm job:run
APP_CHECK_ENFORCED=false pnpm dev:api
pnpm postman
```

`pnpm postman dev` runs the same collection against dev. It first mints a one-hour App Check token from your application default credentials (`gcloud auth application-default login`), which must belong to an account Terraform allows to act as the environment's `appcheck-smoke` signer.

Each run prints one `PASS` or `FAIL` line per request and a summary, and exits 0 only when every request ran and passed:

```text
PASS Health (200)
...
PASS No App Check token (401)
postman dev: 11 requests, 22 assertions, 0 failed
```

Set `API_URL` to point either target at another address. The output never includes URLs, coordinates, search text, or tokens.

## Use the Postman app

1. Choose **File**, then **Import**, and select the collection and both environment files.
2. Pick **ChiDock local** or **ChiDock dev** in the environment menu.
3. Send single requests, or run the whole collection with the Collection Runner. Run `Nearby pickup` before `Station by id`; it saves the station id that request uses.

For dev, copy a token to the clipboard from the repo root, then paste it into the `appCheckToken` value of **ChiDock dev**:

```sh
pnpm appcheck-token   # prints "App Check token copied to clipboard"
```

The token expires after an hour; mint a new one when requests start returning 401. It uses the same application default credentials as `pnpm postman dev`, and prints `FAIL app-check-token` when they cannot act as the signer. The clipboard copy uses macOS `pbcopy`. Never save a token into the committed environment files.

The `/v1` endpoints allow 60 requests per minute per client, so more than five full runs in a minute can return 429.
