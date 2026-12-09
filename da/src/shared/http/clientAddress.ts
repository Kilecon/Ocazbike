import { BlockList, isIP } from "node:net";

/** The connection a request came from, as Bun reports it. */
export interface RequestServer {
  requestIP(request: Request): { address: string } | null;
}

export type ClientAddressResolver = (
  request: Request,
  server: RequestServer | null,
) => string;

function family(address: string): "ipv4" | "ipv6" | null {
  const version = isIP(address);
  if (version === 4) return "ipv4";
  if (version === 6) return "ipv6";
  return null;
}

/**
 * Proxies allowed to report the client address in `X-Forwarded-For`, as a
 * comma-separated list of addresses or CIDR ranges.
 */
export class TrustedProxies {
  private readonly list = new BlockList();
  private readonly empty: boolean;

  constructor(ranges = "") {
    let empty = true;
    for (const range of ranges.split(",").map((value) => value.trim())) {
      if (!range) continue;
      const [address, prefix] = range.split("/");
      const type = family(address);
      const bits = prefix === undefined ? null : Number(prefix);
      const maxBits = type === "ipv4" ? 32 : 128;
      if (
        !type ||
        (bits !== null &&
          (!Number.isInteger(bits) || bits < 0 || bits > maxBits))
      ) {
        throw new Error(`TRUSTED_PROXIES contains an invalid range: ${range}`);
      }
      if (bits === null) this.list.addAddress(address, type);
      else this.list.addSubnet(address, bits, type);
      empty = false;
    }
    this.empty = empty;
  }

  trusts(address: string): boolean {
    const type = family(address);
    return !this.empty && type !== null && this.list.check(address, type);
  }

  /**
   * The nearest address not belonging to a trusted proxy: hops are read from
   * the connection backwards through `X-Forwarded-For`, so that a client
   * cannot forge its address by sending the header itself.
   */
  clientAddress(remote: string, forwardedFor: string | null): string {
    let client = remote;
    const hops = (forwardedFor ?? "").split(",").map((hop) => hop.trim());
    while (this.trusts(client) && hops.length > 0) {
      const hop = hops.pop() ?? "";
      if (!family(hop)) break;
      client = hop;
    }
    return client;
  }

  resolver(): ClientAddressResolver {
    return (request, server) =>
      this.clientAddress(
        server?.requestIP(request)?.address ?? "unknown",
        request.headers.get("X-Forwarded-For"),
      );
  }
}
