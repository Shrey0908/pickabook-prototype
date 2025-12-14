import express from "express";
import cors from "cors";
import multer from "multer";
import dotenv from "dotenv";
import { createPersonalization, getPrediction } from "./pipeline/personalize.js";
import "dotenv/config";
dotenv.config();

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB
});

app.get("/health", (req, res) => res.json({ ok: true }));

// Create prediction (async)
app.post("/api/personalize", upload.single("photo"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "photo is required" });

    const prompt = req.body.prompt ?? "";

    const prediction = await createPersonalization({
      faceBuffer: req.file.buffer,
      faceMime: req.file.mimetype,
      prompt
    });

    res.json({ predictionId: prediction.id, status: prediction.status });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e?.message ?? "server error" });
  }
});

// Poll prediction
app.get("/api/personalize/:id", async (req, res) => {
  try {
    const prediction = await getPrediction(req.params.id);
    const outputUrl = prediction.outputUrl ?? (Array.isArray(prediction.output) ? prediction.output[0] : prediction.output);

    res.json({
      id: prediction.id,
      status: prediction.status,
      outputUrl: outputUrl ?? null,
      error: prediction.error ?? null
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e?.message ?? "server error" });
  }
});

const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`Server running http://localhost:${port}`));
