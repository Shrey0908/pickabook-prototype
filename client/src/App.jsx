import { useMemo, useRef, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:3001";

export default function App() {
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [prompt, setPrompt] = useState("friendly illustrated kid, warm smile, storybook lighting, soft pastel palette");
  const [strength, setStrength] = useState(0.7);

  const [status, setStatus] = useState("idle");
  const [predictionId, setPredictionId] = useState(null);
  const [outputUrl, setOutputUrl] = useState(null);
  const [error, setError] = useState(null);

  const facePreview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  async function onGenerate() {
    setError(null);
    setOutputUrl(null);
    setStatus("uploading");

    if (!file) {
      setError("Please upload a face photo first.");
      setStatus("idle");
      return;
    }

    const fd = new FormData();
    fd.append("photo", file);
    fd.append("prompt", prompt);
    fd.append("strength", String(strength));

    const res = await fetch(`${API_BASE}/api/personalize`, { method: "POST", body: fd });
    if (!res.ok) {
      setError(await res.text());
      setStatus("idle");
      return;
    }

    const data = await res.json();
    setPredictionId(data.predictionId);
    setStatus("processing");

    // poll
    const poll = async () => {
      const r = await fetch(`${API_BASE}/api/personalize/${data.predictionId}`);
      const j = await r.json();

      if (j.status === "succeeded") {
        setOutputUrl(j.outputUrl);
        setStatus("done");
        return;
      }
      if (j.status === "failed" || j.status === "canceled") {
        setError(j.error || "Prediction failed.");
        setStatus("idle");
        return;
      }
      setTimeout(poll, 1500);
    };

    poll();
  }

  return (
    <div className="page">
      <header className="header">
        <h1>Pickabook Personalizer</h1>
        <p>Upload a child’s photo → personalize the illustration.</p>
      </header>

      <div className="grid">
        <section className="card">
          <h2>Upload + Personalize</h2>

          <div className="field">
            <label>1) Upload a face photo</label>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </div>

          <div className="field">
            <label>Prompt (optional)</label>
            <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} />
          </div>

          <div className="field">
            <label>Style strength: {strength.toFixed(2)}</label>
            <input
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={strength}
              onChange={(e) => setStrength(Number(e.target.value))}
            />
          </div>

          <div className="row">
            <button onClick={onGenerate} disabled={status === "uploading" || status === "processing"}>
              {status === "processing" ? "Generating..." : "Generate"}
            </button>
            <button
              className="secondary"
              onClick={() => {
                setFile(null);
                setOutputUrl(null);
                setPredictionId(null);
                setStatus("idle");
                setError(null);
                if (fileRef.current) fileRef.current.value = "";
              }}
            >
              Reset
            </button>
          </div>

          <div className="meta">
            <div><b>Status:</b> {status}</div>
            {predictionId && <div><b>Prediction:</b> {predictionId}</div>}
            {error && <div className="error">{String(error)}</div>}
          </div>
        </section>

        <section className="card">
          <h2>Preview</h2>

          <div className="previewGrid">
            <div className="previewBox">
              <h3>Input face</h3>
              {facePreview ? <img src={facePreview} alt="input" /> : <div className="placeholder">No photo</div>}
            </div>

            <div className="previewBox">
              <h3>Base illustration</h3>
              <img src="/illustration.png" alt="base illustration" />
            </div>

            <div className="previewBox">
              <h3>Result</h3>
              {outputUrl ? (
                <>
                  <img src={outputUrl} alt="result" />
                  <a className="download" href={outputUrl} target="_blank" rel="noreferrer">
                    Download
                  </a>
                </>
              ) : (
                <div className="placeholder">No result yet</div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
