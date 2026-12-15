import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";

// Capture the SQL the route sends instead of hitting MySQL.
const query = vi.fn();
vi.mock("../db/pool.js", () => ({ query: (...a: unknown[]) => query(...a) }));
vi.mock("../services/season.js", () => ({ getActiveSeason: vi.fn(async () => ({ id: 2 })) }));
vi.mock("../services/potw.js", () => ({ listPotw: vi.fn(), topPlayersThisWeek: vi.fn() }));

const { default: router, ratingOrderBy } = await import("./leaderboards.js");

const app = express();
app.use("/api/leaderboards", router);
const server = app.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/leaderboards`;
afterAll(() => server.close());

beforeEach(() => {
  query.mockReset();
  query.mockResolvedValue([]);
});

const sentSql = () => query.mock.calls[0][0] as string;

describe("ratingOrderBy", () => {
  it("sorts by rating, then wins, then matches played, then team id", () => {
    expect(ratingOrderBy("lt")).toBe(
      "lt.rating DESC, lt.wins DESC, (lt.wins + lt.losses) DESC, lt.team_id ASC"
    );
  });
});

describe("GET /api/leaderboards?tab=rating", () => {
  it("uses the tie-break order for the current season", async () => {
    const res = await fetch(`${base}?tab=rating`);
    expect(res.status).toBe(200);
    expect(sentSql()).toContain(`ORDER BY ${ratingOrderBy("lt")}`);
  });

  it("uses the tie-break order for a past season", async () => {
    await fetch(`${base}?tab=rating&season_id=1`);
    expect(sentSql()).toContain("FROM season_records sr");
    expect(sentSql()).toContain(`ORDER BY ${ratingOrderBy("sr")}`);
    expect(query.mock.calls[0][1]).toMatchObject({ season: 1 });
  });

  it("ranks the rows in the order the database returns them", async () => {
    // Two teams on 1200: Alpha has more wins so it comes back first.
    query.mockResolvedValue([
      { team_id: 1, name: "Alpha", tag: "ALP", value: 1200, secondary: 9 },
      { team_id: 2, name: "Bravo", tag: "BRV", value: 1200, secondary: 7 },
    ]);
    const body = (await (await fetch(`${base}?tab=rating`)).json()) as { rows: { rank: number; name: string }[] };
    expect(body.rows.map((r) => [r.rank, r.name])).toEqual([
      [1, "Alpha"],
      [2, "Bravo"],
    ]);
  });
});
