import { describe, expect, it } from "bun:test";
import { TrustedProxies } from "../../clientAddress";

describe("TrustedProxies", () => {
  const proxies = new TrustedProxies("10.0.0.0/8, 172.16.0.0/12, fd00::/8");

  it("reads the client address forwarded by trusted proxies", () => {
    expect(proxies.clientAddress("172.18.0.3", "203.0.113.7")).toBe(
      "203.0.113.7",
    );
    expect(
      proxies.clientAddress("::ffff:172.18.0.3", "203.0.113.7, 10.1.2.3"),
    ).toBe("203.0.113.7");
  });

  it("ignores addresses a client forged before the trusted proxies", () => {
    expect(
      proxies.clientAddress("172.18.0.3", "198.51.100.9, 203.0.113.7"),
    ).toBe("203.0.113.7");
  });

  it("keeps the connection address of untrusted or direct clients", () => {
    expect(proxies.clientAddress("203.0.113.7", "198.51.100.9")).toBe(
      "203.0.113.7",
    );
    expect(new TrustedProxies().clientAddress("10.0.0.1", "203.0.113.7")).toBe(
      "10.0.0.1",
    );
    expect(proxies.clientAddress("172.18.0.3", "not-an-ip")).toBe("172.18.0.3");
  });

  it("refuses invalid ranges", () => {
    expect(() => new TrustedProxies("10.0.0.0/33")).toThrow("TRUSTED_PROXIES");
    expect(() => new TrustedProxies("proxy")).toThrow("TRUSTED_PROXIES");
  });
});
