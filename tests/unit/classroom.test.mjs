import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLASS_BEHAVED_DURATION_MS,
  CLASS_LOOKBACK_DURATION_MS,
  CLASS_MAX_LOOKBACKS,
  CLASS_PHONE_WINDOW_MS,
  CLASS_REPEAT_OFFENDER_THRESHOLD,
} from '../../web/src/core/constants.js';
import { createClassroomEngine } from '../../web/src/core/classroomEngine.js';

test('Classroom: max 4 lookbacks, 2s duration, pauses blackboard progress while looking back', () => {
  const engine = createClassroomEngine({ seed: 1001 });
  assert.equal(engine.getSnapshot().lookbacksLeft, CLASS_MAX_LOOKBACKS);
  assert.equal(CLASS_MAX_LOOKBACKS, 4);

  // Advance writing -> progress increases
  engine.tick(2000);
  const progressBefore = engine.getSnapshot().progress;
  assert.ok(progressBefore > 0, 'Progress should advance while facing blackboard');

  // Look back -> pauses progress for exactly 2000ms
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

test('Classroom: student state escalates strictly attentive -> distracted -> sleeping -> novel -> phone', () => {
  const engine = createClassroomEngine({
    seed: 2022,
    students: [
      { id: 's1', name: '测试生', initialStateIndex: 0, initialEscalationMs: 1000 },
      { id: 's2', name: '伴读1', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's3', name: '伴读2', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's4', name: '伴读3', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's5', name: '伴读4', initialStateIndex: 0, initialEscalationMs: 99_999 },
      { id: 's6', name: '伴读5', initialStateIndex: 0, initialEscalationMs: 99_999 },
    ],
  });

  const observed = [engine.getSnapshot().students[0].state];
  for (let i = 0; i < 40; i++) {
    engine.tick(1000);
    const cur = engine.getSnapshot().students[0].state;
    if (cur !== observed[observed.length - 1]) {
      observed.push(cur);
    }
    if (cur === 'phone') break;
  }

  assert.deepEqual(observed, ['attentive', 'distracted', 'sleeping', 'novel', 'phone']);
});

test('Classroom: 0.5s phone catch window succeeds within 500ms and misses after 500ms', () => {
  assert.equal(CLASS_PHONE_WINDOW_MS, 500);

  // Case A: Catch inside 500ms (at 400ms) -> succeeds
  const engHit = createClassroomEngine({ seed: 3001 });
  engHit.setStudentState('stu_1', 4); // phone
  const lbA = engHit.lookBack();
  assert.deepEqual(lbA.phoneAlerts, ['stu_1']);

  engHit.tick(400); // 100ms remaining in 0.5s window
  const catchHit = engHit.catchStudent('stu_1', 'confiscate');
  assert.equal(catchHit.ok, true);
  assert.equal(catchHit.wasPhone, true);
  assert.equal(catchHit.behavedDurationMs, CLASS_BEHAVED_DURATION_MS);

  // Case B: Miss after 500ms (at 501ms) -> phone tucked into drawer, cannot catch
  const engMiss = createClassroomEngine({ seed: 3002 });
  engMiss.setStudentState('stu_1', 4); // phone
  engMiss.lookBack();
  const tickRes = engMiss.tick(501);
  assert.ok(tickRes.events.some((e) => e.type === 'phone_missed' && e.studentId === 'stu_1'));

  const catchMiss = engMiss.catchStudent('stu_1', 'confiscate');
  assert.equal(catchMiss.ok, false);
  assert.equal(catchMiss.reason, 'phone_window_missed');
});

test('Classroom: catching same student 3 times marks repeat offender and adds settlement bonus', () => {
  assert.equal(CLASS_REPEAT_OFFENDER_THRESHOLD, 3);
  const engine = createClassroomEngine({ seed: 4004 });

  // Catch stu_2 three times across 3 lookbacks
  for (let i = 1; i <= 3; i++) {
    engine.setStudentState('stu_2', 3); // novel
    engine.lookBack();
    const res = engine.catchStudent('stu_2', i === 2 ? 'stand' : 'call_out');
    assert.equal(res.ok, true);
    assert.equal(res.catchCount, i);
    assert.equal(res.becameRepeatOffender, i === 3);
    // Finish lookback and wait enough so rapid-lookback feign doesn't interfere
    engine.tick(CLASS_LOOKBACK_DURATION_MS);
    engine.tick(6000);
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
