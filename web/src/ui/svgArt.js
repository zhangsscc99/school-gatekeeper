import { CLASS_STATE_LABELS, CONTRABAND_INFO } from '../core/constants.js';

/**
 * Inline SVG student illustration for Gate Check.
 * Every visible violation & contraband clue is drawn crisply so players can spot it at a glance.
 */
export function renderGateStudentSvg(student) {
  const traits = new Set(student.visibleTraits || []);
  const hasScarf = !traits.has('no_scarf');
  const hasLongHair = traits.has('long_hair');
  const missingButton = traits.has('missing_button');
  const isLate = traits.has('late');
  const hasLongNails = traits.has('long_nails');

  const contraband = student.contraband;
  const showClues = Boolean(contraband) && !student.disguised;
  const skin = student.skinTone || '#f8d5b8';
  const shirt = student.shirtTone || '#eaf1fd';
  const hairColor = student.gender === 'f' ? '#2c2220' : '#232024';

  const hunchedTransform = showClues && contraband === 'phone' ? 'translate(0, 5)' : '';

  return `
    <svg viewBox="0 0 220 230" class="student-svg" aria-label="${student.name}">
      <!-- Ground shadow -->
      <ellipse cx="110" cy="218" rx="60" ry="9" fill="rgba(34,48,66,0.14)" />

      <!-- Backpack behind shoulders -->
      <g class="backpack ${showClues && contraband === 'console' ? 'clue-vibrate' : ''}">
        <rect x="44" y="108" width="132" height="84" rx="22" fill="#3a6ea5" stroke="#24486f" stroke-width="3" />
        <rect x="56" y="124" width="108" height="36" rx="10" fill="#4f86c1" />
        ${
          showClues && contraband === 'console'
            ? `<path d="M35 126 Q28 136 35 146 M185 126 Q192 136 185 146" fill="none" stroke="#ff7a2f" stroke-width="3" stroke-linecap="round" class="clue-pulse"/>`
            : ''
        }
      </g>

      <g transform="${hunchedTransform}">
        <!-- Long hair behind shoulders (头发过肩) -->
        ${
          hasLongHair
            ? `<path d="M56 78 Q46 132 54 166 Q68 172 74 156 L74 102 L146 102 L146 156 Q152 172 166 166 Q174 132 164 78 Z" fill="${hairColor}" />`
            : ''
        }

        <!-- School uniform body -->
        <path d="M62 114 Q110 100 158 114 L166 206 Q110 214 54 206 Z" fill="${shirt}" stroke="#334c6b" stroke-width="3" />
        <!-- Uniform navy collar -->
        <path d="M84 106 L110 132 L136 106 L146 112 L110 144 L74 112 Z" fill="#2c4f82" />
        <!-- Buttons -->
        <circle cx="110" cy="154" r="3.4" fill="#334c6b" />
        ${
          missingButton
            ? `<g class="clue-missing-btn">
                 <path d="M106 169 L114 175 M114 169 L106 175" stroke="#d93829" stroke-width="2.5" stroke-linecap="round" />
                 <circle cx="110" cy="172" r="7" fill="none" stroke="#d93829" stroke-dasharray="3 2" stroke-width="1.8" />
               </g>`
            : `<circle cx="110" cy="172" r="3.4" fill="#334c6b" />`
        }
        <circle cx="110" cy="190" r="3.4" fill="#334c6b" />

        <!-- Pocket + Phone glow / Earphone wire -->
        <rect x="124" y="148" width="24" height="22" rx="4" fill="${
          showClues && contraband === 'phone' ? '#6cc7ff' : '#d5e3f8'
        }" stroke="#4f6d94" stroke-width="2" class="${showClues && contraband === 'phone' ? 'clue-glow' : ''}" />
        ${
          showClues && contraband === 'phone'
            ? `<path d="M136 148 C140 128 152 106 142 88" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" />
               <circle cx="141" cy="86" r="3.2" fill="#ffffff" stroke="#334c6b" stroke-width="1.2" />`
            : ''
        }

        <!-- Red Scarf (红领巾) -->
        ${
          hasScarf
            ? `<g class="red-scarf">
                 <path d="M88 109 L110 122 L132 109 L126 123 L110 130 L94 123 Z" fill="#e03224" stroke="#9e1c12" stroke-width="1.5" />
                 <polygon points="103,124 117,124 113,162 107,162" fill="#e03224" stroke="#9e1c12" stroke-width="1.5" />
                 <polygon points="105,123 115,123 110,132" fill="#c42216" />
               </g>`
            : `<path d="M96 118 Q110 124 124 118" fill="none" stroke="#8aa0bf" stroke-dasharray="3 3" stroke-width="1.5" />`
        }

        <!-- Left & Right Arms / Hands -->
        <path d="M62 122 Q44 152 54 182" fill="none" stroke="${shirt}" stroke-width="18" stroke-linecap="round" />
        <path d="M62 122 Q44 152 54 182" fill="none" stroke="#334c6b" stroke-width="2.5" stroke-linecap="round" />
        <!-- Yellowed cuff for cigarette clue -->
        ${
          showClues && contraband === 'cigarette'
            ? `<rect x="44" y="170" width="18" height="10" rx="3" fill="#e2be58" stroke="#9c7a1f" stroke-width="1.5" />`
            : ''
        }
        <circle cx="54" cy="186" r="10" fill="${skin}" stroke="#334c6b" stroke-width="2" />
        ${
          showClues && contraband === 'cigarette'
            ? `<circle cx="56" cy="186" r="3.2" fill="#c9962c" />
               <path d="M40 162 Q34 148 42 138 Q48 130 42 120" fill="none" stroke="#8c96a4" stroke-width="2.4" stroke-linecap="round" class="clue-smoke" />`
            : ''
        }

        <path d="M158 122 Q176 152 166 182" fill="none" stroke="${shirt}" stroke-width="18" stroke-linecap="round" />
        <path d="M158 122 Q176 152 166 182" fill="none" stroke="#334c6b" stroke-width="2.5" stroke-linecap="round" />
        <circle cx="166" cy="186" r="10" fill="${skin}" stroke="#334c6b" stroke-width="2" class="${
          showClues && contraband === 'console' ? 'clue-thumb' : ''
        }" />

        <!-- Long Nails clue (周五重点：指甲过长) -->
        ${
          hasLongNails
            ? `<g class="long-nails">
                 <path d="M46 193 L42 203 M52 195 L51 206 M58 194 L60 205" stroke="#fff3e2" stroke-width="3" stroke-linecap="round" />
                 <path d="M46 193 L42 203 M52 195 L51 206 M58 194 L60 205" stroke="#d93829" stroke-width="1.2" stroke-linecap="round" />
                 <path d="M160 194 L158 205 M166 195 L167 206 M172 193 L176 203" stroke="#fff3e2" stroke-width="3" stroke-linecap="round" />
                 <path d="M160 194 L158 205 M166 195 L167 206 M172 193 L176 203" stroke="#d93829" stroke-width="1.2" stroke-linecap="round" />
               </g>`
            : ''
        }

        <!-- Neck & Head -->
        <rect x="100" y="92" width="20" height="18" rx="6" fill="${skin}" />
        <circle cx="110" cy="68" r="36" fill="${skin}" stroke="#334c6b" stroke-width="3" />

        <!-- Top Hair -->
        <path d="M74 66 Q74 28 110 28 Q146 28 146 66 Q136 48 110 50 Q84 48 74 66 Z" fill="${hairColor}" />

        <!-- Eyes & optional eyeliner (化妆品) -->
        ${
          showClues && contraband === 'cosmetics'
            ? `<path d="M88 67 Q96 63 103 68" fill="none" stroke="#1b1024" stroke-width="3.2" stroke-linecap="round" />
               <path d="M117 68 Q124 63 132 67" fill="none" stroke="#1b1024" stroke-width="3.2" stroke-linecap="round" />`
            : ''
        }
        <circle cx="96" cy="70" r="3.6" fill="#232024" />
        <circle cx="124" cy="70" r="3.6" fill="#232024" />
        <!-- Cheeks -->
        <ellipse cx="86" cy="79" rx="5.5" ry="3" fill="${
          showClues && contraband === 'cosmetics' ? 'rgba(235,66,112,0.52)' : 'rgba(240,128,128,0.28)'
        }" />
        <ellipse cx="134" cy="79" rx="5.5" ry="3" fill="${
          showClues && contraband === 'cosmetics' ? 'rgba(235,66,112,0.52)' : 'rgba(240,128,128,0.28)'
        }" />

        <!-- Mouth / bright lipstick for cosmetics -->
        ${
          showClues && contraband === 'cosmetics'
            ? `<ellipse cx="110" cy="86" rx="7" ry="4" fill="#e62b5a" />
               <text x="152" y="54" font-size="14" fill="#d9468f" class="clue-pulse">✦</text>
               <text x="164" y="68" font-size="11" fill="#ec6ea8" class="clue-pulse">✦</text>`
            : `<path d="M102 85 Q110 91 118 85" fill="none" stroke="#5b3b32" stroke-width="2.4" stroke-linecap="round" />`
        }

        <!-- Disguised subtle nervous sweat bead -->
        ${
          student.disguised && contraband && !student.contrabandRevealed
            ? `<path d="M136 53 Q139 59 136 62 Q133 59 136 53 Z" fill="#82cfff" opacity="0.7" />`
            : ''
        }

        <!-- Late sweat & clock badge -->
        ${
          isLate
            ? `<g class="late-badge">
                 <rect x="148" y="18" width="60" height="26" rx="13" fill="#d93829" />
                 <text x="178" y="35" text-anchor="middle" font-size="12" font-weight="700" fill="#ffffff">迟到!</text>
                 <path d="M72 48 Q76 56 72 60 Q68 56 72 48 Z" fill="#5ec2ff" />
               </g>`
            : ''
        }
      </g>

      <!-- Contraband revealed badge after search -->
      ${
        student.contrabandRevealed && contraband
          ? `<g class="revealed-badge">
               <rect x="26" y="10" width="168" height="30" rx="15" fill="#d93829" stroke="#fff3c4" stroke-width="2" />
               <text x="110" y="30" text-anchor="middle" font-size="13" font-weight="700" fill="#ffffff">搜出违禁品：${
                 CONTRABAND_INFO[contraband]?.label || contraband
               }</text>
             </g>`
          : ''
      }
    </svg>
  `;
}

/**
 * Inline SVG desk & student for Classroom Turn-Back.
 */
export function renderSeatStudentSvg(student, isLookingBack) {
  const skin = student.skinTone || '#f8d5b8';
  const state = student.state;
  const displayState = student.feigningGood ? 'attentive' : state;

  if (!isLookingBack) {
    // Teacher facing blackboard: subtle back-of-head hints!
    let backHint = '';
    if (state === 'distracted') {
      backHint = `<text x="72" y="22" font-size="11" fill="#f59e0b" font-weight="700">?</text>`;
    } else if (state === 'sleeping') {
      backHint = `<text x="66" y="22" font-size="11" fill="#60a5fa" font-weight="700">Zzz</text>`;
    } else if (state === 'novel') {
      backHint = `<rect x="64" y="42" width="16" height="11" rx="2" fill="#fcd34d" stroke="#92400e" stroke-width="1.2" />`;
    } else if (state === 'phone') {
      backHint = `<ellipse cx="45" cy="54" rx="18" ry="6" fill="rgba(56,189,248,0.55)" class="clue-glow" />
                  <text x="68" y="22" font-size="11" fill="#38bdf8" font-weight="700">⚡</text>`;
    }

    return `
      <svg viewBox="0 0 90 78" class="seat-svg">
        <rect x="8" y="46" width="74" height="26" rx="6" fill="#d49b63" stroke="#8a582b" stroke-width="2" />
        <circle cx="45" cy="27" r="15" fill="#2c2627" />
        <path d="M26 48 Q45 37 64 48" fill="#5278b0" />
        ${backHint}
      </svg>
    `;
  }

  // Teacher looking back: clear front-facing state!
  let faceContent = `
    <circle cx="39" cy="27" r="2.2" fill="#232024" />
    <circle cx="51" cy="27" r="2.2" fill="#232024" />
    <path d="M41 34 Q45 37 49 34" fill="none" stroke="#5b3b32" stroke-width="1.8" stroke-linecap="round" />
  `;
  let propContent = '';

  if (displayState === 'distracted') {
    faceContent = `
      <circle cx="41" cy="25" r="2.2" fill="#232024" />
      <circle cx="53" cy="25" r="2.2" fill="#232024" />
      <circle cx="45" cy="34" r="2.6" fill="none" stroke="#5b3b32" stroke-width="1.6" />
    `;
    propContent = `<text x="66" y="18" font-size="12" fill="#d97706" font-weight="700">☁</text>`;
  } else if (displayState === 'sleeping') {
    faceContent = `
      <path d="M36 28 Q39 30 42 28 M48 28 Q51 30 54 28" fill="none" stroke="#232024" stroke-width="1.8" />
      <text x="61" y="20" font-size="11" fill="#2563eb" font-weight="700">Zzz</text>
    `;
  } else if (displayState === 'novel') {
    faceContent = `
      <circle cx="39" cy="29" r="2.2" fill="#232024" />
      <circle cx="51" cy="29" r="2.2" fill="#232024" />
    `;
    propContent = `
      <rect x="28" y="40" width="34" height="22" rx="3" fill="#fef08a" stroke="#a16207" stroke-width="2" />
      <line x1="45" y1="40" x2="45" y2="62" stroke="#a16207" stroke-width="1.5" />
    `;
  } else if (displayState === 'phone') {
    faceContent = `
      <circle cx="39" cy="28" r="2.8" fill="#232024" />
      <circle cx="51" cy="28" r="2.8" fill="#232024" />
      <ellipse cx="45" cy="35" rx="3.2" ry="2.2" fill="#d93829" />
    `;
    propContent = `
      <rect x="36" y="38" width="18" height="26" rx="3" fill="#0f172a" stroke="#38bdf8" stroke-width="2.2" />
      <rect x="39" y="42" width="12" height="16" rx="1" fill="#38bdf8" />
    `;
  }

  return `
    <svg viewBox="0 0 90 78" class="seat-svg" aria-label="${student.name}-${CLASS_STATE_LABELS[displayState]}">
      <rect x="8" y="48" width="74" height="24" rx="6" fill="#d49b63" stroke="#8a582b" stroke-width="2" />
      <path d="M24 50 Q45 38 66 50 L68 58 L22 58 Z" fill="#5278b0" />
      <circle cx="45" cy="27" r="15" fill="${skin}" stroke="#334c6b" stroke-width="2" />
      <path d="M30 24 Q32 10 45 10 Q58 10 60 24 Q52 17 45 18 Q38 17 30 24 Z" fill="#2c2627" />
      ${faceContent}
      ${propContent}
    </svg>
  `;
}
