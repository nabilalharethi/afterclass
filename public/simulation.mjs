export const starts = ["K", "H", "M", "D", "N"];
export const stops = ["UB", "B", "G"];
export const names = { UB: "University Library", B: "Building B", G: "Building G" };
export const policies = {
  shared: "Most free seats",
  nearest: "Nearest building",
  coordinated: "Coordinated",
};
export const defaults = Object.freeze({
  students: 96,
  origin: "mixed",
  load: "typical",
  closed: "none",
  follow: 100,
  policy: "coordinated",
});
export function valid(x) {
  return (
    !!x &&
    typeof x === "object" &&
    !Array.isArray(x) &&
    Object.keys(x).length === 6 &&
    Object.keys(defaults).every((k) => Object.hasOwn(x, k)) &&
    Number.isInteger(x.students) &&
    x.students >= 1 &&
    x.students <= 200 &&
    ["mixed", ...starts].includes(x.origin) &&
    ["quiet", "typical", "exam"].includes(x.load) &&
    ["none", ...stops].includes(x.closed) &&
    [0, 25, 50, 75, 100].includes(x.follow) &&
    typeof x.policy === "string" &&
    Object.hasOwn(policies, x.policy)
  );
}
export function supply(s) {
  const seats = { quiet: [50, 30, 40], typical: [35, 21, 28], exam: [20, 12, 16] }[s.load];
  return Object.fromEntries(stops.map((d, i) => [d, s.closed === d ? 0 : seats[i]]));
}
// Rectangular Hungarian algorithm. A row is a student, a column one seat.
// If capacity runs out, remaining columns cost the nearest walk, without a seat.
export function match(cost) {
  const m = cost.length,
    n = cost[0].length;
  const u = new Float64Array(m + 1),
    v = new Float64Array(n + 1),
    p = new Int32Array(n + 1),
    from = new Int32Array(n + 1);
  for (let i = 1; i <= m; i++) {
    p[0] = i;
    let j = 0;
    const min = new Float64Array(n + 1).fill(Infinity),
      used = new Uint8Array(n + 1);
    do {
      used[j] = 1;
      const a = p[j];
      let d = Infinity,
        next = 0;
      for (let b = 1; b <= n; b++)
        if (!used[b]) {
          const z = cost[a - 1][b - 1] - u[a] - v[b];
          if (z < min[b]) {
            min[b] = z;
            from[b] = j;
          }
          if (min[b] < d) {
            d = min[b];
            next = b;
          }
        }
      for (let b = 0; b <= n; b++) {
        if (used[b]) {
          u[p[b]] += d;
          v[b] -= d;
        } else min[b] -= d;
      }
      j = next;
    } while (p[j]);
    do {
      const t = from[j];
      p[j] = p[t];
      j = t;
    } while (j);
  }
  const answer = Array(m);
  for (let j = 1; j <= n; j++) if (p[j]) answer[p[j] - 1] = j - 1;
  return answer;
}
export function network(data) {
  const xy = (i) => data.nodes.slice(2 * i, 2 * i + 2);
  const graph = Array.from({ length: data.nodes.length / 2 }, () => []);
  for (const [a, b, d] of data.links) {
    graph[a].push([b, d]);
    graph[b].push([a, d]);
  }
  const routes = {};
  for (const target of stops) {
    const start = data.labels[target][2];
    const dist = new Float64Array(graph.length).fill(Infinity),
      next = new Int32Array(graph.length).fill(-1);
    dist[start] = 0;
    const q = new Set([start]);
    while (q.size) {
      let a = q.values().next().value;
      for (const i of q) if (dist[i] < dist[a]) a = i;
      q.delete(a);
      for (const [b, d] of graph[a])
        if (dist[a] + d < dist[b]) {
          dist[b] = dist[a] + d;
          next[b] = a;
          q.add(b);
        }
    }
    for (const o of starts) {
      const n = data.labels[o][2],
        points = [];
      if (!Number.isFinite(dist[n])) throw Error("Disconnected building " + o);
      for (let i = n; i >= 0; i = next[i]) points.push([...xy(i), (dist[n] - dist[i]) / 10]);
      routes[o + target] = { points, metres: dist[n] / 10 };
    }
  }
  return routes;
}
export function position(route, fraction) {
  const d = Math.min(1, Math.max(0, fraction)) * route.metres,
    p = route.points;
  for (let i = 1; i < p.length; i++) {
    const [x, y, t] = p[i],
      [a, b, s] = p[i - 1];
    if (t >= d) return [a + ((x - a) * (d - s)) / (t - s), b + ((y - b) * (d - s)) / (t - s)];
  }
  return p.at(-1).slice(0, 2);
}
export function compare(routes, s) {
  if (!valid(s)) throw Error("Invalid experiment");
  const seats = supply(s),
    open = stops.filter((d) => seats[d]);
  const shared = open.reduce((a, b) => (seats[a] >= seats[b] ? a : b));
  const slots = open.flatMap((d) => Array(seats[d]).fill(d));
  while (slots.length < s.students) slots.push(null);
  let seed = 9421;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cohort = Array.from({ length: s.students }, (_, i) => {
    const o = s.origin === "mixed" ? starts[i % starts.length] : s.origin;
    const walk = (d) => routes[o + d].metres;
    const nearest = open.reduce((a, b) => (walk(a) <= walk(b) ? a : b));
    return {
      id: i + 1,
      o,
      nearest,
      walk,
      speed: 60 + 30 * rand(),
      depart: 45 * rand(),
      lot: rand(),
    };
  }).sort((a, b) => a.lot - b.lot);
  const assigned = match(
    cohort.map((a) => slots.map((d) => Math.round(a.walk(d || a.nearest) * 10))),
  );
  const followers = Math.round((s.follow * s.students) / 100);
  const plans = {};
  for (const policy of Object.keys(policies)) {
    const people = cohort
      .map((a, i) => {
        const advice =
          policy === "nearest"
            ? a.nearest
            : policy === "shared"
              ? shared
              : slots[assigned[i]] || a.nearest;
        const target = i < followers ? advice : a.nearest,
          metres = a.walk(target);
        return {
          id: a.id,
          o: a.o,
          target,
          advice,
          follows: i < followers,
          metres,
          depart: a.depart,
          arrival: a.depart + (60 * metres) / a.speed,
        };
      })
      .sort((a, b) => a.arrival - b.arrival || a.id - b.id);
    const totals = Object.fromEntries(
      stops.map((d) => [d, { capacity: seats[d], sent: 0, seated: 0 }]),
    );
    let seated = 0,
      walk = 0;
    for (const person of people) {
      const t = totals[person.target];
      person.seated = ++t.sent <= t.capacity;
      if (person.seated) {
        t.seated++;
        seated++;
      }
      walk += person.metres;
    }
    plans[policy] = {
      totals,
      people,
      seated,
      mean: walk / people.length,
      missed: people.length - seated,
    };
  }
  return {
    plans,
    seats,
    followers,
    duration:
      Math.ceil(Math.max(...Object.values(plans).map((p) => p.people.at(-1).arrival)) / 30) * 30,
  };
}
export function frame(plan, t) {
  const counts = Object.fromEntries(stops.map((d) => [d, 0]));
  let seated = 0,
    missed = 0,
    walking = 0,
    waiting = 0;
  for (const p of plan.people) {
    if (t < p.depart) waiting++;
    else if (t < p.arrival) walking++;
    else if (p.seated) {
      seated++;
      counts[p.target]++;
    } else missed++;
  }
  return { counts, seated, missed, walking, waiting };
}
