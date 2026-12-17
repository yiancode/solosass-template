/**
 * Cloudflare Workers forbid using a socket outside the request that opened it, so a connection
 * pool at module level fails from the second request on. There, `db` is a proxy that opens one
 * small pool per request, which Workers closes when the request ends.
 */

interface WorkersContext {
  env: { HYPERDRIVE?: { connectionString: string } };
  ctx: object;
}

/** Set by @opennextjs/cloudflare for the duration of a request. */
const CONTEXT = Symbol.for("__cloudflare-context__");

export function isCloudflareWorkers(): boolean {
  return globalThis.navigator?.userAgent === "Cloudflare-Workers";
}

export function createWorkersDb<DB extends object>(
  connect: (hyperdriveUrl: string | undefined) => DB
): DB {
  const perRequest = new WeakMap<object, DB>();
  // Serves reads of static properties while modules load. Connections open on the first query.
  let outsideRequest: DB | undefined;

  function current(): DB {
    const context = (globalThis as { [CONTEXT]?: WorkersContext })[CONTEXT];
    if (!context) {
      outsideRequest ??= connect(undefined);
      return outsideRequest;
    }
    let db = perRequest.get(context.ctx);
    if (!db) {
      db = connect(context.env.HYPERDRIVE?.connectionString);
      perRequest.set(context.ctx, db);
    }
    return db;
  }

  return new Proxy({} as DB, {
    get(_, property) {
      const db = current();
      const value = Reflect.get(db, property);
      return typeof value === "function" ? value.bind(db) : value;
    },
    has: (_, property) => Reflect.has(current(), property),
  });
}
