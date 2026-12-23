export type Spring = { value: number; target: number; velocity: number };
export const spring = (value = 0): Spring => ({ value, target: value, velocity: 0 });

/** Critically damped follow: frame-rate independent, quick to respond and never overshoots. */
export function follow(s: Spring, time: number, dt: number) {
  const omega = 2 / time;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = s.value - s.target;
  const temp = (s.velocity + omega * change) * dt;
  const next = s.target + (change + temp) * decay;
  if (change !== 0 && change < 0 === next > s.target) {
    s.value = s.target;
    s.velocity = 0;
  } else {
    s.value = next;
    s.velocity = (s.velocity - omega * temp) * decay;
  }
}
