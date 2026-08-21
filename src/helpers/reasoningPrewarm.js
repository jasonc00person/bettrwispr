// Decides which local llama model (if any) to pre-warm when a dictation starts,
// so the llama-server cold start (after its idle stop) overlaps with the user
// speaking instead of stalling the transcript afterwards.
//
// Only routes predictable at record start are considered: a voice agent
// recording always takes the agent route, and a plain dictation almost always
// ends in cleanup. Translation recordings and wake-word agent calls are left
// alone rather than warming the wrong model (a wrong warm forces a second model
// swap, which is slower than a plain cold start).
//
// `agent` is { reachable, model, provider }; `cleanup` is { enabled, isCloud,
// model }; `resolveProvider(provider, model)` must return the inference
// provider id that will execute the model ("local" for llama.cpp).
export function resolvePrewarmModel(
  { voiceAgentRequested, translationRequested, agent, cleanup },
  resolveProvider
) {
  if (translationRequested) return null;

  let model;
  let provider;
  if (voiceAgentRequested) {
    if (!agent.reachable) return null;
    model = agent.model;
    provider = agent.provider;
  } else {
    if (!cleanup.enabled || cleanup.isCloud) return null;
    model = cleanup.model;
  }

  if (!model?.trim()) return null;
  return resolveProvider(provider, model) === "local" ? model : null;
}
