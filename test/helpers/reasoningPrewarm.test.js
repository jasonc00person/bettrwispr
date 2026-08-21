const test = require("node:test");
const assert = require("node:assert/strict");

const load = () => import("../../src/helpers/reasoningPrewarm.js");

const localOnly = (provider, model) => (model === "qwen3.5-4b" ? "local" : "openai");

const base = {
  voiceAgentRequested: false,
  translationRequested: false,
  agent: { reachable: true, model: "qwen3.5-4b", provider: "qwen" },
  cleanup: { enabled: true, isCloud: false, model: "qwen3.5-4b" },
};

test("plain dictation warms the local cleanup model", async () => {
  const { resolvePrewarmModel } = await load();
  assert.equal(resolvePrewarmModel(base, localOnly), "qwen3.5-4b");
});

test("cloud or disabled cleanup warms nothing", async () => {
  const { resolvePrewarmModel } = await load();

  assert.equal(
    resolvePrewarmModel({ ...base, cleanup: { ...base.cleanup, isCloud: true } }, localOnly),
    null
  );
  assert.equal(
    resolvePrewarmModel({ ...base, cleanup: { ...base.cleanup, enabled: false } }, localOnly),
    null
  );
  assert.equal(
    resolvePrewarmModel({ ...base, cleanup: { ...base.cleanup, model: "" } }, localOnly),
    null
  );
});

test("a cloud-provider cleanup model warms nothing", async () => {
  const { resolvePrewarmModel } = await load();
  assert.equal(
    resolvePrewarmModel({ ...base, cleanup: { ...base.cleanup, model: "gpt-5-mini" } }, localOnly),
    null
  );
});

test("voice agent recordings warm the agent model, not cleanup", async () => {
  const { resolvePrewarmModel } = await load();

  assert.equal(
    resolvePrewarmModel(
      { ...base, voiceAgentRequested: true, cleanup: { ...base.cleanup, model: "other" } },
      localOnly
    ),
    "qwen3.5-4b"
  );
  assert.equal(
    resolvePrewarmModel(
      { ...base, voiceAgentRequested: true, agent: { ...base.agent, reachable: false } },
      localOnly
    ),
    null
  );
});

test("translation recordings never warm", async () => {
  const { resolvePrewarmModel } = await load();
  assert.equal(resolvePrewarmModel({ ...base, translationRequested: true }, localOnly), null);
});
