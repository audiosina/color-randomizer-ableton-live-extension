/**
 * A loopback HTTP server that hosts the dialog.
 *
 * A webview loaded from a `data:` URL has exactly one way to talk back,
 * `close_and_send`, and that closes the dialog by definition, so rerolling could
 * never leave the window open. Serving the page over `http://localhost`, which
 * the SDK lists as a supported dialog URL, gives it a same-origin endpoint to
 * call instead.
 *
 * Bound to loopback and started per dialog, so nothing is listening while the
 * dialog is closed.
 */
import type * as ChildProcessModule from "node:child_process";
import type * as HttpModule from "node:http";
import type * as UrlModule from "node:url";

import { isColorMode, type ColorMode } from "./color.js";
import { loadModule } from "./host-require.js";

export interface DialogServer {
  /** Pass to showModalDialog. */
  url: string;
  close: () => void;
}

export interface RandomizeResult {
  ok: boolean;
  /** How many clips were recoloured, for the page to report back. */
  count: number;
  detail?: string;
}

/** Where the title in the dialog points. Never taken from the request. */
const SITE_URL = "https://audiosina.com";

/**
 * Opens the site in the user's browser.
 *
 * The dialog is a webview with nowhere to put a second page, and following a
 * link inside it would replace the dialog itself, so the click is handed to the
 * system opener instead.
 */
function openSite(): void {
  const { spawn } =
    loadModule<typeof ChildProcessModule>("node:child_process");

  const [command, args] =
    process.platform === "darwin"
      ? ["open", [SITE_URL]]
      : process.platform === "win32"
        ? // The empty string is the window title `start` would otherwise take
          // from the URL.
          ["cmd", ["/c", "start", "", SITE_URL]]
        : ["xdg-open", [SITE_URL]];

  const child = spawn(command, args, { detached: true, stdio: "ignore" });
  child.on("error", (error) => {
    console.error("[colorrandomizer] could not open the site:", error);
  });
  // So a browser that has to cold start does not keep Live's host process
  // waiting on it.
  child.unref();
}

export interface DialogHandlers {
  /** Recolour the selection. Called once per press, dialog stays open. */
  onRandomize: (mode: ColorMode) => Promise<RandomizeResult>;
}

export async function startDialogServer(
  html: string,
  handlers: DialogHandlers,
): Promise<DialogServer> {
  const http = loadModule<typeof HttpModule>("node:http");
  // Taken from node:url rather than assumed global: the Extension Host
  // evaluates the bundle in a vm context that does not define URL, so
  // `new URL(...)` throws ReferenceError there.
  const { URL } = loadModule<typeof UrlModule>("node:url");

  const server = http.createServer((request, response) => {
    void (async () => {
      const json = (status: number, body: unknown) => {
        response.writeHead(status, { "Content-Type": "application/json" });
        response.end(JSON.stringify(body));
      };

      try {
        // The base is only there to satisfy the parser, the host is ignored.
        const url = new URL(request.url ?? "/", "http://localhost");

        if (url.pathname === "/") {
          response.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8",
            // The page is rebuilt per dialog and must never be served stale.
            "Cache-Control": "no-store",
          });
          response.end(html);
          return;
        }

        if (url.pathname === "/site") {
          openSite();
          json(200, { ok: true });
          return;
        }

        if (url.pathname === "/randomize") {
          const mode = url.searchParams.get("mode") ?? "";
          // Checked here as well as in the page: this is a socket anything on
          // the machine could reach, and it writes to the user's Set.
          if (!isColorMode(mode)) {
            json(400, { ok: false, count: 0, detail: "unknown mode" });
            return;
          }

          json(200, await handlers.onRandomize(mode));
          return;
        }

        response.writeHead(404).end();
      } catch (error) {
        console.error("[colorrandomizer] server error:", error);
        try {
          response.writeHead(500).end();
        } catch {
          // The response may already be past headers.
        }
      }
    })();
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return {
    // "localhost" rather than 127.0.0.1: that is the form the SDK documents as
    // an allowed dialog URL.
    url: `http://localhost:${port}/`,
    close: () => {
      try {
        server.close();
        // Without this a webview keeping the connection alive delays the close.
        server.closeAllConnections?.();
      } catch (error) {
        console.error("[colorrandomizer] could not close the server:", error);
      }
    },
  };
}
