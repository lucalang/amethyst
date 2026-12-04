import { Suspense, lazy, type ComponentType, type ReactNode } from "react";

type Loaded<P> = ComponentType<P> | { default: ComponentType<P> };

/** next/dynamic for the static demos: the bundler inlines the import, React.lazy keeps the loading state. */
export default function dynamic<P extends object>(loader: () => Promise<Loaded<P>>, options: { loading?: () => ReactNode; ssr?: boolean } = {}) {
  const Lazy = lazy(async () => {
    const loaded = await loader();
    return { default: "default" in loaded ? loaded.default : loaded };
  });
  const Component = Lazy as unknown as ComponentType<P>;
  return function DynamicComponent(props: P) {
    return <Suspense fallback={options.loading?.() ?? null}><Component {...props} /></Suspense>;
  };
}
