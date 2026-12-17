import assert from 'node:assert/strict';
import test from 'node:test';
import { STUDENT_ROSTER } from '../../web/src/core/days.js';
import {
  renderClassSceneSvg,
  renderGateSceneSvg,
  renderGateStudentSvg,
  renderSeatStudentSvg,
} from '../../web/src/ui/svgArt.js';

const gate = (options = {}) => renderGateStudentSvg({ ...STUDENT_ROSTER[0], ...options });
const seat = (state, front, options = {}) =>
  renderSeatStudentSvg({ ...STUDENT_ROSTER[0], state, ...options }, front);

test('Art: both everyday cuts and shoulder-length locks have distinct paths for each student', () => {
  for (const student of STUDENT_ROSTER) {
    const styles = [
      gate({ ...student, queueIndex: 0 }),
      gate({ ...student, queueIndex: 1 }),
      gate({ ...student, visibleTraits: ['long_hair'] }),
    ];
    assert.equal(new Set(styles.map(svg => svg.match(/data-hair="(.*?)"/)[1])).size, 3);
    assert.equal(new Set(styles.map(svg => svg.match(/class="art-fringe"[^>]*>\s*<path d="(.*?)"/)[1])).size, 3);
    assert.match(styles[2], /data-hair="long"/);
    assert.match(styles[2], /art-long-locks/);
  }
});

test('Art: uniform, late and nail details can be checked independently', () => {
  const normal = gate();
  assert.match(normal, /art-scarf/);
  assert.equal(normal.match(/art-button/g).length, 3);
  for (const [trait, marker] of Object.entries({
    no_scarf: 'open-collar', missing_button: 'missing-button',
    long_hair: 'long-locks', late: 'sweat', long_nails: 'nails',
  })) {
    const svg = gate({ visibleTraits: [trait] });
    assert.match(svg, new RegExp(`data-state="${trait}"`));
    assert.match(svg, new RegExp(`art-${marker}`));
    assert.doesNotMatch(normal, new RegExp(`art-${marker}`));
    if (trait === 'no_scarf') assert.doesNotMatch(svg, /art-scarf/);
    if (trait === 'missing_button') assert.equal(svg.match(/art-button/g).length, 2);
    if (trait === 'late') assert.match(svg, /data-expression="pant"/);
  }
});

test('Art: each contraband clue has its own cues and stays hidden under disguise until search', () => {
  const disguised = gate({ contraband: 'phone', disguised: true });
  assert.match(disguised, /data-clue="none"/);
  for (const [contraband, markers] of Object.entries({
    phone: ['earbuds', 'pocket-glow'],
    cigarette: ['stain', 'smell'],
    console: ['rumble', 'key-waves', 'thumb'],
    cosmetics: ['lipstick', 'liner', 'glitter'],
  })) {
    const visible = gate({ contraband });
    const clue = contraband === 'cigarette' ? 'smoke' : contraband;
    assert.match(visible, new RegExp(`data-clue="${clue}"`));
    assert.equal(gate({ contraband, disguised: true }), disguised);
    const revealed = gate({ contraband, disguised: true, contrabandRevealed: true });
    assert.match(revealed, /art-revealed/);
    for (const marker of markers) {
      const cue = new RegExp(`art-${marker}`);
      assert.match(visible, cue);
      assert.match(revealed, cue);
      assert.doesNotMatch(disguised, cue);
      assert.doesNotMatch(gate(), cue);
    }
  }
});

test('Art: seat poses, props, feigned attention and caught pose in both views', () => {
  for (const front of [false, true]) {
    for (const [state, marker] of Object.entries({
      distracted: 'daydream', sleeping: 'sleep', novel: 'novel', phone: 'phone',
    })) {
      const svg = seat(state, front);
      assert.match(svg, new RegExp(`data-state="${state}"`));
      assert.match(svg, new RegExp(`art-${marker}`));
      assert.doesNotMatch(svg, /art-writing/);
    }
    const normal = seat('attentive', front);
    assert.match(normal, /art-writing/);
    assert.doesNotMatch(normal, /art-behaved/);
    assert.equal(seat('novel', front, { feigningGood: true }), normal);
    assert.match(seat('attentive', front, { behavedRemainingMs: 10000 }), /art-behaved/);
  }
});

test('Art: scenes render landmarks inline', () => {
  const campus = renderGateSceneSvg();
  const classroom = renderClassSceneSvg();
  assert.match(campus, /值日台/);
  assert.match(classroom, /课程表/);
  assert.match(classroom, /值日表/);
  assert.doesNotMatch(campus + classroom + gate() + seat('phone', true), /https?:|<image\b|undefined|NaN/);
});
