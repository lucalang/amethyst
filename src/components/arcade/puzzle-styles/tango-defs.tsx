/** Relief filters for Tango's Coin Cabinet style. Sizes are in symbol units, so the relief scales with the cell. */
export function TangoDefs() {
  const light = <feDistantLight azimuth={235} elevation={50} />;
  const region = { x: "-30%", y: "-30%", width: "160%", height: "160%", colorInterpolationFilters: "sRGB" } as const;
  return (
    <svg aria-hidden className="absolute size-0">
      <defs>
        {/* Struck metal: the symbol stands up from the coin with lit and shaded edges. */}
        <filter id="tango-struck" {...region}>
          <feGaussianBlur in="SourceAlpha" stdDeviation="0.35" result="edge" />
          <feGaussianBlur in="SourceAlpha" stdDeviation="1.3" result="swell" />
          <feComposite in="edge" in2="swell" operator="arithmetic" k1={0} k2={0.42} k3={0.58} k4={0} result="height" />
          <feDiffuseLighting in="height" surfaceScale={3.4} diffuseConstant={1.3} lightingColor="#ffffff" result="shade">
            {light}
          </feDiffuseLighting>
          <feComposite in="SourceGraphic" in2="shade" operator="arithmetic" k1={1} k2={0} k3={0} k4={0} result="metal" />
          <feSpecularLighting in="height" surfaceScale={3.4} specularConstant={0.8} specularExponent={34} lightingColor="#fffdf2" result="glint">
            {light}
          </feSpecularLighting>
          <feComposite in="metal" in2="glint" operator="arithmetic" k1={0} k2={1} k3={1} k4={0} />
          <feComposite in2="SourceAlpha" operator="in" />
          <feDropShadow dx={0.3} dy={0.55} stdDeviation={0.35} floodColor="#120a02" floodOpacity={0.75} />
        </filter>
        {/* Enamel: the symbol's own color, poured inside a thin raised metal rim. */}
        <filter id="tango-enamel" {...region}>
          <feMorphology in="SourceAlpha" operator="dilate" radius={0.75} result="outer" />
          <feGaussianBlur in="outer" stdDeviation="0.35" result="height" />
          <feDiffuseLighting in="height" surfaceScale={2} diffuseConstant={1.28} lightingColor="#fbeecb" result="rimLight">
            {light}
          </feDiffuseLighting>
          <feComposite in="rimLight" in2="outer" operator="in" result="rim" />
          <feGaussianBlur in="SourceAlpha" stdDeviation="0.7" result="dome" />
          <feSpecularLighting in="dome" surfaceScale={1.6} specularConstant={0.55} specularExponent={22} lightingColor="#ffffff" result="glint">
            {light}
          </feSpecularLighting>
          <feComposite in="SourceGraphic" in2="glint" operator="arithmetic" k1={0} k2={1} k3={0.9} k4={0} />
          <feComposite in2="SourceAlpha" operator="in" result="enamel" />
          <feMerge>
            <feMergeNode in="rim" />
            <feMergeNode in="enamel" />
          </feMerge>
          <feDropShadow dx={0.25} dy={0.5} stdDeviation={0.35} floodColor="#120a02" floodOpacity={0.7} />
        </filter>
      </defs>
    </svg>
  );
}
