const { computeFloat32RMS } = require("./ffmpegUtils");

const BYTES_PER_SAMPLE = 4; // float32

// How far back from a nominal boundary we look for a quiet spot to cut on.
// Searching only backwards keeps every segment within maxSegmentBytes, so the
// memory bound the caller picked still holds.
const BOUNDARY_SEARCH_SECONDS = 3;
const FRAME_SECONDS = 0.1;
const FRAME_STEP_SECONDS = 0.05;

function alignToSample(byteOffset) {
  return Math.floor(byteOffset / BYTES_PER_SAMPLE) * BYTES_PER_SAMPLE;
}

/**
 * Pick the byte offset to cut at, at or before `nominalEnd`.
 *
 * Cutting at a fixed offset lands mid-word roughly as often as not, and Parakeet
 * decodes each segment independently with no context, so a word straddling the
 * boundary comes back mangled ("waveform" -> "way for" + "bars") or, when the
 * tail chunk opens mid-utterance, empty. Cutting at the quietest nearby frame
 * gives each segment a clean utterance to work with.
 */
function findQuietCut(samples, offset, nominalEnd, sampleRate) {
  const frameBytes = alignToSample(FRAME_SECONDS * sampleRate * BYTES_PER_SAMPLE);
  const stepBytes = alignToSample(FRAME_STEP_SECONDS * sampleRate * BYTES_PER_SAMPLE);
  const searchBytes = alignToSample(BOUNDARY_SEARCH_SECONDS * sampleRate * BYTES_PER_SAMPLE);

  // Never search back past the segment's own start, and always leave room for a
  // full frame before the boundary.
  const searchStart = Math.max(offset, nominalEnd - searchBytes);
  if (nominalEnd - searchStart < frameBytes || stepBytes <= 0) return nominalEnd;

  let quietestRms = Infinity;
  let cut = nominalEnd;

  for (let frameStart = searchStart; frameStart + frameBytes <= nominalEnd; frameStart += stepBytes) {
    const rms = computeFloat32RMS(samples.subarray(frameStart, frameStart + frameBytes));
    if (rms < quietestRms) {
      quietestRms = rms;
      // Cut through the middle of the quiet frame so neither neighbour keeps a
      // clipped consonant.
      cut = alignToSample(frameStart + frameBytes / 2);
    }
  }

  return cut;
}

/**
 * Plan the [start, end) byte ranges to transcribe `samples` in.
 *
 * Every range is at most maxSegmentBytes long. Returns a single whole-buffer
 * range when the audio already fits.
 */
function planSegmentRanges(samples, maxSegmentBytes, options = {}) {
  const { sampleRate = 16000 } = options;
  const total = samples.length;

  if (total <= maxSegmentBytes) return [{ start: 0, end: total }];

  const ranges = [];
  let offset = 0;

  while (offset < total) {
    const nominalEnd = offset + maxSegmentBytes;
    if (nominalEnd >= total) {
      ranges.push({ start: offset, end: total });
      break;
    }

    const end = findQuietCut(samples, offset, nominalEnd, sampleRate);
    ranges.push({ start: offset, end });
    offset = end;
  }

  return ranges;
}

module.exports = { planSegmentRanges, findQuietCut, BOUNDARY_SEARCH_SECONDS };
