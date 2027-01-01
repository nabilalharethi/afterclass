import { policies, position, names } from "./simulation.mjs";
import { seating } from "./interior.mjs";
import { stamp } from "./outlook.mjs";

// Walk the actual arrival order, including its ID tie-break. Advice does not
// entitle the student to a desk. Only the arrival order determines admission.
export function journeys(run, id) {
  return Object.fromEntries(
    Object.entries(run.plans).map(([policy, plan]) => {
      const p = plan.people.find((x) => x.id === id);
      if (!p) throw RangeError("Unknown student");
      const arrivals = plan.people.filter((x) => x.target === p.target);
      const ahead = arrivals.indexOf(p);
      const capacity = run.seats[p.target];
      const free = Math.max(0, capacity - ahead);
      const fullAt = arrivals[capacity - 1]?.arrival;
      let desk = null;
      if (p.seated) {
        const before = seating(p.target, capacity, ahead);
        const after = seating(p.target, capacity, ahead + 1);
        after.forEach((rooms, level) =>
          rooms.forEach(({ name, states }, side) => {
            const seat = states.findIndex((status, i) => status !== before[level][side].states[i]);
            if (seat >= 0) desk = { level, name, seat, id };
          }),
        );
      }
      return [
        policy,
        { ...p, policy, ahead, free, capacity, fullAt, desk, demand: arrivals.length },
      ];
    }),
  );
}

export function progress(p, t) {
  return Math.max(0, Math.min(1, (t - p.depart) / (p.arrival - p.depart)));
}
export function equivalentTime(from, to, t) {
  if (t < from.depart) return Math.min(t, to.depart);
  if (t >= from.arrival) return to.arrival;
  return to.depart + progress(from, t) * (to.arrival - to.depart);
}

// Center on the mapped route. Smooth the direction over the next few metres
// so turns are continuous in both playback directions.
export function tracking(route, f) {
  const [x, y] = position(route, f);
  const a = position(route, f - 4 / route.metres),
    b = position(route, f + 7 / route.metres);
  const angle = Math.atan2(a[0] - b[0], a[1] - b[1]);
  return { x, y, angle };
}

export function explanation(all, policy) {
  const p = all[policy];
  const rule = {
    shared: "Everyone is offered the building with the most vacancies at noon.",
    nearest: "Each person is offered their shortest open route.",
    coordinated:
      "The planner matches students to the available seats to minimise total walking. Anyone left without a match is directed to their nearest open building.",
  }[policy];
  const choice = p.follows
    ? "Student #" + p.id + " follows the suggestion to walk to " + names[p.target] + "."
    : "Student #" +
      p.id +
      " ignores the suggestion (" +
      names[p.advice] +
      ") and walks to the nearest open building (" +
      names[p.target] +
      ").";
  const site = p.target === "UB" ? "the library" : names[p.target];
  const order =
    p.ahead === 0
      ? `Student #${p.id} reaches ${site} first.`
      : `${p.ahead === 1 ? "One student reaches" : p.ahead + " students reach"} ${site} before #${p.id}.`;
  const result = p.seated
    ? `${p.free} of ${p.capacity} seats ${p.free === 1 ? "is" : "are"} still free on arrival.`
    : `The last of ${p.capacity} seats goes at ${stamp(p.fullAt)}.`;
  const same = Object.values(all)
    .filter((q) => q.target === p.target && q.seated !== p.seated)
    .sort((a, b) => Math.abs(b.ahead - p.ahead) - Math.abs(a.ahead - p.ahead))[0];
  const extra = same
    ? ` With “${policies[same.policy]}”, the same walk puts ${same.ahead === 0 ? "no one" : same.ahead === 1 ? "one student" : same.ahead + " students"} ahead of #${p.id}.`
    : "";
  const nearest = all.nearest;
  const diff = Math.round(p.metres - nearest.metres);
  const tradeoff =
    diff > 0
      ? ` This walk is ${diff} m longer than the walk to ${names[nearest.target]}. Under “Nearest building”, #${p.id} ${nearest.seated ? "finds a seat" : "arrives after the last seat is taken"}.`
      : "";
  return { rule, choice, order, result, extra, tradeoff };
}
