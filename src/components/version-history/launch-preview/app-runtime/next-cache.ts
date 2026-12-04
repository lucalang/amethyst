/** `next/cache` for whole-app demos: nothing is cached; revalidation re-renders the current page. */
import { demoRuntime } from "./runtime";

const refreshSoon = () => {
  void demoRuntime().then((runtime) => queueMicrotask(runtime.refresh));
};

export const revalidatePath = refreshSoon;
export const revalidateTag = refreshSoon;
export const updateTag = refreshSoon;
export const refresh = refreshSoon;
export const unstable_noStore = () => {};
export const noStore = () => {};
export const unstable_cacheLife = () => {};
export const unstable_cacheTag = () => {};
export const cacheLife = () => {};
export const cacheTag = () => {};
export function unstable_cache<Args extends unknown[], Result>(fn: (...args: Args) => Promise<Result>) {
  return fn;
}
