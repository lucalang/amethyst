/** The pencil the Sketchbook style draws with (sudoku-board.css): lines wander a little and the paper's tooth shows. */
export function SudokuPencil() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <filter id="sdk-pencil" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="2" seed="4" result="wander" />
        <feDisplacementMap in="SourceGraphic" in2="wander" scale="6" xChannelSelector="R" yChannelSelector="G" result="drawn" />
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="9" result="noise" />
        <feColorMatrix in="noise" values="0.6 0.4 0 0 0  0.6 0.4 0 0 0  0.6 0.4 0 0 0  0 0 0 0 1" result="tooth" />
        <feComposite in="drawn" in2="tooth" operator="arithmetic" k1="0" k2="1" k3="0.34" k4="-0.15" result="grained" />
        <feComposite in="grained" in2="drawn" operator="in" />
      </filter>
    </svg>
  );
}
