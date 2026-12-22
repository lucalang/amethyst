import { type PerspectiveCamera, Vector3 } from "three";

/**
 * Looking around the hall: drag to turn, scroll to zoom, and glides to a player's place.
 * World space: y up, the throne towards -z. The places mirror the Blender model.
 */

export type Pose = { eye: Vector3; look: Vector3; fov: number };

const NEAREST = 18;
const WIDEST = 78;

/** Where to stand to see each place, and what to look at. Even ranks are on the left. */
const VISITS: Record<number, { eye: [number, number, number]; look: [number, number, number] }> = {
  1: { eye: [0, 3.95, -10.3], look: [0, 3.95, -14.9] },
  2: { eye: [-3.1, 3.5, -0.9], look: [-4.75, 2.9, -4.55] },
  3: { eye: [3.1, 3.2, -0.9], look: [4.75, 2.6, -4.55] },
  4: { eye: [-1.7, 4.4, -5.2], look: [-5.2, 4.5, -8.9] },
  5: { eye: [1.7, 4.4, -5.2], look: [5.2, 4.5, -8.9] },
  6: { eye: [-4.4, 6.5, -5.1], look: [-6.75, 6.5, -9.5] },
  7: { eye: [4.4, 6.5, -5.1], look: [6.75, 6.5, -9.5] },
  8: { eye: [-4.6, 5.8, 0.6], look: [-7, 6.3, -4.2] },
  9: { eye: [4.6, 5.8, 0.6], look: [7, 6.3, -4.2] },
  10: { eye: [-4.6, 5.8, 11.8], look: [-7, 6.3, 7] },
};

type Options = {
  container: HTMLElement;
  camera: PerspectiveCamera;
  /** The resting view, which drifts a little; the camera returns to it. */
  rest: () => Pose;
  /** With animations off, trips are cuts instead of glides. */
  still: boolean;
  /** Whether the wheel may zoom: not where the page itself scrolls. */
  ownsWheel: () => boolean;
  /** Something moved: the scene has to be drawn. */
  wake: () => void;
  onAway: (away: boolean) => void;
};

const turnBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const angles = (direction: Vector3) => ({ yaw: Math.atan2(-direction.x, -direction.z), pitch: Math.asin(Math.max(-1, Math.min(1, direction.y))) });
const facing = ({ eye, look }: Pose) => angles(look.clone().sub(eye).normalize());

export function createLook({ container, camera, rest, still, ownsWheel, wake, onAway }: Options) {
  let active = false;
  const eye = new Vector3();
  /** What the camera shows now, and where the visitor's hand has turned it: the view glides after the hand. */
  const view = { yaw: 0, pitch: 0, fov: 60 };
  const aim = { yaw: 0, pitch: 0, fov: 60 };
  type Trip = { from: Vector3; over: Vector3; yaw: number; pitch: number; fov: number; to: () => Pose; t: number; seconds: number; home: boolean };
  let trip: Trip | null = null;

  /** Takes over from wherever the camera is now. */
  function begin() {
    trip = null;
    if (active) return;
    active = true;
    eye.copy(camera.position);
    Object.assign(view, angles(camera.getWorldDirection(new Vector3())), { fov: rest().fov });
    Object.assign(aim, view);
    onAway(true);
  }

  function travel(to: () => Pose, home: boolean) {
    begin();
    const end = to();
    const distance = eye.distanceTo(end.eye);
    // Along the middle of the hall and slightly from above, clear of columns and banners.
    const over = eye.clone().add(end.eye).multiplyScalar(0.5);
    if (distance > 4) {
      over.x *= 0.25;
      over.y = Math.max(eye.y, end.eye.y) + 0.5;
    }
    trip = { from: eye.clone(), over, ...view, to, t: 0, seconds: still ? 0 : Math.min(3.4, 1.1 + distance * 0.13), home };
    wake();
  }

  function step(dt: number) {
    if (trip) {
      trip.t = trip.seconds ? Math.min(1, trip.t + dt / trip.seconds) : 1;
      const k = trip.t * trip.t * trip.t * (trip.t * (trip.t * 6 - 15) + 10);
      const end = trip.to();
      const { yaw, pitch } = facing(end);
      eye.set(0, 0, 0).addScaledVector(trip.from, (1 - k) * (1 - k)).addScaledVector(trip.over, 2 * k * (1 - k)).addScaledVector(end.eye, k * k);
      view.yaw = trip.yaw + turnBetween(trip.yaw, yaw) * k;
      view.pitch = trip.pitch + (pitch - trip.pitch) * k;
      view.fov = trip.fov + (end.fov - trip.fov) * k;
      Object.assign(aim, view);
      if (trip.t < 1) return;
      if (trip.home) {
        active = false;
        onAway(false);
      }
      trip = null;
      return;
    }
    const follow = still ? 1 : 1 - Math.exp(-dt * 9);
    view.yaw += (aim.yaw - view.yaw) * follow;
    view.pitch += (aim.pitch - view.pitch) * follow;
    view.fov += (aim.fov - view.fov) * follow;
  }

  let dragging: number | null = null;
  let lastX = 0;
  let lastY = 0;
  const onDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    dragging = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    container.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    if (!dx && !dy) return;
    begin();
    // The hall follows the hand, as if held; zoomed in, it turns more finely.
    const turn = 0.0045 * (view.fov / 60);
    aim.yaw += dx * turn;
    aim.pitch = Math.min(1.35, Math.max(-1.2, aim.pitch + dy * turn));
    wake();
  };
  const onUp = (event: PointerEvent) => {
    if (event.pointerId === dragging) dragging = null;
  };
  const onWheel = (event: WheelEvent) => {
    if (!ownsWheel() || event.ctrlKey) return;
    event.preventDefault();
    begin();
    aim.fov = Math.min(WIDEST, Math.max(NEAREST, aim.fov * Math.exp(Math.max(-120, Math.min(120, event.deltaY)) * 0.0012)));
    wake();
  };

  return {
    /** Whether the visitor is in charge of the camera. */
    get active() {
      return active;
    },
    /** Whether the next frame would look different, for a hall that is otherwise still. */
    get moving() {
      return Boolean(trip) || Math.abs(aim.yaw - view.yaw) + Math.abs(aim.pitch - view.pitch) + Math.abs(aim.fov - view.fov) > 1e-3;
    },
    get fov() {
      return view.fov;
    },
    /** Starts listening once the hall is on screen. */
    open() {
      container.addEventListener("pointerdown", onDown);
      container.addEventListener("pointermove", onMove);
      container.addEventListener("pointerup", onUp);
      container.addEventListener("pointercancel", onUp);
      container.addEventListener("wheel", onWheel, { passive: false });
    },
    /** Moves the camera while the visitor is in charge. */
    update(dt: number) {
      step(dt);
      camera.position.copy(eye);
      camera.rotation.set(view.pitch, view.yaw, 0, "YXZ");
    },
    visit(rank: number) {
      const place = VISITS[rank];
      if (!place) return;
      const pose = { eye: new Vector3(...place.eye), look: new Vector3(...place.look), fov: 60 };
      travel(() => pose, false);
    },
    home() {
      if (active) travel(rest, true);
    },
    destroy() {
      container.removeEventListener("pointerdown", onDown);
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerup", onUp);
      container.removeEventListener("pointercancel", onUp);
      container.removeEventListener("wheel", onWheel);
    },
  };
}
