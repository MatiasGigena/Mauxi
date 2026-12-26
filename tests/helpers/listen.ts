import type { Server } from "node:net";
import { Type } from "typebox";
import { Value } from "typebox/value";

/** Starts a test server on a free loopback port and returns the port. */
export async function listen(server: Server): Promise<number> {
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));

  return Value.Parse(Type.Object({ port: Type.Integer() }), server.address()).port;
}
