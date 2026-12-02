export function Vehicle({ locked }: { locked: boolean }) {
  return (
    <svg
      viewBox='0 0 640 340'
      role='img'
      aria-label='Vista superior do veículo Atlas E1'
      className={'vehicle-illustration ' + (locked ? 'locked' : '')}
    >
      <defs>
        <linearGradient id='body' x1='0' y1='0' x2='0' y2='1'>
          <stop stopColor='#d2dbe4' />
          <stop offset='.45' stopColor='#6a8093' />
          <stop offset='1' stopColor='#bac9d4' />
        </linearGradient>
        <linearGradient id='glass'>
          <stop stopColor='#101b2b' />
          <stop offset='.5' stopColor='#294052' />
          <stop offset='1' stopColor='#0c1422' />
        </linearGradient>
      </defs>
      <ellipse
        cx='320'
        cy='184'
        rx='235'
        ry='100'
        fill='#050a12'
        opacity='.5'
      />
      <g fill='#080e16' stroke='#263344' strokeWidth='4'>
        <rect x='169' y='76' width='63' height='29' rx='9' />
        <rect x='169' y='239' width='63' height='29' rx='9' />
        <rect x='426' y='76' width='63' height='29' rx='9' />
        <rect x='426' y='239' width='63' height='29' rx='9' />
      </g>
      <path
        d='M120 126 Q131 96 198 96 L461 96 Q508 102 535 133 L548 163 L544 210 Q520 245 466 249 L197 249 Q139 247 119 220 Q99 181 120 126Z'
        fill='url(#body)'
        stroke='#a4b6c5'
        strokeWidth='2'
      />
      <path
        d='M231 111 L382 111 Q413 135 416 171 Q413 211 382 234 L231 234 Q263 174 231 111Z'
        fill='url(#glass)'
        stroke='#70889c'
        strokeWidth='3'
      />
      <path
        d='M280 116 L354 116 Q376 170 354 229 L280 229 Q299 171 280 116Z'
        fill='#566f82'
        stroke='#8ba0b1'
        strokeWidth='2'
      />
      <path
        d='M162 113 Q145 172 162 230 M437 110 Q463 172 437 234'
        fill='none'
        stroke='#61798d'
        strokeWidth='2'
      />
      <path
        d='M209 99 L399 99 M209 247 L399 247'
        className='door-light'
        fill='none'
        strokeWidth='5'
        strokeLinecap='round'
      />
      <g fill='#93b1c8'>
        <rect x='290' y='96' width='22' height='5' rx='2' />
        <rect x='290' y='244' width='22' height='5' rx='2' />
      </g>
      <path
        d='M523 126 L534 147 M532 200 L522 222'
        stroke='#dbfaff'
        strokeWidth='5'
        strokeLinecap='round'
      />
      <path
        d='M124 131 L119 150 M119 200 L125 218'
        stroke='#e97767'
        strokeWidth='4'
        strokeLinecap='round'
      />
      <path
        d='M240 88 L226 75 L213 77 L218 95 M240 256 L226 269 L213 267 L218 249'
        fill='#657d90'
      />
    </svg>
  );
}
