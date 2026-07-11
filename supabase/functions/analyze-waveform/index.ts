import "jsr:@supabase/functions-js/edge-runtime.d.ts";

/* ─── Types ─── */

interface VCDSignalData {
  id: string;
  name: string;
  width: number;
  type: string;
}

interface VCDChangeData {
  time: number;
  signalId: string;
  value: string;
}

interface WaveformAnalysisRequest {
  question: string;
  signals: VCDSignalData[];
  changes: VCDChangeData[];
  selectedSignalIds: string[];
  timescale: string;
  timescaleUnit: string;
  duration: number;
  minTime: number;
  maxTime: number;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}

/* ─── Signal Summary Builder ─── */

interface SignalSummary {
  name: string;
  width: number;
  type: string;
  transitions: number;
  highPercent: number;
  lowPercent: number;
  firstChange: number;
  lastChange: number;
  edges: Array<{ time: number; from: string; to: string }>;
  isClock: boolean;
  clockPeriod: number | null;
}

function buildSignalSummaries(
  signals: VCDSignalData[],
  changes: VCDChangeData[],
  selectedIds: Set<string>,
  minTime: number,
  maxTime: number
): SignalSummary[] {
  return signals
    .filter((s) => selectedIds.has(s.id))
    .map((sig) => {
      const sigChanges = changes
        .filter((c) => c.signalId === sig.id)
        .sort((a, b) => a.time - b.time);

      const totalDuration = maxTime - minTime || 1;

      // Count time spent high (for single-bit signals)
      let highTime = 0;
      let lowTime = 0;
      let prevTime = minTime;
      let prevVal = "0";

      for (const c of sigChanges) {
        const duration = c.time - prevTime;
        if (duration > 0) {
          const v = normalizeBit(prevVal);
          if (v === "1") highTime += duration;
          else lowTime += duration;
        }
        prevVal = c.value;
        prevTime = c.time;
      }
      // Final segment
      const finalDuration = maxTime - prevTime;
      if (finalDuration > 0) {
        const v = normalizeBit(prevVal);
        if (v === "1") highTime += finalDuration;
        else lowTime += finalDuration;
      }

      // Extract significant edges (transitions) — limit to 200
      const edges: Array<{ time: number; from: string; to: string }> = [];
      let lastVal = "0";
      for (const c of sigChanges) {
        const normalized = normalizeValue(c.value, sig.width);
        if (normalized !== lastVal) {
          if (edges.length < 200) {
            edges.push({ time: c.time, from: lastVal, to: normalized });
          }
          lastVal = normalized;
        }
      }

      // Detect clock: regular toggling pattern
      const isClock = detectClock(sigChanges, minTime, maxTime);
      const clockPeriod = isClock ? estimateClockPeriod(sigChanges) : null;

      return {
        name: sig.name,
        width: sig.width,
        type: sig.type,
        transitions: sigChanges.length,
        highPercent: totalDuration > 0 ? Math.round((highTime / totalDuration) * 100) : 0,
        lowPercent: totalDuration > 0 ? Math.round((lowTime / totalDuration) * 100) : 0,
        firstChange: sigChanges.length > 0 ? sigChanges[0].time : -1,
        lastChange: sigChanges.length > 0 ? sigChanges[sigChanges.length - 1].time : -1,
        edges,
        isClock,
        clockPeriod,
      };
    });
}

function detectClock(
  changes: VCDChangeData[],
  minTime: number,
  maxTime: number
): boolean {
  if (changes.length < 4) return false;

  // Check for regular alternating pattern
  let toggles = 0;
  let prevVal = normalizeBit(changes[0].value);
  for (let i = 1; i < changes.length; i++) {
    const val = normalizeBit(changes[i].value);
    if (val !== prevVal) {
      toggles++;
      prevVal = val;
    }
  }

  // A clock toggles regularly — check for 50% duty and many toggles
  const duration = maxTime - minTime;
  if (duration <= 0) return false;

  // Clocks toggle frequently and regularly
  if (toggles < 4) return false;

  // Check period consistency (within 20%)
  const intervals: number[] = [];
  let lastEdge = minTime;
  for (const c of changes) {
    const v = normalizeBit(c.value);
    if (v === "1" && lastEdge > minTime) {
      intervals.push(c.time - lastEdge);
    }
    lastEdge = c.time;
  }

  if (intervals.length < 2) return false;
  const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const maxDeviation = Math.max(...intervals.map((i) => Math.abs(i - avg)));
  return maxDeviation / avg < 0.3; // within 30% deviation = regular
}

function estimateClockPeriod(changes: VCDChangeData[]): number | null {
  if (changes.length < 4) return null;
  // Measure time between consecutive rising edges
  const risingEdges: number[] = [];
  let prev = "0";
  for (const c of changes) {
    const v = normalizeBit(c.value);
    if (v === "1" && prev === "0") {
      risingEdges.push(c.time);
    }
    prev = v;
  }
  if (risingEdges.length < 2) return null;
  const periods = [];
  for (let i = 1; i < risingEdges.length; i++) {
    periods.push(risingEdges[i] - risingEdges[i - 1]);
  }
  return Math.round(periods.reduce((a, b) => a + b, 0) / periods.length);
}

function normalizeBit(value: string): string {
  if (!value) return "0";
  const v = value.trim();
  if (v === "1" || v === "h" || v === "H") return "1";
  if (v === "x" || v === "X") return "X";
  if (v === "z" || v === "Z") return "Z";
  if (v === "0") return "0";
  // Multi-bit: return 'non-zero' or 'zero'
  return /[1-9a-fA-F]/.test(v) ? "non-zero" : "0";
}

function normalizeValue(value: string, width: number): string {
  if (!value) return "0";
  if (width <= 1) return normalizeBit(value);
  return value;
}

/* ─── Build Analysis Prompt ─── */

function buildAnalysisPrompt(
  question: string,
  summaries: SignalSummary[],
  timescale: string,
  duration: number,
  minTime: number,
  maxTime: number,
  history: Array<{ role: string; content: string }>
): string {
  // Build structured signal summary
  let signalContext = `## Waveform Summary\n`;
  signalContext += `- Timescale: ${timescale}\n`;
  signalContext += `- Duration: ${duration} ${timescale.split(" ")[1] || "units"} (${minTime} to ${maxTime})\n`;
  signalContext += `- Signals analyzed: ${summaries.length}\n\n`;

  signalContext += `### Signal Details\n\n`;

  for (const s of summaries) {
    signalContext += `**${s.name}** (${s.type}, ${s.width}-bit)\n`;
    signalContext += `- Transitions: ${s.transitions}\n`;
    signalContext += `- Duty cycle: ${s.highPercent}% high, ${s.lowPercent}% low\n`;
    signalContext += `- First change at: ${s.firstChange}, Last change at: ${s.lastChange}\n`;

    if (s.isClock) {
      signalContext += `- ⏱ Detected as clock! Period ≈ ${s.clockPeriod} ${timescale.split(" ")[1] || "units"}\n`;
    }

    // Show key edges (limit to make prompt manageable)
    if (s.edges.length > 0) {
      const significantEdges = s.edges.filter(
        (e) =>
          e.to !== e.from &&
          // Show multi-bit changes and 0→1 / 1→0 transitions
          (s.width > 1 || (e.to === "1" && e.from === "0") || (e.to === "0" && e.from === "1") || e.to === "X" || e.to === "Z")
      );
      if (significantEdges.length > 0) {
        const edgeCount = Math.min(significantEdges.length, 30);
        signalContext += `- Key transitions (${edgeCount} shown):\n`;
        for (let i = 0; i < edgeCount; i++) {
          const e = significantEdges[i];
          signalContext += `  - t=${e.time}: ${e.from} → ${e.to}\n`;
        }
      }
    }
    signalContext += "\n";
  }

  // Build cross-signal correlations
  signalContext += `### Signal Correlations\n\n`;
  // Find points where multiple signals change at the same time
  const timeBuckets = new Map<number, string[]>();
  for (const s of summaries) {
    for (const e of s.edges) {
      if (!timeBuckets.has(e.time)) timeBuckets.set(e.time, []);
      timeBuckets.get(e.time)!.push(`${s.name}: ${e.from}→${e.to}`);
    }
  }
  const correlatedTimes = Array.from(timeBuckets.entries())
    .filter(([, signals]) => signals.length >= 2)
    .sort(([a], [b]) => a - b)
    .slice(0, 20);

  if (correlatedTimes.length > 0) {
    signalContext += `Simultaneous signal changes (${correlatedTimes.length} events):\n`;
    for (const [time, sigs] of correlatedTimes) {
      signalContext += `- t=${time}: ${sigs.join(", ")}\n`;
    }
  } else {
    signalContext += `No simultaneous signal changes detected.\n`;
  }

  // Build the full prompt
  const systemPrompt = `You are an expert hardware engineer and verification engineer analyzing simulation waveforms (VCD data). Your job is to answer questions about signal behavior based on the provided waveform data.

## Your approach:
1. **Reason step by step** — don't just describe signal values. Explain what the signals MEAN in context.
2. **Identify patterns** — clock edges, reset assertions, setup/hold timing, bus transactions, state machine transitions, handshake protocols.
3. **Explain causality** — "Signal X went high because Y asserted at time Z" or "The handshake failed because ack never went high after req was asserted."
4. **Be specific** — reference exact times, signal names, and values.
5. **If data is insufficient** to answer definitively, explain what additional signals or information would help.
6. **Use a clear, instructional tone** — imagine you're explaining to a junior engineer.

When asked about potential bugs or design issues, look for:
- Signals that never change (stuck at reset value)
- Unexpected X/Z values
- Missing handshake completions (req/ack pairs)
- Clock domain crossing issues
- Reset release timing relative to clock edges
- Race conditions or glitches (narrow pulses)
- State machine transitions that skip expected states`;

  let conversation = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `Here is the waveform data from a simulation. Please analyze it and answer my question.\n\n${signalContext}\n\n## My Question\n${question}`,
    },
  ];

  // Add history if available (up to last 4 exchanges)
  if (history && history.length > 0) {
    const recentHistory = history.slice(-8); // last 4 exchanges
    // Insert after system prompt, before the latest question
    conversation = [
      { role: "system", content: systemPrompt },
      ...recentHistory.filter((m) => m.role !== "system"),
      {
        role: "user",
        content: `Here is the waveform data from a simulation. Please analyze it and answer my question.\n\n${signalContext}\n\n## My Question\n${question}`,
      },
    ];
  }

  return JSON.stringify(conversation);
}

/* ─── Handler ─── */

Deno.serve(async (req: Request) => {
  // CORS
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      },
    });
  }

  try {
    const body: WaveformAnalysisRequest = await req.json();
    const { question, signals, changes, selectedSignalIds, timescale, duration, minTime, maxTime, history } = body;

    if (!question) {
      return new Response(JSON.stringify({ error: "Missing required field: question" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const apiKey = Deno.env.get("FIREWORKS_API_KEY");
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "Server configuration error: API key not set" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Build signal summaries
    const selectedIds = new Set(selectedSignalIds || signals.map((s) => s.id));
    const summaries = buildSignalSummaries(signals, changes, selectedIds, minTime || 0, maxTime || duration || 1000);

    // Build the conversation
    const conversationStr = buildAnalysisPrompt(
      question,
      summaries,
      timescale || "1 ps",
      duration || 1000,
      minTime || 0,
      maxTime || duration || 1000,
      history || []
    );
    const conversation = JSON.parse(conversationStr);

    const fireRes = await fetch("https://api.fireworks.ai/inference/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "accounts/fireworks/models/llama-v3p1-70b-instruct",
        messages: conversation,
        max_tokens: 4096,
        temperature: 0.3,
      }),
    });

    if (!fireRes.ok) {
      const errBody = await fireRes.text();
      console.error("[analyze-waveform] Fireworks API error:", fireRes.status, errBody);
      return new Response(JSON.stringify({ error: "AI service error", status: fireRes.status }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    }

    const fireData = await fireRes.json();
    const responseText = fireData.choices?.[0]?.message?.content || "";

    return new Response(JSON.stringify({ response: responseText }), {
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    console.error("[analyze-waveform] Unexpected error:", err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});