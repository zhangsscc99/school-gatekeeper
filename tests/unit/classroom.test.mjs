import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLASS_BEHAVED_DURATION_MS,
  CLASS_CATCH_WINDOWS_MS,
  CLASS_DURATION_MS,
  CLASS_LOOKBACK_DURATION_MS,
  CLASS_MAX_LOOKBACKS,
  CLASS_PHONE_WINDOW_MS,
  CLASS_REPEAT_OFFENDER_THRESHOLD,
  PASS_SCORE,
} from '../../web/src/core/constants.js';
import { createClassroomEngine } from '../../web/src/core/classroomEngine.js';
import { getLevelConfig } from '../../web/src/core/days.js';

test('Classroom: compact duration (<30s), max 4 lookbacks, 2s duration, pauses progress during lookback', () => {
  assert.ok(CLASS_DURATION_MS <= 25_000, `Lesson duration (${CLASS_DURATION_MS}ms) should be compact (<30s)`);
  assert.equal(CLASS_DURATION_MS, 20_000);

  const engine = createClassroomEngine({ seed: 1001 });
  assert.equal(engine.getSnapshot().lookbacksLeft, CLASS_MAX_LOOKBACKS);
  assert.equal(CLASS_MAX_LOOKBACKS, 4);

  // Advance writing -> progress increases
  engine.tick(1500);
  const progressBefore = engine.getSnapshot().progress;
  assert.ok(progressBefore > 0, 'Progress should advance while facing blackboard');

  // Look back -> pauses progress during lookback
  const lb1 = engine.lookBack();
  assert.equal(lb1.ok, true);
  assert.equal(lb1.lookbacksLeft, 3);
  assert.equal(engine.getSnapshot().isLookingBack, true);

  engine.tick(1000);
  assert.equal(engine.getSnapshot().progress, progressBefore, 'Progress must stay paused during lookback');
  assert.equal(engine.getSnapshot().isLookingBack, true);

  // Finish the 2000ms lookback
  engine.tick(CLASS_LOOKBACK_DURATION_MS - 1000);
  assert.equal(engine.getSnapshot().isLookingBack, false);

  // Progress resumes after lookback ends
  engine.tick(1000);
  assert.ok(engine.getSnapshot().progress > progressBefore);

  // Exhaust remaining 3 lookbacks
  for (let expectedLeft = 2; expectedLeft >= 0; expectedLeft--) {
    const res = engine.lookBack();
    assert.equal(res.ok, true);
    assert.equal(res.lookbacksLeft, expectedLeft);
    engine.tick(CLASS_LOOKBACK_DURATION_MS);
  }

  // 5th lookback must be rejected
  const lb5 = engine.lookBack();
  assert.equal(lb5.ok, false);
  assert.equal(lb5.reason, 'no_lookbacks_left');
});

test('Classroom: zero dead time when 4 lookbacks are exhausted (rushWrite & blindWarn remain interactive)', () => {
  const engine = createClassroomEngine({
    seed: 1099,
    students: [
      { id: 's1', name: '作弊生', initialStateIndex: 3, initialEscalationMs: 99_999 },
      { id: 's2', name: '好学生', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's3', name: '甲', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's4', name: '乙', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's5', name: '丙', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's6', name: '丁', initialStateIndex: 0, initialEscalationMs: 99_999 },
    ],
  });

  // Exhaust all 4 lookbacks quickly (using early turnBack)
  for (let i = 0; i < CLASS_MAX_LOOKBACKS; i++) {
    assert.equal(engine.lookBack().ok, true);
    assert.equal(engine.turnBackEarly().ok, true);
  }

  const snap = engine.getSnapshot();
  assert.equal(snap.lookbacksLeft, 0);
  assert.equal(snap.canInteractWhenExhausted, true, 'Must remain interactive after lookbacks are exhausted');

  // Interactive #1: rushWrite actively advances blackboard progress
  const beforeProg = snap.progress;
  const rw = engine.rushWrite();
  assert.equal(rw.ok, true);
  assert.ok(rw.progress > beforeProg, 'rushWrite should advance progress');

  // Interactive #2: blindWarn hits misbehaving student (+points) and penalizes innocent (-points)
  const hitRes = engine.blindWarn('s1');
  assert.equal(hitRes.ok, true);
  assert.equal(hitRes.hit, true);
  assert.ok(hitRes.earnedPoints > 0);

  // Advance past cooldown and test blindWarn on innocent student
  engine.tick(2000);
  const missRes = engine.blindWarn('s2');
  assert.equal(missRes.ok, true);
  assert.equal(missRes.hit, false);
  assert.ok(missRes.penalty > 0);
});

test('Classroom: student state escalates strictly attentive -> distracted -> sleeping -> novel -> phone', () => {
  const engine = createClassroomEngine({
    seed: 2022,
    students: [
      { id: 's1', name: '测试生', initialStateIndex: 0, initialEscalationMs: 500 },
      { id: 's2', name: '伴读1', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's3', name: '伴读2', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's4', name: '伴读3', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's5', name: '伴读4', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's6', name: '伴读5', initialStateIndex: 0, initialEscalationMs: 99_999 },
    ],
  });

  const observed = [engine.getSnapshot().students[0].state];
  for (let i = 0; i < 30; i++) {
    engine.tick(500);
    const cur = engine.getSnapshot().students[0].state;
    if (cur !== observed[observed.length - 1]) {
      observed.push(cur);
    }
    if (cur === 'phone') break;
  }

  assert.deepEqual(observed, ['attentive', 'distracted', 'sleeping', 'novel', 'phone']);
});

test('Classroom Difficulty #2: timed catch window catches in-time cheaters and lets slow taps escape into desk', () => {
  // Case A: Novel cheater tapped INSIDE catch window -> caught!
  const engHit = createClassroomEngine({ seed: 3101 });
  engHit.setStudentState('stu_1', 3); // novel (1100ms window)
  const lb = engHit.lookBack();
  assert.equal(lb.ok, true);
  assert.ok(lb.activeTargets.some((t) => t.id === 'stu_1'));

  engHit.tick(Math.floor(CLASS_CATCH_WINDOWS_MS.novel * 0.6));
  const caught = engHit.catchStudent('stu_1', 'confiscate');
  assert.equal(caught.ok, true);
  assert.equal(caught.caughtState, 'novel');
  assert.ok(caught.earnedPoints > 0);

  // Case B: Novel cheater NOT tapped before window expires -> hides in desk & cannot be caught!
  const engEsc = createClassroomEngine({ seed: 3102 });
  engEsc.setStudentState('stu_1', 3); // novel
  engEsc.lookBack();
  const tickRes = engEsc.tick(CLASS_CATCH_WINDOWS_MS.novel + 50);
  assert.ok(
    tickRes.events.some((e) => e.type === 'cheater_escaped' && e.studentId === 'stu_1'),
    'Must emit cheater_escaped when catch window expires'
  );

  const lateTap = engEsc.catchStudent('stu_1', 'confiscate');
  assert.equal(lateTap.ok, false);
  assert.equal(lateTap.reason, 'escaped_in_desk');
  assert.equal(engEsc.getSnapshot().escapesTotal, 1);
});

test('Classroom: 0.5s phone catch window succeeds within 500ms and misses after 500ms', () => {
  assert.equal(CLASS_PHONE_WINDOW_MS, 500);

  const engHit = createClassroomEngine({ seed: 3001 });
  engHit.setStudentState('stu_1', 4); // phone
  const lbA = engHit.lookBack();
  assert.deepEqual(lbA.phoneAlerts, ['stu_1']);

  engHit.tick(400);
  const catchHit = engHit.catchStudent('stu_1', 'confiscate');
  assert.equal(catchHit.ok, true);
  assert.equal(catchHit.wasPhone, true);
  assert.equal(catchHit.behavedDurationMs, CLASS_BEHAVED_DURATION_MS);

  const engMiss = createClassroomEngine({ seed: 3002 });
  engMiss.setStudentState('stu_1', 4); // phone
  engMiss.lookBack();
  const tickRes = engMiss.tick(501);
  assert.ok(tickRes.events.some((e) => e.type === 'phone_missed' && e.studentId === 'stu_1'));

  const catchMiss = engMiss.catchStudent('stu_1', 'confiscate');
  assert.equal(catchMiss.ok, false);
  assert.equal(catchMiss.reason, 'phone_window_missed');
});

test('Classroom: per-lesson pass line (60/100) distinguishes passed vs failed lessons', () => {
  // Lesson A: Finish progress without catching anyone -> < 60 -> fail!
  const passive = createClassroomEngine({
    seed: 4100,
    students: Array.from({ length: 6 }, (_, i) => ({
      id: `p_${i}`,
      name: `静${i}`,
      initialStateIndex: 0,
      initialEscalationMs: 99_999,
    })),
  });
  for (let i = 0; i < 30 && !passive.getSnapshot().finished; i++) {
    passive.tick(1000);
  }
  const passiveSum = passive.getSummary();
  assert.equal(passiveSum.completedLesson, true);
  assert.equal(passiveSum.passLine, PASS_SCORE);
  assert.equal(passiveSum.passed, false, 'Passive lesson with 0 catches must fail 60-pt pass line');

  // Lesson B: Catch 2 cheaters + complete progress -> >= 60 -> pass!
  const active = createClassroomEngine({ seed: 4101 });
  active.setStudentState('stu_1', 4);
  active.setStudentState('stu_2', 3);
  active.lookBack();
  assert.equal(active.catchStudent('stu_1', 'confiscate').ok, true);
  assert.equal(active.catchStudent('stu_2', 'confiscate').ok, true);
  active.turnBackEarly();
  for (let i = 0; i < 30 && !active.getSnapshot().finished; i++) {
    active.tick(1000);
  }
  const activeSum = active.getSummary();
  assert.equal(activeSum.completedLesson, true);
  assert.ok(activeSum.score >= PASS_SCORE, `Expected active score >= 60, got ${activeSum.score}`);
  assert.equal(activeSum.passed, true);
  assert.ok(activeSum.stars >= 1);
});

test('Classroom: catching same student 3 times marks repeat offender and adds settlement bonus', () => {
  assert.equal(CLASS_REPEAT_OFFENDER_THRESHOLD, 3);
  const engine = createClassroomEngine({ seed: 4004 });

  for (let i = 1; i <= 3; i++) {
    engine.setStudentState('stu_2', 3); // novel
    engine.lookBack();
    const res = engine.catchStudent('stu_2', i === 2 ? 'stand' : 'call_out');
    assert.equal(res.ok, true);
    assert.equal(res.catchCount, i);
    assert.equal(res.becameRepeatOffender, i === 3);
    engine.turnBackEarly();
    engine.tick(2600);
  }

  const snap = engine.getSnapshot();
  const stu2 = snap.students.find((s) => s.id === 'stu_2');
  assert.equal(stu2.isRepeatOffender, true);
  assert.equal(snap.repeatOffendersCount, 1);
  assert.equal(engine.getSummary().repeatOffendersCount, 1);
});

test('Classroom: students caught at morning gate escalate slower in class', () => {
  const calmEngine = createClassroomEngine({
    seed: 5005,
    caughtAtGateIds: ['stu_1'],
  });
  const normalEngine = createClassroomEngine({
    seed: 5005,
    caughtAtGateIds: [],
  });

  const calmStu = calmEngine.getSnapshot().students.find((s) => s.id === 'stu_1');
  const normalStu = normalEngine.getSnapshot().students.find((s) => s.id === 'stu_1');
  assert.equal(calmStu.caughtAtGate, true);
  assert.equal(normalStu.caughtAtGate, false);
  assert.ok(
    calmStu.nextEscalationMs > normalStu.nextEscalationMs,
    'Student caught at morning gate should stay focused longer in classroom'
  );
});

test('Classroom v3 curve: slow beginner passes Lv1 with comfortable margin, but fails tightened Lv4 & Lv6', () => {
  function runSlowBeginner(levelId) {
    const level = getLevelConfig(levelId);
    const eng = createClassroomEngine({ ...level, seed: level.seed });
    let clueWaitMs = 0;
    let tapWaitMs = 0;
    let tappedThisLookback = false;

    while (!eng.getSnapshot().finished) {
      const snap = eng.getSnapshot();
      if (!snap.isLookingBack) {
        tappedThisLookback = false;
        tapWaitMs = 0;
        const hasClue = snap.students.some((s) => s.stateIndex >= 1);
        if (hasClue && snap.lookbacksLeft > 0) {
          clueWaitMs += 50;
          if (clueWaitMs >= 1100) {
            eng.lookBack();
            clueWaitMs = 0;
          }
        } else {
          clueWaitMs = 0;
        }
      } else if (!tappedThisLookback) {
        tapWaitMs += 50;
        if (tapWaitMs >= 1050) {
          const target = snap.students.find((s) => s.catchWindowActive && s.stateIndex > 0);
          if (target) eng.catchStudent(target.id, 'call_out');
          tappedThisLookback = true;
        }
      }
      eng.tick(50);
    }
    return eng.getSummary();
  }

  const lv1 = runSlowBeginner('lv1_class_cn');
  assert.equal(lv1.completedLesson, true, 'Slow beginner must finish Lv1 blackboard');
  assert.equal(lv1.passed, true, 'Slow beginner must pass Lv1');
  assert.ok(lv1.score >= PASS_SCORE + 15, `Expected Lv1 slow beginner score >= 75, got ${lv1.score}`);

  const lv4 = runSlowBeginner('lv4_class_en');
  assert.equal(lv4.passed, false, `Same slow beginner must fail tightened Lv4 (got score=${lv4.score})`);

  const lv6 = runSlowBeginner('lv6_class_final');
  assert.equal(lv6.passed, false, `Same slow beginner must fail tightened Lv6 (got score=${lv6.score})`);
});
