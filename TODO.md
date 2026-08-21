# BettrWispr Backlog (Jason's fork)

Future work, newest first. Not commitments, just the list.

## Mobile version — feasibility first

Investigate whether a mobile BettrWispr is viable before building anything.

Open questions to answer:

- **Can the core loop even exist on mobile?** The desktop app's value is global hotkey → dictate → auto-paste into whatever app has focus. iOS has no global hotkey and no cross-app paste injection. A custom keyboard extension is the only path to "dictate into any app", and extensions have tight memory limits (~60MB on iOS), which rules out running Parakeet/whisper.cpp inside the extension itself.
- **Where does transcription run?** On-device (needs a small model that fits mobile memory and battery), or ship audio to a paired desktop/server (kills the offline/privacy story). Android is more permissive than iOS on both counts.
- **What's the actual product?** Options: (a) iOS/Android keyboard extension that dictates into any app, (b) standalone notes app that syncs with desktop history, (c) companion remote that records on phone and transcribes on the desktop over LAN.
- **How much is reusable?** The renderer is React, so UI could port via React Native or Capacitor, but everything valuable lives in Electron main (whisper.cpp, sherpa-onnx, Qdrant, clipboard, hotkeys) and none of that survives the move.

Decide (a)/(b)/(c) before writing code.
