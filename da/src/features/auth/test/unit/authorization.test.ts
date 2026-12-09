import { describe, expect, it } from "bun:test";
import { Elysia } from "elysia";
import { httpErrors } from "../../../../shared/http/errors";
import { can } from "../../domain/permissions";
import { accessControl } from "../../routes/authorization";
import { createAuthFixture, makeUser } from "./helpers";

function protectedApp(fixture: ReturnType<typeof createAuthFixture>) {
  const actor = ({ actor }: { actor: { id: number; role: string } }) => ({
    id: actor.id,
    role: actor.role,
  });
  return new Elysia()
    .use(httpErrors)
    .use(accessControl(fixture.service))
    .get("/signed-in", actor, { access: "signed-in" })
    .get("/own-account", actor, { access: "own-account" })
    .get("/team", actor, { access: "team.manage" })
    .get("/operations", actor, { access: "operations.manage" });
}

async function call(
  app: ReturnType<typeof protectedApp>,
  path: string,
  headers: Record<string, string> = {},
) {
  const response = await app.handle(
    new Request(`http://localhost${path}`, { headers }),
  );
  return { status: response.status, body: await response.json() };
}

const withToken = (token: string) => ({
  Cookie: `other=1; access_token=${token}`,
});

describe("access control", () => {
  it("requires a non-empty access-token cookie", async () => {
    const fixture = createAuthFixture();
    const app = protectedApp(fixture);
    const bearer = await fixture.jwt.signAccessToken(1, 60);
    for (const headers of <Record<string, string>[]>[
      {},
      { Cookie: "access_token=" },
      { Authorization: `Bearer ${bearer}` },
    ]) {
      expect(await call(app, "/signed-in", headers)).toMatchObject({
        status: 401,
        body: { code: "UNAUTHORIZED" },
      });
    }
  });

  it("rejects invalid, missing-user, inactive-user, and password-change tokens", async () => {
    const fixture = createAuthFixture();
    const app = protectedApp(fixture);
    const invalid = { status: 401, body: { code: "INVALID_AUTH_TOKEN" } };

    expect(await call(app, "/signed-in", withToken("invalid"))).toMatchObject(
      invalid,
    );
    const absentUser = await fixture.jwt.signAccessToken(99, 60);
    expect(await call(app, "/signed-in", withToken(absentUser))).toMatchObject(
      invalid,
    );
    fixture.userRecords.set(1, makeUser({ isActive: false }));
    const inactive = await fixture.jwt.signAccessToken(1, 60);
    expect(await call(app, "/signed-in", withToken(inactive))).toMatchObject(
      invalid,
    );

    fixture.userRecords.set(1, makeUser({ mustChangePassword: true }));
    const initial = withToken(await fixture.jwt.signAccessToken(1, 60));
    expect(await call(app, "/signed-in", initial)).toMatchObject({
      status: 403,
      body: { code: "PASSWORD_CHANGE_REQUIRED" },
    });
    expect(await call(app, "/own-account", initial)).toMatchObject({
      status: 200,
      body: { id: 1 },
    });
  });

  it("gives the verified user to routes their role allows", async () => {
    const fixture = createAuthFixture();
    const app = protectedApp(fixture);
    const headers = withToken(await fixture.jwt.signAccessToken(1, 60));
    expect(await call(app, "/team", headers)).toMatchObject({
      status: 200,
      body: { id: 1, role: "Admin" },
    });

    fixture.userRecords.set(1, makeUser({ role: "Subadmin" }));
    expect(await call(app, "/team", headers)).toMatchObject({
      status: 403,
      body: { code: "FORBIDDEN" },
    });
    expect(await call(app, "/operations", headers)).toMatchObject({
      status: 200,
      body: { role: "Subadmin" },
    });
  });

  it("lets every account run the shop and keeps administration to admins", () => {
    const everyone = [
      "operations.manage",
      "clients.consult",
      "clients.register",
    ] as const;
    const adminOnly = [
      "clients.edit",
      "store.manage",
      "support.manage",
      "team.manage",
    ] as const;
    for (const permission of [...everyone, ...adminOnly]) {
      expect(can("Admin", permission)).toBe(true);
    }
    for (const permission of everyone) {
      expect(can("Subadmin", permission)).toBe(true);
    }
    for (const permission of adminOnly) {
      expect(can("Subadmin", permission)).toBe(false);
    }
  });
});
