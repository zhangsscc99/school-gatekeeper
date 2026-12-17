import { CLASS_STATE_LABELS, CONTRABAND_INFO } from '../core/constants.js';

// Base haircut, hair colour, sunlit planes, satchel and expression.
// Colours and accessories identify the same student after a change of hairstyle.
const portraits = [
  ['tuft', '#343249', '#575571', '#207687', 'grin'],
  ['bun', '#573343', '#904f53', '#986095', 'smile'],
  ['crop', '#543333', '#925246', '#465ca2', 'calm'],
  ['bob', '#2e3048', '#5d5478', '#268886', 'grin'],
  ['sweep', '#342d42', '#69505d', '#3564a3', 'smile'],
  ['twins', '#50323d', '#99574a', '#be6443', 'calm'],
  ['crop', '#2e3644', '#535b68', '#379080', 'smile'],
  ['bob', '#653943', '#ad6253', '#4a68a5', 'calm'],
  ['tuft', '#4d3439', '#865044', '#af663c', 'smile'],
  ['bun', '#333049', '#635779', '#367788', 'grin'],
];

// Alternate on different queue appearances, never on search or a camera turn.
const alternateCut = {
  tuft: 'sweep', sweep: 'crop', crop: 'tuft',
  bun: 'twins', twins: 'bob', bob: 'bun',
};

function portrait(student) {
  const index = Number(student.id?.match(/(\d+)$/)?.[1] || (student.seatIndex ?? 0) + 1) - 1;
  const [cut, dark, light, bag, mood] = portraits[index % portraits.length] || portraits[0];
  const everydayCut = student.queueIndex % 2 === 1 ? alternateCut[cut] : cut;
  return {
    cut: student.visibleTraits?.includes('long_hair') ? 'long' : everydayCut,
    dark, light, bag, mood,
    skin: student.skinTone || '#ffdbba',
    shirt: student.shirtTone || '#edf5ff',
    glasses: index === 2 || index === 7,
    freckles: index === 0 || index === 5,
    behaved: student.behavedRemainingMs > 0,
  };
}

const ink = '#32273b';
const outline = `stroke="${ink}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;
const mirror = (draw) => [1, -1].map(side => `<g transform="scale(${side} 1)">${draw(side)}</g>`).join('');
const repeat = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
const sparkle = 'M0 -10 Q1 -1 8 0 Q1 1 0 10 Q-1 1 -8 0 Q-1 -1 0 -10Z';

// Each fringe closes along the upper silhouette. Rear views share the crown.
const crowns = {
  tuft: 'M-52 74Q-64 57-55 38L-62 39Q-55 24-40 19L-45 12L-22 14Q-10 4 8 4L3 11Q22 6 41 16L33 18Q60 26 55 54L59 52L51 75',
  sweep: 'M-52 75Q-66 52-50 30L-58 30Q-47 15-24 15Q-9 1 24 9L18 12Q56 13 55 53L60 49Q59 65 51 75',
  crop: 'M-52 76Q-60 53-53 40Q-62 24-42 21Q-39 7-21 12Q-9 0 4 10Q23 3 30 15Q51 11 49 29Q64 32 53 56L51 76',
  bob: 'M-54 78Q-63 7-1 8Q58 5 54 78',
  bun: 'M-51 73Q-62 39-39 23Q-22 10-2 14Q54 10 54 62L51 76',
  twins: 'M-52 75Q-64 9-4 10Q58 5 52 75',
  long: 'M-53 75Q-59 10-5 9Q54 4 54 75',
};
const fringes = {
  tuft: 'L45 84L41 58L26 44L31 57Q12 50 6 40Q1 53-17 57L-12 47Q-24 59-39 61L-44 82Z',
  sweep: 'L45 82L39 58Q25 52 19 38Q10 56-21 59L-10 50Q-23 57-39 60L-44 82Z',
  crop: 'L44 78L40 51Q25 56 18 45Q12 54-4 47Q-18 56-28 48L-40 54L-45 79Z',
  bob: 'L43 94L38 56L19 56L14 40L12 56L-18 56L-19 45L-23 56L-39 55L-44 92Z',
  bun: 'L43 84L38 54Q15 51 2 36Q-10 52-37 56L-45 84Z',
  twins: 'L44 84L39 54L27 56L20 44L20 56L-8 55L-11 42L-18 55L-39 58L-44 84Z',
  long: 'L44 91L38 54Q23 54 8 36Q-6 55-35 58L-40 53L-45 91Z',
};

function hairBack({ cut, dark, light }) {
  return `<g class="art-hair-back" fill="${dark}">
    ${cut === 'bun' ? `<path d="M-29 27C-40 7-21-5-7 1C10-5 35 4 27 26Z"/>
      <path d="M-24 12Q-18 2-7 4L-14 10Q-4 4 10 5Q-5 8-11 15Z" fill="${light}" stroke="none"/>
      <path d="M-27 18Q-4 6 21 16" fill="none" stroke="#f6b441" stroke-width="6"/>` : ''}
    ${cut === 'twins' ? mirror(() => `<path d="M43 39Q71 33 68 59Q67 75 75 82Q54 87 46 70Z"/>
      <path fill="${light}" stroke="none" d="M56 44Q69 46 63 69L59 60L55 64Z"/>
      <circle cx="49" cy="48" r="7" fill="#ffc353"/>`) : ''}
    ${cut === 'bob' ? '<path d="M-54 59L-58 97Q-48 106-28 105L-25 98L-24 105L25 105L28 97L30 105Q49 106 58 96L54 57Z"/>' : ''}
    <path d="M-52 74Q-48 12 0 16Q48 12 51 75Q45 106 0 105Q-47 106-52 74Z"/>
  </g>`;
}

function face(p, mood, makeup) {
  const shut = mood === 'sleep';
  const worried = mood === 'pant' || mood === 'nervous';
  const mouth = {
    grin: 'M-10 90Q0 93 10 90Q7 101 0 100Q-8 100-10 90Z',
    smile: 'M-7 92Q0 98 7 92',
    calm: 'M-4 94Q0 95 4 94',
    nervous: 'M-6 96Q0 91 6 96',
    pant: 'M-8 96C-9 84 10 84 8 96Q0 102-8 96Z',
    sleep: 'M-4 94Q0 98 4 94',
    distracted: 'M-3 94a4 5 0 1 0 8 0a4 5 0 1 0-8 0',
    focused: 'M-5 94L5 94',
  };
  return `<path d="M-48 65Q-57 65-55 77Q-53 88-41 86Q-30 106 0 110Q31 107 41 86Q55 88 56 76Q56 65 48 65L37 31H-37Z" fill="${p.skin}"/>
    <path fill="#e8866a" opacity=".4" stroke="none" d="M-46 72L-48 48L30 29L46 48L43 81L37 64L26 60L23 62L11 53Q2 64-25 64L-22 60L-38 65L-43 80Z"/>
    ${mirror(side => {
      const gazeX = mood === 'distracted' ? 5 * side : 0;
      const gazeY = mood === 'distracted' ? -4 : mood === 'focused' ? 3 : 0;
      return `<path d="M51 75Q45 71 45 80" fill="none" stroke="#cb765f"/>
        <ellipse cx="32" cy="85" rx="9" ry="4.6" fill="${makeup ? '#ff5d8c' : '#f98b78'}" opacity=".55" stroke="none"/>
        ${p.freckles ? '<path d="M29 83h.1M35 82h.1M32 86h.1" stroke="#b8624c"/>' : ''}
        <path d="${worried ? 'M12 56Q15 61 29 62' : 'M13 61Q21 57 29 61'}" fill="none" stroke="${p.dark}" stroke-width="2.8"/>
        ${shut ? '<path d="M10 74Q20 83 31 74" fill="none" stroke-width="4"/>' : `
          <path d="M10 76Q11 64 21 65Q31 64 32 74Q25 83 12 80Z" fill="#fffcf6" stroke="none"/>
          <g transform="translate(${gazeX} ${gazeY})" stroke="none">
            <ellipse cx="20" cy="73" rx="7.4" ry="8.8" fill="${ink}"/>
            <path d="M15 76Q20 79 25 76Q21 84 15 76" fill="#ba7252"/>
            <circle cx="${20 - side * 2.5}" cy="70" r="2.7" fill="white"/>
            <circle cx="${20 + side * 3}" cy="75" r="1.1" fill="#ffe090"/>
          </g>
          <path d="M10 71Q18 60 31 68" stroke-width="2.8" fill="none"/>
          ${makeup ? '<path class="art-liner" d="M8 72Q13 57 29 64L40 60L32 72Q20 63 8 72Z" fill="#3d193d" stroke="#a7195f"/><path d="M27 66L32 59M32 68L38 64" stroke-width="3"/>' : ''}
        `}
        ${p.glasses && !makeup ? '<rect x="6" y="63" width="31" height="21" rx="9" fill="#adefff" fill-opacity=".13" stroke-width="3"/><path d="M0 70H6M38 70L44 68"/>' : ''}`;
    })}
    <path d="M-1 84l-1 2h3" stroke="#d8856f" stroke-width="1.6" fill="none"/>
    ${makeup ? `<g class="art-lipstick"><path d="M-12 92Q-6 86 0 90Q6 86 12 92Q0 107-12 92Z" fill="#ed185c" stroke="#b31253"/>
      <path d="M-4 96h5" stroke="#ffb2b1"/></g>` :
      `<path class="art-mouth" d="${mouth[mood]}" fill="${['grin', 'pant', 'distracted'].includes(mood) ? '#ac504f' : 'none'}" stroke="#67333a"/>`}
    ${p.behaved ? '<path class="art-behaved" d="M-6 95Q0 92 6 95" stroke="#67333a" fill="none"/>' : ''}
  `;
}

function head(p, mood, { back = false, makeup = false } = {}) {
  return `${hairBack(p)}
    ${back ? '' : face(p, mood, makeup)}
    <g class="art-fringe" fill="${p.dark}">
      <path d="${crowns[p.cut]}${back ? 'Q40 109 0 106Q-43 107-52 74Z' : fringes[p.cut]}"/>
      <g stroke="none" fill="${p.light}">
        <path d="M-47 46Q-40 17 0 16Q-17 18-24 31Q-10 20 7 19Q-12 24-18 36L-24 35L-33 45L-34 39Z"/>
        <path d="M14 18Q39 19 46 43L36 36L36 42Q27 25 14 18"/>
        <path d="M-41 35L-36 28L-39 36ZM-34 31L-31 27L-30 31Z" fill="#ffdbad"/>
        ${back ? '<path d="M-47 65Q-42 84-22 93L-25 87Q-12 96 6 99Q-39 101-47 65"/>' : ''}
      </g>
      ${p.cut === 'bob' || p.cut === 'long' ? '<path d="M-47 49l12 -5M-46 54l12 -5" stroke="#ffd86b" stroke-width="3.3"/>' : ''}
    </g>`;
}

function uniform(p, traits) {
  const missing = traits.has('missing_button');
  return `<path fill="${p.shirt}" d="M-66 145Q-65 116-24 112H24Q65 116 66 145L56 223Q0 231-56 223Z"/>
    <path d="M-53 165L-36 210L-23 204L-30 217L51 214L53 223Q0 229-56 222Z" fill="#b1c7e3" stroke="none"/>
    <path d="M-12 101V117L0 128L12 117V101" fill="${p.skin}"/>
    <path d="M-24 112L0 144L24 112L42 118L0 158L-42 118Z" fill="#274778"/>
    <path d="M-35 117L0 151L35 117" stroke="#f2ffff" fill="none" stroke-width="2"/>
    <path d="M-8 156V223M8 156V223" stroke="#afbed4" stroke-width="1.4"/>
    ${[165,187,209].map(y => missing && y === 187 ?
      `<g class="art-missing-button"><circle cy="187" r="10" stroke="#b42927" stroke-dasharray="4 4" fill="#fff0da"/>
       <path d="M-5 182l10 10m0 -10l-10 10" stroke="#d63728" stroke-width="3.6"/></g>` :
      `<g class="art-button"><circle cy="${y}" r="5.2" fill="#384a6e"/><path d="M-2 ${y-2}h2" stroke="#fff1ca" stroke-width="1.8"/></g>`).join('')}
    ${traits.has('no_scarf') ?
      '<path class="art-open-collar" d="M-10 125L0 139L10 125Z" fill="#fff" stroke="#8fa8cb" stroke-width="1.5"/>' :
      `<g class="art-scarf" fill="#f33232" stroke="#a41928">
        <path d="M-20 109L0 126L20 109L26 119L0 142L-26 119Z"/>
        <path d="M-6 133Q-12 155-32 163L-14 173L-1 141L17 165L29 155L5 132Z"/>
        <path d="M-9 129L0 126L10 131L6 142H-5Z"/>
        <path d="M-20 116L-14 122M-4 131L2 130M-18 159L-11 151" stroke="#ff9963" fill="none"/>
      </g>`}
    ${mirror(() => `<path d="M36 117Q50 113 55 124L48 217L36 218Q44 169 36 117" fill="${p.bag}"/>
      <path d="M40 119Q46 153 40 212" stroke="#fff" opacity=".52" fill="none"/>
      <rect x="37" y="143" width="16" height="11" rx="3" fill="#ffbf57"/><path d="M41 149h8"/>`)}
    <path d="M13 173H38V196L26 200L13 196Z" fill="#c7dbef" stroke="#577098" stroke-width="1.8"/>
    <path d="M14 179H37" stroke="#fff"/>
  `;
}

function arms(p, traits, clue) {
  return mirror(side => {
    const stained = side < 0 && clue === 'smoke';
    const thumb = side > 0 && clue === 'console';
    return `<path d="M57 124Q75 129 79 167L75 182L52 181L50 165L54 152" fill="${p.shirt}"/>
      <path d="M53 159L66 171L74 168L76 180L54 179Z" fill="#bccde7" stroke="none"/>
      <path d="M54 187Q47 193 53 200L56 205Q68 215 75 202Q80 197 73 185Z" fill="${p.skin}"/>
      <path d="M56 199L58 202M62 202L63 205M69 202V205" stroke="#c17d65" stroke-width="1.5"/>
      <path d="M51 174L78 173L77 188L52 190Z" fill="${stained ? '#ffcc23' : '#304f84'}"/>
      <path d="M54 179L75 178" stroke="#fff7d7"/>
      ${stained ? `<g class="art-stain" fill="#bc611b" stroke="none"><path d="M52 182Q57 178 63 184Q68 174 76 181V187L53 189Z"/><circle cx="60" cy="198" r="4"/></g>` : ''}
      ${traits.has('long_nails') ? `<g class="art-nails" fill="#fff9e0" stroke="#ac3555" stroke-width="2">
        <path d="M53 201Q54 196 59 201L60 220L55 216Z M61 204Q64 198 68 204L67 225L62 220Z M69 202Q74 195 76 201L80 218L74 215Z"/>
        <path d="M82 202l6 4M84 195l6 1" stroke-width="3"/></g>` : ''}
      ${thumb ? `<g class="art-thumb" fill="${p.skin}">
        <path d="M62 183Q49 176 54 164L62 152Q60 135 67 134Q72 133 73 148L73 155Q87 153 85 162L83 176Q82 184 74 185Z"/>
        <path d="M75 162H84M75 169H83M74 176H81" stroke-width="1.7"/>
      </g>` : ''}
    `;
  });
}

function gateClue(clue) {
  switch (clue) {
    case 'phone':
      return `<g class="art-earbuds">
        <path d="M51 81C86 107 83 139 46 131S25 154 27 173" fill="none" stroke="#203c62" stroke-width="7"/>
        <path d="M51 81C86 107 83 139 46 131S25 154 27 173" fill="none" stroke="#fff" stroke-width="3.8"/>
        <path d="M50 74Q59 74 58 82L57 94L51 93L50 86C41 85 42 74 50 74Z" fill="#fff"/>
        <circle cx="50" cy="80" r="2" fill="#365776" stroke="none"/>
        <g class="art-pocket-glow">
          <circle cx="26" cy="183" r="22" fill="#08dfff" opacity=".3" stroke="none"/>
          <rect x="13" y="169" width="26" height="29" rx="5" fill="#03b5ff" stroke="#174cb3"/>
          <path d="M16 173H36V192L16 181Z" fill="#82faff" stroke="none"/>
          <path d="M8 168l-5 -5M43 164l5 -7M18 176H34" stroke="#fff" stroke-width="3"/>
        </g>
      </g>`;
    case 'smoke':
      return `<g class="art-smell" fill="none">
        ${[0, 12].map((dx,i)=>`<g transform="translate(${dx} ${-10*i})">
          <path d="M-93 176C-75 163-112 152-91 135Q-86 131-92 120" stroke="#875535" stroke-width="8"/>
          <path d="M-93 176C-75 163-112 152-91 135Q-86 131-92 120" stroke="#fff2b8" stroke-width="4.5"/>
        </g>`).join('')}
        <path d="M-86 185l-10 4M-85 193l-6 7" stroke="#994523" stroke-width="4"/>
      </g>`;
    case 'console':
      return `<g class="art-key-waves" fill="none">
        <path d="M-86 125Q-96 137-86 149M-95 117Q-110 137-95 157M85 111Q95 119 90 132M93 105Q108 117 100 136" stroke="#fff1c0" stroke-width="8"/>
        <path d="M-86 125Q-96 137-86 149M-95 117Q-110 137-95 157M85 111Q95 119 90 132M93 105Q108 117 100 136" stroke="#e55317" stroke-width="4"/>
        <path d="M-79 112l-5 -15L-75 101L-73 88L-64 107Z" fill="#ffbe27"/>
        <path d="M59 135L54 125M69 128L71 118" stroke="#ff7627" stroke-width="4"/>
      </g>`;
    case 'cosmetics':
      return `<g class="art-glitter" fill="#ff60ae" stroke="#fff5d8" stroke-width="1.6">
        ${mirror(()=>`<path d="${sparkle}" transform="translate(71 71) scale(1.6)" fill="#ff60ae"/><path d="${sparkle}" transform="translate(86 51)"/>
          <path d="${sparkle}" transform="translate(41 86) scale(.58)" fill="#fff4ab" stroke="#e74086"/></g>`)}
      </g>`;
    default:
      return '';
  }
}

function lateWatch() {
  return `<g class="art-late">
    <g class="art-sweat" fill="#6be2ff" stroke="#27618b">
      <path d="M-45 53Q-62 76-48 77Q-37 77-45 53Z M-66 43Q-81 58-72 61Q-62 63-66 43Z"/>
      <path d="M-49 68v4" stroke="#fff"/>
    </g>
    <path d="M-64 95Q-75 82-83 91C-104 82-109 111-92 110Q-85 121-75 110L-60 100L-38 95Z" fill="#fffef6" stroke="#667797"/>
    <rect x="55" y="161" width="18" height="39" rx="6" fill="#ed472d"/>
    <circle cx="64" cy="180" r="15" fill="#fff7da"/>
    <path d="M64 170V180L72 185" fill="none" stroke-width="3"/>
    <g transform="rotate(9 79 39)">
      <rect x="56" y="25" width="48" height="26" rx="8" fill="#d7312c" stroke="#fffadb"/>
      <text x="80" y="43" text-anchor="middle" fill="white" stroke="none" font-size="15" font-weight="900">迟到!</text>
    </g>
  </g>`;
}

export function renderGateStudentSvg(student) {
  const p = portrait(student);
  const traits = new Set(student.visibleTraits);
  const revealed = student.contrabandRevealed && student.contraband;
  const disguised = student.disguised && student.contraband && !revealed;
  const clue = disguised ? 'none' : student.contraband === 'cigarette' ? 'smoke' : student.contraband || 'none';
  const mood = traits.has('late') ? 'pant' : disguised ? 'nervous' : clue === 'phone' ? 'focused' : p.mood;

  return `<svg viewBox="0 0 220 230" class="student-svg" aria-label="${student.name}"
    data-hair="${p.cut}" data-clue="${clue}" data-state="${[...traits].join(' ') || 'regular'}" data-expression="${mood}">
    <g transform="translate(110 2)" ${outline}>
      <g class="art-bag${clue === 'console' ? ' art-rumble' : ''}">
        <rect x="-78" y="110" width="156" height="93" rx="23" fill="${p.bag}"/>
        <path d="M-74 155V134Q-74 114-54 114H54Q74 114 74 134V155" fill="none" stroke="#fff" opacity=".4"/>
      </g>
      ${p.cut === 'long' ? `<path d="M-52 51Q-58 131-78 161Q-58 189 0 165Q72 189 78 160Q55 133 53 54Z" fill="${p.dark}"/>` : ''}
      ${uniform(p, traits)}
      ${arms(p, traits, clue)}
      <g transform="${clue === 'phone' ? 'translate(0 6) rotate(5 0 84)' : 'translate(0 0)'}">
        ${head(p, mood, { makeup: clue === 'cosmetics' })}
        ${p.cut === 'long' ? `<g class="art-long-locks">${mirror(() => `
          <path d="M52 60C55 120 85 149 62 195L58 182L52 200Q36 181 43 144Q50 122 43 89Z" fill="${p.dark}"/>
          <path d="M51 91Q75 171 55 181L56 163L49 175Q60 146 51 91" fill="${p.light}" stroke="none"/>`)}
        </g>` : ''}
      </g>
      ${gateClue(clue)}
      ${traits.has('late') ? lateWatch() : ''}
      ${revealed ? `<g class="art-revealed"><rect x="-70" y="1" width="140" height="23" rx="11" fill="#bc252e" stroke="#fff5c6"/>
        <text y="17" fill="white" stroke="none" font-size="12" font-weight="800" text-anchor="middle">搜出违禁品：${CONTRABAND_INFO[revealed]?.label || revealed}</text></g>` : ''}
    </g>
  </svg>`;
}

// All desk coordinates are relative to the centre of the desk. The tabletop
// overlaps the torso, but hands and props cross the front edge.
function desk() {
  return `<g class="art-desk" stroke="#633e39" stroke-width="2">
    <ellipse cy="161" rx="82" ry="11" fill="#67434b" opacity=".26" stroke="none"/>
    ${mirror(()=>`<path d="M56 118H65L68 161H58Z" fill="#416076"/><path d="M59 133L61 155" stroke="#8faeac"/>
      <path d="M33 123V149H40L42 123" fill="#506178"/>`)}
    <rect x="-70" y="106" width="140" height="35" rx="5" fill="#b46442"/>
    <rect x="-59" y="117" width="118" height="16" rx="3" fill="#6d4140"/>
    <path d="M-54 131V123H-13V131ZM10 131V126H47V131Z" fill="#fbdc99" stroke="#348584"/>
    <path d="M-69 91H69L80 111V118H-80V111Z" fill="#e9914c"/>
    <path d="M-68 89H68L80 111H-80Z" fill="#ffca78"/>
    <path d="M-75 110H74" stroke="#fff0b5"/>
    <path d="M-65 104H-43M45 96H68M57 105H65" stroke="#e89c56"/>
    <path d="M-32 93L0 95L32 93L39 108L0 110L-39 108Z" fill="#fffbe7" stroke="#977163"/>
    <path d="M0 96V108M8 99H25M8 103H29M-28 102H-8" stroke="#b4bec6" stroke-width="1.5"/>
  </g>`;
}

function deskPose(p, state, back) {
  const grip = (x, y) => mirror(() => `<path transform="translate(${x} ${y})" d="M0 1Q0-8 8-6Q15-6 14 2Q13 10 7 10Q-1 9 0 1Z" fill="${p.skin}"/>`);
  if (state === 'sleeping') {
    return `<g class="art-sleep">
      <path d="M-51 96Q-55 77-31 79L32 82Q53 79 53 97Q42 110-8 101Q-46 108-51 96Z" fill="${p.shirt}"/>
      <path d="M-8 101L21 95L25 104" fill="none"/>
      <g transform="translate(-14 23) rotate(-32 0 46) scale(.73)">${head(p, 'sleep', { back })}</g>
      <path d="M26 48h14L27 64H42M47 25H65L48 44H66" fill="none" stroke="#fff" stroke-width="10"/>
      <path d="M26 48h14L27 64H42M47 25H65L48 44H66" fill="none" stroke="#3751ac" stroke-width="5"/>
    </g>`;
  }
  if (state === 'distracted') {
    return `<g class="art-daydream">
      <path d="M-51 98Q-54 90-40 71L-25 75L-30 101Q-50 107-51 98Z" fill="${p.shirt}"/>
      <path d="M-42 75Q-51 59-40 61L-30 69Q-19 68-25 79Z" fill="${p.skin}"/>
      <g transform="translate(1 19)" fill="#fffef4" stroke="#a9672f">
        <circle cx="35" cy="49" r="3"/><circle cx="43" cy="40" r="4"/>
        <path d="M38 32C21 30 25 13 36 14C37 1 58-3 61 11C79 9 80 31 64 32Z"/>
        <path d="M44 16Q50 5 56 13Q58 17 51 20M51 25v.2" stroke-width="4" fill="none"/>
      </g>
    </g>`;
  }
  if (state === 'novel') {
    return `<g class="art-novel" transform="translate(0 4)">
      <path d="M-38 63Q-12 60 0 70Q12 60 38 63L35 98L0 104L-35 98Z" fill="#fff9d7"/>
      <path d="M-39 67L0 74L39 67L35 102L0 108L-35 102Z" fill="#f47539"/>
      <path d="M-37 68L-4 74L-3 105L-35 101Z" fill="#af3d3f" stroke="none"/>
      <path d="M0 75V106M-28 79L-12 82M-27 85L-18 87" stroke="#ffe6a1"/>
      <path d="${sparkle}" transform="translate(19 86) scale(1.3)" fill="#fff7a0" stroke="#ffdda2"/>
      ${grip(31,89)}
    </g>`;
  }
  if (state === 'phone') {
    return `<g class="art-phone">
      <ellipse cy="83" rx="37" ry="33" fill="#61edff" opacity=".38" stroke="none"/>
      <rect x="-16" y="61" width="32" height="47" rx="7" fill="#212344" stroke="#b1ffff" stroke-width="3"/>
      <rect x="-11" y="67" width="22" height="32" rx="2" fill="#00bbff" stroke="none"/>
      <path d="M1 70L-8 84H-1L-5 96L9 80H2L6 70Z" fill="white" stroke="none"/>
      ${mirror(()=>'<path d="M22 65L33 54M27 75L39 70" stroke="#fff" stroke-width="4"/>')}
      ${grip(10,91)}
    </g>`;
  }
  const writing = back ? `<g class="art-writing">
      <path d="M-30 80Q-45 74-58 93L-49 102L-28 94" fill="${p.shirt}"/>
      <path d="M-45 104L-62 73" stroke="#99502b" stroke-width="6"/>
      <path d="M-46 102L-62 74" stroke="#ffcf51" stroke-width="3"/>
      <path d="M-55 89Q-44 86-43 94Q-40 104-52 103Q-62 102-55 89Z" fill="${p.skin}"/>
    </g>` : `<g class="art-writing">
      <path d="M-47 81Q-59 105-24 101L-25 86M46 82Q60 105 23 101L25 86" fill="${p.shirt}"/>
      <path d="M-15 103L-37 75" stroke="#a35a29" stroke-width="6"/>
      <path d="M-17 101L-36 76" stroke="#ffce4b" stroke-width="3"/>
      ${grip(18,94)}
    </g>`;
  // The parent button removes is-behaved at expiry without re-rendering its SVG.
  if (!p.behaved) return writing;
  return `${writing}<g class="art-behaved">
      <path d="M-44 83Q-63 109 0 100Q63 109 44 83L8 88L-8 88Z" fill="${p.shirt}"/>
      ${grip(0,93)}
      <circle cx="53" cy="40" r="16" fill="#067a67" stroke="white"/>
      <path d="M45 40l6 6 10-12" stroke-width="5" stroke="white" fill="none"/>
    </g>`;
}

export function renderSeatStudentSvg(student, isLookingBack) {
  const p = portrait(student);
  const state = student.feigningGood ? 'attentive' : student.state;
  const focused = state === 'phone' || state === 'novel';
  const mood = state === 'distracted' ? state : focused ? 'focused' : p.mood;
  const back = !isLookingBack;
  const pose = state === 'distracted' ? 'translate(-12 5) rotate(-16 0 65)' :
    focused ? (back ? 'translate(-12 12) rotate(13 0 60)' : 'translate(0 8) rotate(7 0 60)') : 'translate(0 2)';
  return `<svg viewBox="-90 -2 180 176" class="seat-svg" aria-label="${student.name}-${CLASS_STATE_LABELS[state]}"
    data-hair="${p.cut}" data-state="${state}" data-clue="${state === 'phone' ? 'phone' : 'none'}" data-view="${back ? 'back' : 'front'}">
    <g ${outline}>
      ${back ? desk() : '<rect x="-46" y="65" width="92" height="59" rx="9" fill="#be7248"/>'}
      <path d="M-51 96Q-51 67 0 65Q51 67 51 96Z" fill="${p.shirt}"/>
      <path d="M-28 71L0 92L28 71L0 67Z" fill="#33558a"/>
      <path d="M-21 73L0 88L21 73" stroke="#fff" stroke-width="2" fill="none"/>
      ${back ? '' : '<path d="M-13 74L0 78L13 74L0 86L-7 96L-10 90L-5 83Z" fill="#f04137" stroke="#9e363e"/>'}
      ${state === 'sleeping' ? '' : `<g class="art-seat-head" transform="${pose} scale(.71)">${head(p, mood, { back })}</g>`}
      ${back ? '' : desk()}
      ${back && focused
        ? `<g transform="translate(48 3) rotate(10 0 80) scale(.78)">${deskPose(p, state, back)}</g>`
        : deskPose(p, state, back)}
      ${back ? `<g class="art-chair" stroke="#61433b">
        <path d="M-38 121L-40 91Q-37 79-25 76Q0 85 25 76Q37 79 40 91L38 121Z" fill="${p.shirt}"/>
        <path d="M-30 80Q0 86 30 80L26 101H-26Z" fill="#30548a"/>
        <path d="M-26 84L-22 97H22L26 84" fill="none" stroke="#f6faff"/>
        ${mirror(()=>'<path d="M40 122L43 161H50L48 122Z" fill="#436076"/>')}
        <rect x="-52" y="116" width="104" height="29" rx="6" fill="#d88447"/>
        <path d="M-48 121H48" stroke="#ffcf83"/>
        <path d="M-45 131h1M44 131h1" stroke-width="5"/>
        <path d="M-30 126Q-39 113-43 130L-45 146H-22V131Z" fill="${p.bag}"/>
      </g>` : ''}
    </g>
  </svg>`;
}

// Scenery is inserted once, outside the frequently refreshed student layers.
function tree(x, y, size) {
  return `<g transform="translate(${x} ${y}) scale(${size})">
    <path d="M-6 114L-3 27H5L9 114Z" fill="#806353"/>
    <path d="M0 79L-29 47M1 62L26 20" fill="none" stroke="#806353" stroke-width="6"/>
    <path d="M-44 43Q-75 29-54-1Q-62-25-28-32Q-23-65 9-54Q37-58 41-29Q70-26 56 3Q78 26 49 37Q41 58 14 49Q-4 61-18 48Q-34 55-44 43" fill="#277869"/>
    <path d="M-50 31Q-75 18-55-10Q-64-28-28-35Q-23-69 13-55Q43-59 40-30Q65-27 53-5L35-8Q39 10 15 10Q10 30-14 21Q-23 40-50 31" fill="#64ad68"/>
    <path d="M-58 3Q-64-28-28-35Q-23-69 13-55Q37-58 40-33L23-37Q12-12-7-20Q-11 1-30-6L-42 9L-43-2Z" fill="#a6cd64"/>
    <path d="M-39-25l12-7-4 10ZM-19-37l9-10-1 10ZM-21-14l11-3-7 7ZM23 26l13-9-3 10Z" fill="#e5eb88"/>
    <path d="M-19 51L-5 41L0 48L24 29L11 52L4 56L1 72Z" fill="#715442"/>
  </g>`;
}

function school(x, y, scale) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path d="M0 0H254V125H0Z" fill="#efaa77"/>
    ${repeat(3, row => `<g transform="translate(0 ${row * 40})">
      <path d="M0 0H254V8H0Z" fill="#fff1c7"/><path d="M0 8H254V13H0Z" fill="#c7836c"/>
      ${repeat(9, i => `<path d="M${9+i*27} 16h19v19h-19Z" fill="#507d96"/><path d="M${9+i*27} 34l19-17v17Z" fill="#9fced0"/>`)}
    </g>`)}
    <path d="M-4 0H258V-7H-4Z" fill="#55748a"/>
    <path d="M100 125V-19L127-37L154-19V125Z" fill="#ffebbd"/>
    <path d="M95-16L127-39L159-16" fill="none" stroke="#b85842" stroke-width="7"/>
    <circle cx="127" cy="-4" r="16" fill="ivory" stroke="#46657a" stroke-width="3"/>
    <path d="M127-15V-4L119 1" fill="none" stroke="#38485b" stroke-width="3"/>
    <path d="M112 125V41A15 15 0 0 1 142 41V125" fill="#48809a"/>
    <path d="M127 26V125M111 58H143M111 90H143" stroke="#ffefcc" stroke-width="4"/>
  </g>`;
}

export function renderGateSceneSvg() {
  return `<svg class="art-campus" viewBox="0 0 390 550" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="art-sky" x2="0" y2="1"><stop stop-color="#70c9e9"/><stop offset=".45" stop-color="#fff2c4"/><stop offset="1" stop-color="#ffc889"/></linearGradient>
      <radialGradient id="art-sun"><stop stop-color="#fffbd8"/><stop offset="1" stop-color="#ffec89" stop-opacity="0"/></radialGradient>
      <linearGradient id="art-road" x2="0" y2="1"><stop stop-color="#fff3c7"/><stop offset="1" stop-color="#e4a978"/></linearGradient>
    </defs>
    <rect width="390" height="550" fill="url(#art-sky)"/>
    <circle cx="151" cy="54" r="110" fill="url(#art-sun)"/><circle cx="151" cy="54" r="31" fill="#fffddf"/>
    <path d="M-4 119Q10 91 39 105Q49 97 70 110L125 119ZM215 47L244 39Q252 22 275 31Q284 0 308 25Q341 21 348 49Z" fill="#fffde6"/>
    <path d="M95 42q9-3 12 4q3-9 12-8M130 29q7-2 10 4q6-8 12-6M238 89q8-3 13 4q4-8 12-7" fill="none" stroke="#50778d" stroke-width="2.4"/>
    <path d="M0 185L79 136L133 163L237 110L291 158L390 113V350H0" fill="#9fcaba"/>
    ${school(154, 131, .95)}
    <path d="M361 115V45" stroke="#625a60" stroke-width="3"/>
    <path d="M360 45Q344 40 319 51L316 73Q339 64 360 68Z" fill="#ee5443"/>
    ${tree(104,197,.78)}${tree(292,222,.65)}
    <path d="M0 258H390V550H0Z" fill="url(#art-road)"/>
    <path d="M0 296H390M0 338H390M0 405H390M0 496H390M136 258L-104 520M245 258L490 520M168 258L79 520M223 258L326 520" fill="none" stroke="#d99770" stroke-width="2"/>
    ${tree(22,97,1.6)}${tree(397,164,1.32)}
    ${[false,true].map(flip=>`<g transform="${flip?'translate(390 0) scale(-1 1)':'translate(0 0)'}">
      <path d="M0 317L136 298L161 312L0 362Z" fill="#7b6283" opacity=".22"/>
      <path d="M0 172H96V291H0Z" fill="#375671"/>
      ${repeat(6, i=>`<rect x="${i*16}" y="183" width="10" height="95" fill="#68978a"/>`)}
      <path d="M0 182H91M0 264H90" stroke="#ffd479" stroke-width="4"/>
      <path d="M53 149H112V318H53Z" fill="#bb644b"/>
      ${repeat(9,i=>`<path d="M54 ${168+i*16}h58m${i%2?-16:-42} 0v15" stroke="#ea9974" stroke-width="2"/>`)}
      <path d="M99 150H112V318H99Z" fill="#834652" opacity=".6"/>
      <path d="M48 144H116V157H48ZM48 301H117V320H48Z" fill="#ffe0a1" stroke="#aa6c50" stroke-width="3"/>
      <path d="M46 141H118V149H46Z" fill="#46586e"/>
      <circle cx="81" cy="124" r="17" fill="#fffad6" stroke="#bc8361" stroke-width="3"/>
      <path d="M75 141V135H87V141" fill="#476284"/>
      ${tree(-8,282,.68)}
      <path d="M0 331L72 322L98 336L0 357Z" fill="#fff0bb"/>
    </g>`).join('')}
    <rect x="62" y="166" width="32" height="118" rx="4" fill="#293d55" stroke="#ffcb6f" stroke-width="3"/>
    <text fill="#ffdf94" font-size="17" font-weight="900" text-anchor="middle">${[...'向阳中学'].map((c,i)=>`<tspan x="78" y="${192+i*25}">${c}</tspan>`).join('')}</text>
    <path d="M317 258V391" stroke="#455666" stroke-width="8"/>
    <path d="M291 256H363L380 274L363 292H291Z" fill="#186b76" stroke="#fff2be" stroke-width="3"/>
    <text x="300" y="280" font-size="16" font-weight="bold" fill="#fffde7">入校 →</text>
    <path d="M0 95L291 394L237 397L0 142ZM0 154L203 403H170Z" fill="#fff5b4" opacity=".21"/>
    <g fill="#37537a" opacity=".18"><path d="M0 417L331 359L390 387L30 470H0ZM390 400L238 464H390Z"/></g>
    <g fill="#e28a39"><path d="M21 385q11-17 26-12q-9 13-26 12M336 419q24-12 31 3q-25 2-31-3M361 340q13 0 17-16q-14 5-17 16"/></g>
    <path d="M0 442H390V550H0Z" fill="#a45238"/>
    <path d="M0 442H390V492H0Z" fill="#efa65e"/>
    <path d="M0 442H390M0 492H390" stroke="#693e38" stroke-width="4"/>
    <path d="M0 487H390" stroke="#ffda8b" stroke-width="4"/>
    <path d="M6 408H79L87 466H0Z" fill="#fff2c8" stroke="#89503d" stroke-width="3"/>
    <path d="M10 413H74L80 460H5Z" fill="#bf3930"/>
    <text x="42" y="443" text-anchor="middle" font-size="17" font-weight="900" fill="#fff3c6">值日台</text>
    <g transform="rotate(10 344 461)">
      <rect x="296" y="431" width="95" height="49" rx="3" fill="#3e656e"/>
      <path d="M300 435H388V476H300Z" fill="#fffbe0"/>
      ${repeat(4,i=>`<path d="M309 ${443+i*8}h68" stroke="#9eb6bb"/>`)}
      <path d="M329 433h29" stroke="#526877" stroke-width="8"/>
      <path d="M351 471L378 437" stroke="#d85037" stroke-width="6"/>
    </g>
    ${repeat(5,i=>`<path d="M${i*88} 503v47" stroke="#874234" stroke-width="3"/>`)}
  </svg>`;
}

function wallChart(x, caption) {
  return `<g transform="translate(${x} 28)">
    <rect width="45" height="58" fill="#fff6cd" stroke="#b77956" stroke-width="2"/>
    <path d="M0 0H45V16H0Z" fill="#b94e39"/>
    <text x="22" y="12" fill="#fffad6" text-anchor="middle" font-size="10" font-weight="800">${caption}</text>
    ${repeat(5,i=>`<path d="M5 ${21+7*i}h35M${5+8*i} 21v28" stroke="#c6a583"/>`)}
    <path d="M15 26h4M31 40h4" stroke="#d96c45" stroke-width="3"/>
  </g>`;
}

export function renderClassSceneSvg() {
  return `<svg class="art-room" viewBox="0 0 390 640" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="art-floor" x2=".35" y2="1">
        <stop stop-color="#bd7b57"/><stop offset=".5" stop-color="#edb377"/><stop offset="1" stop-color="#c48153"/>
      </linearGradient>
      <linearGradient id="art-window" x2="0" y2="1">
        <stop stop-color="#6bc8ed"/><stop offset="1" stop-color="#fff5cb"/>
      </linearGradient>
      <linearGradient id="art-light" x2="1" y2=".55">
        <stop stop-color="#fff9cb" stop-opacity=".86"/><stop offset="1" stop-color="#ffed96" stop-opacity=".05"/>
      </linearGradient>
    </defs>
    <rect width="390" height="640" fill="#ffdf9f"/>
    <path d="M0 0H390L343 17H57Z" fill="#bd9474"/>
    <path d="M0 113H390V177H0Z" fill="#679994"/>
    <path d="M0 159H390V640H0Z" fill="url(#art-floor)"/>
    ${repeat(13,i=>`<path d="M${33+i*27} 160L${195+(i-6)*131} 640" stroke="#925a45" opacity=".47" stroke-width="1.8"/>`)}
    ${[163,181,208,246,303,388,510].map((y,i)=>`<path d="M0 ${y}H390" stroke="#935538" stroke-width="2" opacity=".65"/><path d="M0 ${y+2}H390" stroke="#ffd591" stroke-width="${1+i*.25}"/>`).join('')}
    <path d="M0 0L62 14V159L0 322Z" fill="#538888"/>
    <path d="M0 3L57 17V139L0 235Z" fill="url(#art-window)"/>
    ${school(-76,85,.47)}
    ${tree(5,135,.67)}${tree(41,121,.3)}
    <path d="M0 193L60 136V166L0 308Z" fill="#498284"/>
    <path d="M0 201L60 136M0 81L57 66M21 4V179M55 10V145" stroke="#fffbd5" stroke-width="6" fill="none"/>
    <path d="M0 210L57 144" stroke="#b36c4a" stroke-width="6"/>
    <path d="M0 5L53 12Q22 47 0 51Z" fill="#f6fbdf"/>
    <path d="M330 14L390 0V314L330 160Z" fill="#50807d"/>
    <path d="M334 15L390 0V195L334 125Z" fill="#c79873"/>
    <path d="M342 32L390 26V282L342 158Z" fill="#8a5045" stroke="#ffe1a8" stroke-width="4"/>
    <path d="M351 42L390 39V235L351 152Z" fill="#ba7952"/>
    <path d="M356 51L390 52V124L356 102Z" fill="#547e8d" stroke="#7d4a3e" stroke-width="4"/>
    <path d="M356 56L388 55L356 86Z" fill="#a6d8d9"/>
    <path d="M357 118L366 125" stroke="#f8d782" stroke-width="5"/>
    <path d="M0 304L60 154H333L390 291" stroke="#58494a" stroke-width="9" fill="none"/>
    ${wallChart(69,'值日表')}${wallChart(278,'课程表')}
    <rect x="120" y="19" width="151" height="76" rx="3" fill="#1c5957" stroke="#915439" stroke-width="5"/>
    <rect x="123" y="22" width="145" height="69" fill="none" stroke="#f1bc70" stroke-width="2"/>
    <path d="M125 24H187L129 89H125Z" fill="#b1e4c3" opacity=".12"/>
    <g fill="#fff9d8" font-weight="800" text-anchor="middle">
      <text x="195" y="45" font-size="15" letter-spacing="3">好好学习</text>
      <text x="195" y="66" font-size="15" letter-spacing="3" fill="#ffdc72">天天向上</text>
      <path d="M150 72Q195 68 232 71M136 51l-3-6m9 2l-1-6" fill="none" stroke="#ffe086" stroke-width="2"/>
      <path d="M238 43l24-9-11 18-3-7Z M248 45L262 34" fill="none" stroke="#c5e9de" stroke-width="1.6"/>
    </g>
    <path d="M118 94H274" stroke="#dd945c" stroke-width="5"/>
    <path d="M165 89h10M181 89h5" stroke="#fffcdc" stroke-width="3"/>
    <rect x="204" y="83" width="18" height="8" rx="2" fill="#de8451"/>
    ${[42,238].map(x=>`<g transform="translate(${x} 0)">
      <path d="M18 0V10M87 0V10" stroke="#56515b" stroke-width="2"/>
      <rect y="8" width="108" height="10" rx="5" fill="#fffede" stroke="#887760" stroke-width="2"/>
      <path d="M3 17H105" stroke="#fffbc0" stroke-width="3"/></g>`).join('')}
    <path d="M0 56L329 213L238 271L0 120ZM0 145L366 338L390 505L0 240Z" fill="url(#art-light)" opacity=".55"/>
    <g fill="#fff3ab" opacity=".54">
      <path d="M0 313L111 249L162 266L0 362ZM0 377L175 271L249 296L0 462ZM0 485L267 304L373 338L64 571H0Z"/>
      <path d="M112 572L390 361V393L169 570Z"/>
    </g>
    <path d="M0 374L307 470L288 484L0 395Z" fill="#ae664d" opacity=".3"/>
    <path d="M0 564L39 544H348L390 564V640H0Z" fill="#934d3d" stroke="#643739" stroke-width="4"/>
    <path d="M0 568L40 545H347L390 568V630H0Z" fill="#df8e53"/>
    <path d="M24 555H370M0 625H390" stroke="#ffce87" stroke-width="4"/>
    <g transform="translate(195 548)">
      <path d="M-65 1Q-28-6 0 4Q32-6 65 0L82 41H-82Z" fill="#287e78" stroke="#4d4741" stroke-width="3"/>
      <path d="M-59-5Q-20-11 0 1Q25-11 58-5L73 35Q33 28 0 38Q-35 28-72 35Z" fill="#fffbdd" stroke="#b68454" stroke-width="2"/>
      <path d="M0 1V37M-50 2L-13 5M-54 8L-12 11M13 5L47 2M13 11L54 8" stroke="#b99c7b" stroke-width="2"/>
    </g>
    <path d="M281 561L329 538" stroke="#325872" stroke-width="7" stroke-linecap="round"/>
    <path d="M306 548L325 539" stroke="#ffcd66" stroke-width="3"/>
  </svg>`;
}
