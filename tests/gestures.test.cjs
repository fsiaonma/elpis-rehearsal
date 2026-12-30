const test = require('node:test')
const assert = require('node:assert/strict')
const { toneOf, directions, phrasing, duration } = require('../dist/modules/room/gestures')
const seats = [
  { id: 'left', name: '林经理', role: '主管' },
  { id: 'right', name: '江南', role: '人事' },
  { id: 'p1', name: '陆宁', role: '财务' },
  { id: 'guest', name: '王总监', role: '决策人' },
]
test('listeners turn to the correct seat and a named question looks back', () => {
  for (const [n, member] of seats.entries()) {
    const poses = directions(seats, { by: member.id, text: '林经理，请问本周怎么安排？' })
    for (const [i, pose] of poses.entries()) {
      assert.equal(pose.speaker, n === i)
      if (i !== n) assert.equal(Math.sign(pose.gaze), Math.sign(n - i))
      else if (n > 0) assert.ok(pose.gaze < 0)
    }
  }
  assert.ok(directions(seats, { by: 'me', text: '好' }).every((p) => !p.speaker && Math.abs(p.gaze) < 0.3))
  assert.ok(directions(seats).every((p) => p.gesture === 'rest'))
})
test('visible decisions, objections, topics and questions guide different reactions', () => {
  assert.equal(toneOf({ by: 'guest', text: '先看项目交付', decision: 'preapprove' }), 'agreement')
  assert.equal(toneOf({ by: 'left', text: '我不同意这一点。' }), 'concern')
  assert.equal(toneOf({ by: 'left', text: '能否明确时间？' }), 'question')
  const proposal = { by: 'left', text: '建议先核实预算。', kind: 'offer' }
  const poses = directions(seats, proposal)
  assert.equal(poses[0].hand, 'palm')
  assert.equal(poses[2].hand, 'chin')
  assert.notEqual(poses[2].gesture, poses[1].gesture)
  assert.equal(directions(seats, { by: 'left', text: '确认接受', kind: 'accept' })[0].gesture, 'nod')
  assert.deepEqual(directions(seats, proposal), poses)
})
test('lip timing varies with text, closes for punctuation and ends at rest', () => {
  const beats = phrasing('方案，确认。')
  assert.equal(beats[0].offset, 0)
  assert.equal(beats.at(-1).offset, 1)
  assert.equal(beats.at(-1).transform, beats[0].transform)
  assert.ok(new Set(beats.map((b) => b.transform)).size > 2)
  assert.ok(beats[5].offset - beats[4].offset > beats[1].offset)
  assert.ok(duration('短句') < duration('需要我们一起核实更多的资料，请大家分别发言。'))
})
