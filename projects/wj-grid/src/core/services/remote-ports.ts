import type { RemotePort } from '../contracts/remote-port';

/** The ports by the object the app holds, which does not show them. */
const PORTS = new WeakMap<object, RemotePort>();

export function registerRemotePort(remote: object, port: RemotePort): void {
  PORTS.set(remote, port);
}

/** The port of what `wjGridRemoteRows` made; `undefined` for any other object. */
export function remotePortOf(remote: object): RemotePort | undefined {
  return PORTS.get(remote);
}
