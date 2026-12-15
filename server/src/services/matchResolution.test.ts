import { describe, it, expect, vi, beforeEach } from "vitest";

// matchResolution talks to MySQL and a few side-effect services. We replace the
// DB with a small fake connection and stub the side effects, so the tests only
// check the resolution logic itself.

const notifyTeam = vi.fn();
const createDispute = vi.fn();
const awardMatchXp = vi.fn();
const checkMilestoneTrophies = vi.fn();

vi.mock("./notifications.js", () => ({ notifyTeam: (...a: unknown[]) => notifyTeam(...a) }));
vi.mock("./disputes.js", () => ({ createDispute: (...a: unknown[]) => createDispute(...a) }));
vi.mock("./xp.js", () => ({ awardMatchXp: (...a: unknown[]) => awardMatchXp(...a) }));
vi.mock("./trophies.js", () => ({ checkMilestoneTrophies: (...a: unknown[]) => checkMilestoneTrophies(...a) }));

type Row = Record<string, unknown>;
interface FakeDb {
  match?: Row;
  results: Row[];
  ratings: Row[];
  activeSeasonId?: number;
}

let db: FakeDb;
let queries: { sql: string; params?: Record<string, unknown> }[];

// Very small stand-in for a mysql2 connection: answers the SELECTs the module
// makes and records every statement so we can assert on the writes.
const conn = {
  query: vi.fn(async (sql: string, params?: Record<string, unknown>) => {
    queries.push({ sql, params });
    if (/FROM matches WHERE id/.test(sql)) return [db.match ? [db.match] : []];
    if (/SELECT submitting_team_id, winner_team_id/.test(sql)) return [db.results];
    if (/SELECT submitting_user_id/.test(sql)) {
      const r = db.results.find((x) => x.submitting_team_id === params?.t);
      return [r ? [r] : []];
    }
    if (/SELECT team_id, rating FROM ladder_teams/.test(sql)) return [db.ratings];
    if (/FROM seasons WHERE is_active/.test(sql)) return [db.activeSeasonId ? [{ id: db.activeSeasonId }] : []];
    return [[]];
  }),
};

vi.mock("../db/pool.js", () => ({
  withTransaction: (fn: (c: typeof conn) => unknown) => fn(conn),
}));

const { tryResolveMatch, forfeitMatch } = await import("./matchResolution.js");

const A = 10; // challenger
const B = 20; // challenged
const baseMatch = { id: 1, ladder_id: 5, challenger_team_id: A, challenged_team_id: B, status: "awaiting_results" };

const statusWrites = () =>
  queries.filter((q) => /UPDATE matches SET status/.test(q.sql)).map((q) => q.sql.match(/status = '(\w+)'/)?.[1]);
const ladderUpdate = (team: number) =>
  queries.find((q) => /UPDATE ladder_teams SET/.test(q.sql) && q.params?.team === team);

beforeEach(() => {
  vi.clearAllMocks();
  queries = [];
  db = {
    match: { ...baseMatch },
    results: [],
    ratings: [
      { team_id: A, rating: 1000 },
      { team_id: B, rating: 1000 },
    ],
  };
});

describe("tryResolveMatch", () => {
  it("waits when only one team has reported", async () => {
    db.results = [{ submitting_team_id: A, winner_team_id: A, submitting_user_id: 7 }];

    await expect(tryResolveMatch(1)).resolves.toBe("awaiting_results");
    expect(statusWrites()).toEqual(["awaiting_results"]);
    expect(notifyTeam).not.toHaveBeenCalled();
  });

  it("completes the match when both reports agree", async () => {
    db.results = [
      { submitting_team_id: A, winner_team_id: A, submitting_user_id: 7 },
      { submitting_team_id: B, winner_team_id: A, submitting_user_id: 8 },
    ];

    await expect(tryResolveMatch(1)).resolves.toBe("completed");
    expect(statusWrites()).toEqual(["completed"]);
    // Equal ratings with K = 32: winner +16, loser -16.
    expect(ladderUpdate(A)?.params).toMatchObject({ rating: 1016, delta: 16 });
    expect(ladderUpdate(B)?.params).toMatchObject({ rating: 984, delta: -16 });
    expect(createDispute).not.toHaveBeenCalled();
    expect(notifyTeam).toHaveBeenCalledWith(A, "match_completed", expect.objectContaining({ won: true }), undefined, conn);
    expect(notifyTeam).toHaveBeenCalledWith(B, "match_completed", expect.objectContaining({ won: false }), undefined, conn);
  });

  it("opens a dispute when the reports conflict and does not touch ratings", async () => {
    db.results = [
      { submitting_team_id: A, winner_team_id: A, submitting_user_id: 7 },
      { submitting_team_id: B, winner_team_id: B, submitting_user_id: 8 },
    ];

    await expect(tryResolveMatch(1)).resolves.toBe("disputed");
    expect(statusWrites()).toEqual(["disputed"]);
    expect(createDispute).toHaveBeenCalledWith(conn, 1, A, 7, expect.any(String), null);
    expect(notifyTeam).toHaveBeenCalledWith(A, "match_disputed", { match_id: 1 }, undefined, conn);
    expect(notifyTeam).toHaveBeenCalledWith(B, "match_disputed", { match_id: 1 }, undefined, conn);
    expect(ladderUpdate(A)).toBeUndefined();
    expect(ladderUpdate(B)).toBeUndefined();
  });

  it("leaves an already disputed match alone", async () => {
    db.match = { ...baseMatch, status: "disputed" };

    await expect(tryResolveMatch(1)).resolves.toBe("disputed");
    expect(statusWrites()).toEqual([]);
  });

  it("throws for a match that does not exist", async () => {
    db.match = undefined;
    await expect(tryResolveMatch(99)).rejects.toThrow("Match 99 not found");
  });

  it("writes season records only when a season is active", async () => {
    db.results = [
      { submitting_team_id: A, winner_team_id: B, submitting_user_id: 7 },
      { submitting_team_id: B, winner_team_id: B, submitting_user_id: 8 },
    ];
    db.activeSeasonId = 3;

    await tryResolveMatch(1);
    const seasonWrites = queries.filter((q) => /INSERT INTO season_records/.test(q.sql));
    expect(seasonWrites).toHaveLength(2);
    expect(seasonWrites[0].params).toMatchObject({ season: 3, team: B, w: 1, l: 0 });
  });
});

describe("forfeitMatch (no-show)", () => {
  it("gives the win to the team that showed up and records the forfeit", async () => {
    const res = await forfeitMatch(conn as never, baseMatch, B, "no_show");

    expect(res).toEqual({ winnerDelta: 16, loserDelta: -16 });
    const forfeit = queries.find((q) => /SET forfeit_type/.test(q.sql));
    expect(forfeit?.params).toMatchObject({ team: B, id: 1 });
    expect(ladderUpdate(A)?.params).toMatchObject({ delta: 16 });
    expect(notifyTeam).toHaveBeenCalledWith(B, "match_forfeited", { match_id: 1, forfeited: true }, undefined, conn);
  });
});
