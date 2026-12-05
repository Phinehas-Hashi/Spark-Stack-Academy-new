# Spark AI + Spark Live — Provider Evaluation

Evaluation date: 2026-12-05
Decision status: Vercel AI Gateway is approved as Spark AI's primary model interface. The model is not yet selected; no account key, budget, or paid usage has been activated. Spark Live vendor selection is paused.

## Spark AI — approved model interface

Vercel AI Gateway is the approved primary model interface for Spark AI. The application will use one server-side gateway path and exact provider/model IDs from the live catalogue. This keeps model selection and routing changeable without exposing provider credentials to the browser.

Implementation status:
- The first tutor route uses the Gateway's OpenAI-compatible streaming endpoint.
- `SPARK_AI_MODEL` is intentionally unset until representative-course benchmarking chooses a default.
- `SPARK_AI_ENABLED` defaults to false.
- On Vercel, use the deployment OIDC token where available; local development requires a locally configured `AI_GATEWAY_API_KEY`. Never commit or paste credentials into chat.
- No API key, budget, auto-top-up, model, or production spend was created or enabled by this decision.

The production model decision remains gated on answer groundedness, citation correctness, refusal behaviour, latency, multilingual course performance, and estimated cost per completed learning interaction.

## Spark Live providers

### Daily — first proof-of-concept candidate

Why it fits the lean release:
- Daily Prebuilt can accelerate a first embedded classroom prototype.
- Daily's React demos cover participant grids, prejoin device setup, screen sharing and error handling.
- Its webhook configuration supports an HMAC secret, and its event payloads include a stable event ID suitable for deduplication.
- Public pricing currently lists 10,000 free video/audio participant minutes per month, then a graduated participant-minute rate (the published first paid tier is $0.0040 per participant minute); audio-only is billed separately. Recording is a separate charge and is out of v1 scope.

Risks/questions to verify:
- Validate mobile browser behavior on low-end Android devices and low bandwidth.
- Verify meeting-token expiry, room privacy, participant permissions, room expiry and API/webhook semantics against current docs before coding.
- Confirm data processing terms, retention, support and billing requirements for the Academy's expected countries.
- Daily Prebuilt accelerates the initial classroom but may constrain deep UI customization compared with a custom client.

Official references:
- Pricing: https://www.daily.co/pricing/video-sdk/
- React demos and Daily Prebuilt: https://docs.daily.co/guides/additional-resources/demos
- Webhook configuration/HMAC: https://docs.daily.co/reference/rest-api/webhooks/update
- Participant webhook event structure: https://docs.daily.co/reference/rest-api/webhooks/events/waiting-participant-left

### LiveKit Cloud — control/flexibility candidate

Why it fits:
- More control over the classroom client and media lifecycle.
- Server SDK creates room-scoped JWT access tokens with explicit grants and expiry.
- Room APIs support participant and room management.
- Webhooks cover room and participant events.
- Cloud architecture documents global edge routing and region pinning.

Costs/risks:
- Pricing includes participant WebRTC minutes and downstream bandwidth, with separate recording/transcoding costs. Plan inclusions differ, so model the actual expected class size, duration, concurrent sessions and bandwidth before comparing.
- A custom client requires more implementation and testing than a Prebuilt experience.
- Validate East Africa latency and route quality with actual test devices.

Official references:
- Pricing: https://livekit.com/pricing
- Cloud architecture: https://docs.livekit.io/intro/cloud/
- Server SDK and access-token grants: https://docs.livekit.io/reference/server-sdk-js/
- Webhooks: https://docs.livekit.io/intro/basics/rooms-participants-tracks/webhooks-events/

### Agora — additional benchmark

Why evaluate:
- Established real-time video calling and streaming SDKs.
- Public pricing lists a 10,000 standard-minute free package; video resolutions consume standard minutes at different conversion ratios.

Risks/questions:
- Its standard-minute conversion makes headline minute rates non-comparable with Daily participant minutes or LiveKit WebRTC minutes.
- Compare actual cost using a representative class profile and test the browser experience.

Official references:
- Pricing: https://agoradocs.vercel.app/en/video-calling/overview/pricing
- Product/SDK overview: https://www.agora.io/en/products/video-calling-streaming/

## Proposed Live proof-of-concept test

Implement the same minimal flow with Daily first and keep LiveKit as the fallback comparison:
1. Server creates a private room.
2. Server issues a short-lived participant credential after Academy authorization.
3. Instructor joins as host; student joins as participant.
4. Browser camera/microphone permission and device selection work on Android Chrome.
5. Participants see each other and can mute/unmute audio/video.
6. In-room chat is session-scoped.
7. Provider webhook signature is verified and event IDs are deduplicated.
8. Attendance is derived from verified provider join/leave events.
9. Measure join time, reconnect behavior, CPU/memory, bandwidth behavior and monthly cost estimate.

Do not enable recording or transcription in this proof of concept.

## Spark AI model gateway

Vercel AI Gateway is the first integration candidate because it provides one server-side interface, a live model catalogue, routing/fallback options and central usage visibility. Gateway pricing is based on upstream provider rates; current Vercel documentation describes a monthly free-credit allowance for eligible teams and pay-as-you-go usage after that. No automatic top-up should be enabled.

Official references:
- Gateway overview: https://vercel.com/ai-gateway
- Pricing: https://vercel.com/docs/ai-gateway/pricing

### Current catalogue candidates to benchmark

The live catalogue was queried on 2026-12-05. IDs and prices are dynamic; re-check before implementation or approval.

- `openai/gpt-5.5`: reasoning, tool use, structured output, vision; candidate for complex tutoring and instructor tasks.
- `anthropic/claude-sonnet-4.6`: reasoning, tool use, structured output, vision; candidate for long-form explanation and content drafting.
- `google/gemini-3.5-flash`: reasoning, tool use, structured output, vision and video-input tags; candidate for lower-latency, multimodal workflows.
- Embeddings: catalogue includes Google, Cohere, Amazon and Qwen embedding models. Do not choose an embedding model until we test multilingual course content and establish the vector dimension, model lifecycle and re-embedding strategy.

### Recommended routing strategy

Do not hard-code one model across all tasks:
- Low-cost model for classification, query rewriting and simple practice drafts.
- Higher-capability model for complex tutoring, instructor assistance and synthesis.
- Embedding model for course retrieval after evaluation.
- Fallback to an alternate provider/model for transient outages where compatible.
- Founder-controlled usage limits, per-role budgets and a global kill switch.

Benchmark with representative course questions and instructor tasks. Measure groundedness, citation correctness, refusal behavior, latency, cost per completed learning interaction and multilingual performance. No production model is approved by this document.

## Commercial and operational guardrails

- No API key creation, billing top-up, auto top-up or paid provider activation as part of this evaluation.
- No production provider keys in GitHub or browser code.
- No AI training on Academy data unless separately reviewed and contractually approved.
- No classroom recording/transcription until consent, retention, deletion and access controls are approved.
- The provider choice is a technical recommendation, not a commercial commitment.
