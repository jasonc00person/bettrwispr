const test = require("node:test");
const assert = require("node:assert/strict");

const { planSegmentRanges } = require("../../src/helpers/parakeetSegmenter");

const SAMPLE_RATE = 16000;
const BYTES_PER_SAMPLE = 4;
const MAX_SEGMENT_BYTES = 15 * SAMPLE_RATE * BYTES_PER_SAMPLE;

const toBytes = (seconds) => Math.round(seconds * SAMPLE_RATE) * BYTES_PER_SAMPLE;
const toSeconds = (bytes) => bytes / BYTES_PER_SAMPLE / SAMPLE_RATE;

/**
 * Build float32 audio from [startSec, endSec] speech spans; everything else is
 * silence.
 */
function buildAudio(durationSeconds, speechSpans) {
  const samples = Buffer.alloc(toBytes(durationSeconds));
  for (const [start, end] of speechSpans) {
    for (let byte = toBytes(start); byte < toBytes(end); byte += BYTES_PER_SAMPLE) {
      // Amplitude well above the silence floor, alternating so RMS is non-zero.
      samples.writeFloatLE((byte / BYTES_PER_SAMPLE) % 2 === 0 ? 0.4 : -0.4, byte);
    }
  }
  return samples;
}

const isWithin = (seconds, spans) =>
  spans.some(([start, end]) => seconds > start && seconds < end);

test("audio under the segment cap is one whole range", () => {
  const samples = buildAudio(10, [[0, 10]]);
  assert.deepEqual(planSegmentRanges(samples, MAX_SEGMENT_BYTES, { sampleRate: SAMPLE_RATE }), [
    { start: 0, end: samples.length },
  ]);
});

test("boundary moves off a word straddling the 15s mark", () => {
  // Continuous speech 13s-17s, so a fixed 15s cut lands mid-utterance. Silence
  // at 12.5s-13s is the only quiet spot in range.
  const speech = [
    [0, 12.5],
    [13, 20],
  ];
  const samples = buildAudio(20, speech);

  const ranges = planSegmentRanges(samples, MAX_SEGMENT_BYTES, { sampleRate: SAMPLE_RATE });
  const cut = toSeconds(ranges[0].end);

  assert.ok(cut > 12.5 && cut < 13, `expected cut inside the 12.5s-13s pause, got ${cut}s`);
  assert.ok(!isWithin(cut, speech), "cut landed inside speech");
});

test("ranges stay within the cap, tile the buffer, and never invert", () => {
  const samples = buildAudio(70, [
    [0, 14],
    [14.4, 28],
    [28.6, 44],
    [44.5, 70],
  ]);

  const ranges = planSegmentRanges(samples, MAX_SEGMENT_BYTES, { sampleRate: SAMPLE_RATE });

  assert.equal(ranges[0].start, 0);
  assert.equal(ranges.at(-1).end, samples.length);
  for (const [i, range] of ranges.entries()) {
    assert.ok(range.end > range.start, `range ${i} is empty or inverted`);
    assert.ok(
      range.end - range.start <= MAX_SEGMENT_BYTES,
      `range ${i} exceeds the segment cap`
    );
    assert.equal(range.start % BYTES_PER_SAMPLE, 0, `range ${i} start is misaligned`);
    assert.equal(range.end % BYTES_PER_SAMPLE, 0, `range ${i} end is misaligned`);
    if (i > 0) assert.equal(range.start, ranges[i - 1].end, `gap or overlap before range ${i}`);
  }
});

test("unbroken speech still terminates at the cap", () => {
  const samples = buildAudio(40, [[0, 40]]);

  const ranges = planSegmentRanges(samples, MAX_SEGMENT_BYTES, { sampleRate: SAMPLE_RATE });

  assert.equal(ranges.at(-1).end, samples.length);
  for (const range of ranges) {
    assert.ok(range.end - range.start <= MAX_SEGMENT_BYTES);
    assert.ok(range.end > range.start);
  }
});
