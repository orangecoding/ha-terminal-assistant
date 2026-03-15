Home Assistant Terminal Assistant
==================================

Talk to your Home Assistant from your terminal. This CLI connects to the Home
Assistant voice pipeline via WebSocket, sends intents, and lets you chat
interactively — right from the command line. Once registered, the `ha` command
is available everywhere on your machine.

To use this tool you need a working voice pipeline configured in Home Assistant.
See the [official documentation](https://www.home-assistant.io/integrations/conversation/)
for setup instructions.

Demo
----

<img src="docs/output.gif" alt="Demo" width="720" />

Getting started
---------------

**Prerequisites**

- [Node.js](https://nodejs.org/en/) v22 or higher
- A working voice assistant pipeline configured in Home Assistant

**1. Clone the repo**

```sh
git clone https://github.com/orangecoding/ha-terminal-assistant.git
cd ha-terminal-assistant
```

**2. Install dependencies**

```sh
# Pick whichever package manager you have installed:
pnpm install   # or: npm install / yarn install
```

**3. Configure your environment**

Copy the example file and fill in your values:

```sh
cp .env.example .env
```

Open `.env` and set your details:

```sh
# Required
HATOKEN=your-long-lived-access-token
HAURL=192.168.1.10:8123      # host:port — no protocol prefix

# Optional: use wss:// instead of ws:// (for TLS/HTTPS Home Assistant)
# HASECURE=1

# Optional: lock to a specific package manager (auto-detects if omitted)
# RUNTIME=pnpm               # one of: pnpm | yarn | npm
```

**Obtaining your token**

In Home Assistant open your profile page, scroll to **Security**, then
**Long-lived access tokens** and create a new token. Keep it secret — treat it
like a password.

**4. Register the CLI globally**

Run this once from the project root using whichever package manager you have:

```sh
pnpm run register   # or: npm run register / yarn run register
```

This does two things:

- Writes `HA_CTL_PROJECT_ROOT` to your shell profile so `ha` knows where the
  project lives.
- Links the project globally so the `ha` command is on your `PATH`.

After registration, open a new terminal (or `source ~/.zshrc` / `~/.bashrc`) to
pick up the new environment variable.

**5. Use it from anywhere**

Start an interactive session:

```sh
ha connect
```

Send a one-off command and exit:

```sh
ha connect "turn on the living room light"
```

Type `exit` (or press `Ctrl+C`) to quit interactive mode.

Security
--------

| Topic | Guidance |
|-------|----------|
| **Token** | `HATOKEN` grants full API access to your Home Assistant. Keep `.env` private and never commit it to source control. The `.gitignore` already excludes `.env`. |
| **Encrypted connection** | For Home Assistant exposed over HTTPS/WSS, set `HASECURE=1` in `.env`. |
| **Local network** | On a trusted local network `HASECURE=0` (the default) is acceptable. Do not expose the unencrypted WebSocket port to the public internet. |
| **Shell profile** | Registration appends one line to your shell profile (`~/.zshrc`, `~/.bashrc`, etc.) using the Node.js file API — no shell interpolation is involved. |

Configuration reference
-----------------------

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `HATOKEN` | ✅ | — | Long-lived access token from Home Assistant. |
| `HAURL` | ✅ | — | `host:port` of your Home Assistant instance, e.g. `192.168.1.10:8123`. Do **not** include a protocol prefix. |
| `HASECURE` | | `0` | Set to `1` or `true` to use an encrypted `wss://` connection. |
| `RUNTIME` | | auto | Package manager to use: `pnpm`, `yarn`, or `npm`. Auto-detected if unset. |
| `SPINNER` | | `1` | Set to `0` to disable the progress spinner (useful in CI or scripts). |

Troubleshooting
---------------

**"HATOKEN is not set" or "HAURL is not set"**

Check that your `.env` file exists in the project root and contains both
variables. Run `cat .env` to verify.

**"HAURL is not a valid host:port"**

`HAURL` must be in `host:port` format without a protocol prefix, for example
`192.168.1.10:8123`. Remove any `ws://`, `http://`, or similar prefix.

**"Project root variable is not set" when running `ha`**

Run the register step again (`pnpm run register` / `npm run register` /
`yarn run register`), then reload your shell:

```sh
source ~/.zshrc    # or ~/.bashrc / ~/.profile
```

**"Runtime Not Found" error box**

Install one of `pnpm`, `yarn`, or `npm`, or set `RUNTIME` in `.env` to the
one you have installed.

**Connection error / auth failed**

- Confirm Home Assistant is reachable at the address in `HAURL`.
- Verify `HATOKEN` is a valid, unexpired long-lived token.
- If your Home Assistant uses HTTPS, set `HASECURE=1`.

---

Built with ❤️ by [Christian Kellner](https://orange-coding.net)
